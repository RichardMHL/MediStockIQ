from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from typing import List, Optional
import datetime
from ..database import get_db
from ..models import (
    SupplyRequest, SupplyRequestItem, SupplierResponse, SponsorCommitment,
    Hospital, Product, Inventory, InventoryBatch, StockMovement, User, ActivityLog
)
from ..schemas import (
    SupplyRequestOut, SupplyRequestCreate, SupplyRequestStatusUpdate,
    SupplierResponseCreate, SponsorCommitmentCreate, SupplyRequestItemOut,
    SupplierResponseOut, SponsorCommitmentOut
)
from ..auth import get_current_user, require_roles
from ..analytics_engine import (
    calculate_inventory_levels, recalculate_alerts_for_inventory,
    recalculate_supply_gap_alerts
)

router = APIRouter(prefix="/api/requests", tags=["Supply Requests"])

def build_request_out(req: SupplyRequest) -> SupplyRequestOut:
    items_out = [
        SupplyRequestItemOut(
            id=i.id,
            request_id=i.request_id,
            product_id=i.product_id,
            product=i.product,
            requested_quantity=i.requested_quantity,
            approved_quantity=i.approved_quantity,
            fulfilled_quantity=i.fulfilled_quantity,
            unit_price_estimate_usd=i.unit_price_estimate_usd
        ) for i in req.items
    ]

    responses_out = [
        SupplierResponseOut(
            id=r.id,
            request_id=r.request_id,
            supplier_id=r.supplier_id,
            supplier_name=r.supplier.name if r.supplier else None,
            response_status=r.response_status,
            declared_available_quantity=r.declared_available_quantity,
            estimated_lead_time_days=r.estimated_lead_time_days,
            supplier_notes=r.supplier_notes,
            responded_at=r.responded_at
        ) for r in req.supplier_responses
    ]

    commitments_out = [
        SponsorCommitmentOut(
            id=c.id,
            request_id=c.request_id,
            sponsor_id=c.sponsor_id,
            sponsor_name=c.sponsor.name if c.sponsor else None,
            commitment_type=c.commitment_type,
            committed_amount_usd=c.committed_amount_usd,
            notes=c.notes,
            status=c.status,
            created_at=c.created_at
        ) for c in req.sponsor_commitments
    ]

    return SupplyRequestOut(
        id=req.id,
        request_number=req.request_number,
        hospital_id=req.hospital_id,
        hospital_name=req.hospital.name if req.hospital else None,
        requester_user_id=req.requester_user_id,
        requester_name=req.requester.full_name if req.requester else "Hospital Staff",
        status=req.status,
        priority=req.priority,
        reason=req.reason,
        estimated_cost_usd=req.estimated_cost_usd,
        items=items_out,
        supplier_responses=responses_out,
        sponsor_commitments=commitments_out,
        created_at=req.created_at,
        updated_at=req.updated_at
    )

@router.get("", response_model=List[SupplyRequestOut])
def list_requests(
    hospital_id: Optional[int] = None,
    status: Optional[str] = None,
    priority: Optional[str] = None,
    db: Session = Depends(get_db)
):
    query = db.query(SupplyRequest).join(Hospital)
    if hospital_id:
        query = query.filter(SupplyRequest.hospital_id == hospital_id)
    if status and status != "All":
        query = query.filter(SupplyRequest.status == status)
    if priority and priority != "All":
        query = query.filter(SupplyRequest.priority == priority)

    requests = query.order_by(SupplyRequest.created_at.desc()).all()
    return [build_request_out(r) for r in requests]

@router.get("/{request_id}", response_model=SupplyRequestOut)
def get_request(request_id: int, db: Session = Depends(get_db)):
    r = db.query(SupplyRequest).filter(SupplyRequest.id == request_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Supply request not found")
    return build_request_out(r)

@router.post("", response_model=SupplyRequestOut)
def create_supply_request(
    data: SupplyRequestCreate,
    current_user: User = Depends(require_roles(["hospital_staff", "admin"])),
    db: Session = Depends(get_db)
):
    if current_user.role == "hospital_staff" and current_user.organization_id != data.hospital_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hospital staff can only create requests for their assigned facility"
        )

    if not data.items:
        raise HTTPException(status_code=400, detail="Requisition must include at least one item")

    hospital = db.query(Hospital).filter(Hospital.id == data.hospital_id).first()
    if not hospital:
        raise HTTPException(status_code=404, detail="Hospital not found")

    now = datetime.datetime.utcnow()
    req_count = db.query(SupplyRequest).count() + 1
    req_number = f"REQ-{hospital.code}-{now.strftime('%Y')}-{req_count:04d}"

    total_cost = 0.0
    items_to_add = []

    for item_data in data.items:
        prod = db.query(Product).filter(Product.id == item_data.product_id).first()
        if not prod:
            raise HTTPException(status_code=400, detail=f"Product {item_data.product_id} not found")
        unit_price = item_data.unit_price_estimate_usd or prod.unit_price_estimate_usd
        total_cost += unit_price * item_data.requested_quantity
        items_to_add.append(
            SupplyRequestItem(
                product_id=prod.id,
                requested_quantity=item_data.requested_quantity,
                approved_quantity=item_data.requested_quantity,
                fulfilled_quantity=0,
                unit_price_estimate_usd=unit_price
            )
        )

    req = SupplyRequest(
        request_number=req_number,
        hospital_id=data.hospital_id,
        requester_user_id=current_user.id,
        status="Submitted",
        priority=data.priority,
        reason=data.reason,
        estimated_cost_usd=round(total_cost, 2),
        created_at=now,
        updated_at=now
    )
    db.add(req)
    db.flush()

    for itm in items_to_add:
        itm.request_id = req.id
        db.add(itm)

    db.commit()

    log = ActivityLog(
        user_id=current_user.id,
        user_role=current_user.role,
        user_name=current_user.full_name,
        action_type="REQUEST_CREATED",
        entity_type="SupplyRequest",
        entity_id=req_number,
        details=f"Created supply requisition {req_number} with {len(items_to_add)} items. Priority: {req.priority}",
        timestamp=now
    )
    db.add(log)
    db.commit()

    return build_request_out(req)

@router.put("/{request_id}/status", response_model=SupplyRequestOut)
def update_request_status(
    request_id: int,
    data: SupplyRequestStatusUpdate,
    current_user: User = Depends(require_roles(["admin", "hospital_staff", "supplier"])),
    db: Session = Depends(get_db)
):
    req = db.query(SupplyRequest).filter(SupplyRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Supply request not found")

    if current_user.role == "hospital_staff" and current_user.organization_id != req.hospital_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hospital staff can only manage requests for their own facility"
        )

    # Enforce workflow permissions:
    # - Suppliers cannot mark fulfilled directly
    if current_user.role == "supplier" and data.status == "Fulfilled":
        raise HTTPException(
            status_code=403,
            detail="Suppliers cannot directly mark requests as Fulfilled. Use the supplier response endpoint to declare availability; fulfilment requires hospital receipt confirmation."
        )

    # - Fulfillment requires physical delivery receipt confirmation
    if data.status == "Fulfilled" and current_user.role != "admin":
        raise HTTPException(
            status_code=400,
            detail="Marking a request as Fulfilled requires recording verified physical delivery arrival via the confirm delivery receipt action."
        )

    req.status = data.status
    req.updated_at = datetime.datetime.utcnow()
    db.commit()

    log = ActivityLog(
        user_id=current_user.id,
        user_role=current_user.role,
        user_name=current_user.full_name,
        action_type="REQUEST_STATUS_UPDATED",
        entity_type="SupplyRequest",
        entity_id=req.request_number,
        details=f"Status changed from '{old_status}' to '{data.status}'. Note: {data.reason_or_notes or 'No notes provided'}",
        timestamp=datetime.datetime.utcnow()
    )
    db.add(log)
    db.commit()

    return build_request_out(req)

@router.post("/{request_id}/supplier-response")
def record_supplier_response(
    request_id: int,
    data: SupplierResponseCreate,
    current_user: User = Depends(require_roles(["supplier", "admin"])),
    db: Session = Depends(get_db)
):
    req = db.query(SupplyRequest).filter(SupplyRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Supply request not found")

    # If supplier, verify they respond on behalf of their supplier profile
    if current_user.role == "supplier" and current_user.organization_id != data.supplier_id:
        raise HTTPException(status_code=403, detail="Supplier can only submit responses for their own company")

    now = datetime.datetime.utcnow()

    # Check if this supplier already responded; if so, update
    existing_resp = db.query(SupplierResponse).filter(
        SupplierResponse.request_id == req.id,
        SupplierResponse.supplier_id == data.supplier_id
    ).first()

    if existing_resp:
        existing_resp.response_status = data.response_status
        existing_resp.declared_available_quantity = data.declared_available_quantity
        existing_resp.estimated_lead_time_days = data.estimated_lead_time_days
        existing_resp.supplier_notes = data.supplier_notes
        existing_resp.responded_at = now
    else:
        resp = SupplierResponse(
            request_id=req.id,
            supplier_id=data.supplier_id,
            response_status=data.response_status,
            declared_available_quantity=data.declared_available_quantity,
            estimated_lead_time_days=data.estimated_lead_time_days,
            supplier_notes=data.supplier_notes,
            responded_at=now
        )
        db.add(resp)

    # A supplier response moves the request out of the supplier-response queue.
    if req.status in ["Submitted", "Draft", "Awaiting Supplier Response"]:
        req.status = "Under Review"

    req.updated_at = now
    db.commit()

    # Automatically compute supply gap alerts (RULE 6)
    gap_alert = recalculate_supply_gap_alerts(db, req.id)

    log = ActivityLog(
        user_id=current_user.id,
        user_role=current_user.role,
        user_name=current_user.full_name,
        action_type="SUPPLIER_RESPONSE",
        entity_type="SupplyRequest",
        entity_id=req.request_number,
        details=f"Supplier declared availability of {data.declared_available_quantity} units with {data.estimated_lead_time_days}-day lead time. Status: {data.response_status}.",
        timestamp=now
    )
    db.add(log)
    db.commit()

    return {
        "status": "success",
        "message": "Supplier response recorded successfully. Declared availability is an estimate for coordination.",
        "request_number": req.request_number,
        "potential_supply_gap_alert": gap_alert.message if gap_alert else None
    }

@router.post("/{request_id}/sponsor-commitment")
def record_sponsor_commitment(
    request_id: int,
    data: SponsorCommitmentCreate,
    current_user: User = Depends(require_roles(["sponsor", "admin"])),
    db: Session = Depends(get_db)
):
    req = db.query(SupplyRequest).filter(SupplyRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Supply request not found")

    if current_user.role == "sponsor" and current_user.organization_id != data.sponsor_id:
        raise HTTPException(status_code=403, detail="Sponsor can only register commitments under their organization")

    now = datetime.datetime.utcnow()
    commitment = SponsorCommitment(
        request_id=req.id,
        sponsor_id=data.sponsor_id,
        commitment_type=data.commitment_type,
        committed_amount_usd=data.committed_amount_usd,
        notes=data.notes,
        status="Pledged",
        created_at=now
    )
    db.add(commitment)
    db.commit()

    log = ActivityLog(
        user_id=current_user.id,
        user_role=current_user.role,
        user_name=current_user.full_name,
        action_type="SPONSOR_COMMITMENT",
        entity_type="SupplyRequest",
        entity_id=req.request_number,
        details=f"Pledged ${data.committed_amount_usd} ({data.commitment_type}) toward request {req.request_number}.",
        timestamp=now
    )
    db.add(log)
    db.commit()

    return {
        "status": "success",
        "message": f"Fictional sponsorship commitment of ${data.committed_amount_usd} ({data.commitment_type}) successfully recorded. Note: Inventory will not change until physical stock arrival is confirmed by authorised hospital staff.",
        "commitment_id": commitment.id,
        "request_number": req.request_number
    }

@router.post("/{request_id}/confirm-receipt")
def confirm_request_delivery_receipt(
    request_id: int,
    product_id: int = Query(...),
    delivered_quantity: int = Query(..., gt=0),
    batch_number: str = Query(...),
    expiry_date: Optional[datetime.datetime] = Query(None),
    current_user: User = Depends(require_roles(["hospital_staff", "admin"])),
    db: Session = Depends(get_db)
):
    """
    Authorised step where hospital staff confirms physical delivery of items linked to a request.
    This properly increases inventory, updates request fulfilled quantity, and logs movement.
    """
    req = db.query(SupplyRequest).filter(SupplyRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Supply request not found")

    if current_user.role == "hospital_staff" and current_user.organization_id != req.hospital_id:
        raise HTTPException(status_code=403, detail="Hospital staff can only confirm receipt for their own facility")

    item = db.query(SupplyRequestItem).filter(
        SupplyRequestItem.request_id == req.id,
        SupplyRequestItem.product_id == product_id
    ).first()

    if not item:
        raise HTTPException(status_code=404, detail="Requested item not found in this requisition")

    now = datetime.datetime.utcnow()

    # Update item fulfillment
    item.fulfilled_quantity = min(item.requested_quantity, item.fulfilled_quantity + delivered_quantity)

    # Check overall request fulfillment
    allItems = db.query(SupplyRequestItem).filter(SupplyRequestItem.request_id == req.id).all()
    total_requested = sum(i.requested_quantity for i in allItems)
    total_fulfilled = sum(i.fulfilled_quantity for i in allItems)

    if total_fulfilled >= total_requested:
        req.status = "Fulfilled"
    elif total_fulfilled > 0:
        req.status = "Partially Fulfilled"

    # Add delivered stock to Hospital Inventory
    inv = db.query(Inventory).filter(
        Inventory.hospital_id == req.hospital_id,
        Inventory.product_id == product_id
    ).first()

    if not inv:
        prod = db.query(Product).filter(Product.id == product_id).first()
        inv = Inventory(
            hospital_id=req.hospital_id,
            product_id=product_id,
            current_usable_stock=0,
            total_physical_stock=0,
            min_stock_threshold=prod.default_min_threshold,
            target_stock_level=prod.target_stock_level,
            avg_daily_consumption=None,
            last_updated=now
        )
        db.add(inv)
        db.flush()

    prev_usable = inv.current_usable_stock

    # Batch creation or update
    batch = db.query(InventoryBatch).filter(
        InventoryBatch.inventory_id == inv.id,
        InventoryBatch.batch_number == batch_number.strip()
    ).first()

    if batch:
        batch.quantity += delivered_quantity
        batch.initial_quantity += delivered_quantity
        if expiry_date:
            batch.expiry_date = expiry_date
    else:
        batch = InventoryBatch(
            inventory_id=inv.id,
            batch_number=batch_number.strip(),
            quantity=delivered_quantity,
            initial_quantity=delivered_quantity,
            expiry_date=expiry_date or (now + datetime.timedelta(days=365)),
            storage_location="Main Pharmacy Store",
            received_date=now
        )
        db.add(batch)
        db.flush()

    calculate_inventory_levels(db, inv)
    db.commit()

    # Log Stock Movement
    movement = StockMovement(
        hospital_id=req.hospital_id,
        product_id=product_id,
        batch_id=batch.id,
        movement_type="RECEIPT",
        quantity=delivered_quantity,
        previous_stock=prev_usable,
        new_stock=inv.current_usable_stock,
        reason=f"Fulfillment of supply request {req.request_number}",
        reference_number=f"FULFILL-{req.request_number}",
        performed_by_user_id=current_user.id,
        performed_at=now
    )
    db.add(movement)

    # Activity log
    log = ActivityLog(
        user_id=current_user.id,
        user_role=current_user.role,
        user_name=current_user.full_name,
        action_type="DELIVERY_CONFIRMED",
        entity_type="SupplyRequest",
        entity_id=req.request_number,
        details=f"Confirmed delivery receipt of {delivered_quantity} units of {inv.product.name} against requisition {req.request_number}.",
        timestamp=now
    )
    db.add(log)
    db.commit()

    # Recalculate alerts
    alerts = recalculate_alerts_for_inventory(db, inv.id)
    recalculate_supply_gap_alerts(db, req.id)

    return {
        "status": "success",
        "message": f"Confirmed delivery of {delivered_quantity} units. Inventory updated to {inv.current_usable_stock} usable units.",
        "request_status": req.status,
        "new_usable_stock": inv.current_usable_stock,
        "batch_number": batch.batch_number,
        "remaining_alerts_count": len(alerts)
    }
