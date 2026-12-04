from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from typing import List, Optional
import datetime
from ..database import get_db
from ..models import (
    Inventory, InventoryBatch, Product, Hospital, StockMovement,
    ActivityLog, User
)
from ..schemas import (
    InventoryOut, BatchOut, StockReceiptCreate, StockIssueCreate,
    StockAdjustmentCreate, InventoryThresholdUpdate, StockMovementOut
)
from ..auth import get_current_user, require_roles
from ..analytics_engine import (
    calculate_inventory_levels, recalculate_alerts_for_inventory
)

router = APIRouter(prefix="/api/inventory", tags=["Inventory"])

def compute_status_label(inv: Inventory) -> str:
    if inv.current_usable_stock == 0:
        return "Stockout"
    if inv.current_usable_stock <= inv.min_stock_threshold:
        return "Critical Low"
    if inv.avg_daily_consumption and inv.avg_daily_consumption > 0:
        if (inv.current_usable_stock - (inv.avg_daily_consumption * 14)) <= inv.min_stock_threshold:
            return "Low Warning"
    if inv.current_usable_stock >= (inv.target_stock_level * 1.5):
        return "Surplus"
    return "Adequate"

@router.get("", response_model=List[InventoryOut])
def list_inventory(
    hospital_id: Optional[int] = None,
    category: Optional[str] = None,
    stock_status: Optional[str] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db)
):
    query = db.query(Inventory).join(Product).join(Hospital)

    if hospital_id:
        query = query.filter(Inventory.hospital_id == hospital_id)
    if category and category != "All":
        query = query.filter(Product.category == category)
    if search:
        search_fmt = f"%{search.strip()}%"
        query = query.filter(
            (Product.name.ilike(search_fmt)) |
            (Product.generic_name.ilike(search_fmt)) |
            (Product.code.ilike(search_fmt))
        )

    records = query.all()
    results = []

    for inv in records:
        # Calculate levels and days of cover
        calculate_inventory_levels(db, inv)
        days_of_cover = None
        if inv.avg_daily_consumption and inv.avg_daily_consumption > 0:
            days_of_cover = round(inv.current_usable_stock / inv.avg_daily_consumption, 1)

        st_label = compute_status_label(inv)

        if stock_status and stock_status != "All":
            if stock_status == "Stockout" and st_label != "Stockout":
                continue
            if stock_status == "Critical Low" and st_label not in ["Stockout", "Critical Low"]:
                continue
            if stock_status == "Low Warning" and st_label != "Low Warning":
                continue
            if stock_status == "Adequate" and st_label != "Adequate":
                continue

        # Format batches
        batches_out = []
        for b in inv.batches:
            batches_out.append(BatchOut(
                id=b.id,
                inventory_id=b.inventory_id,
                batch_number=b.batch_number,
                quantity=b.quantity,
                initial_quantity=b.initial_quantity,
                expiry_date=b.expiry_date,
                status=b.status,
                storage_location=b.storage_location,
                received_date=b.received_date
            ))

        results.append(InventoryOut(
            id=inv.id,
            hospital_id=inv.hospital_id,
            hospital_name=inv.hospital.name if inv.hospital else None,
            product_id=inv.product_id,
            product=inv.product,
            current_usable_stock=inv.current_usable_stock,
            total_physical_stock=inv.total_physical_stock,
            min_stock_threshold=inv.min_stock_threshold,
            target_stock_level=inv.target_stock_level,
            avg_daily_consumption=inv.avg_daily_consumption,
            days_of_cover=days_of_cover,
            status_label=st_label,
            batches=batches_out,
            last_updated=inv.last_updated
        ))

    return results

@router.get("/movements", response_model=List[StockMovementOut])
def list_stock_movements(
    hospital_id: Optional[int] = None,
    product_id: Optional[int] = None,
    movement_type: Optional[str] = None,
    limit: int = 100,
    db: Session = Depends(get_db)
):
    query = db.query(StockMovement).join(Hospital).join(Product)
    if hospital_id:
        query = query.filter(StockMovement.hospital_id == hospital_id)
    if product_id:
        query = query.filter(StockMovement.product_id == product_id)
    if movement_type and movement_type != "All":
        query = query.filter(StockMovement.movement_type == movement_type)

    movements = query.order_by(StockMovement.performed_at.desc()).limit(limit).all()

    out = []
    for m in movements:
        out.append(StockMovementOut(
            id=m.id,
            hospital_id=m.hospital_id,
            hospital_name=m.hospital.name if m.hospital else None,
            product_id=m.product_id,
            product_name=m.product.name if m.product else None,
            batch_id=m.batch_id,
            movement_type=m.movement_type,
            quantity=m.quantity,
            previous_stock=m.previous_stock,
            new_stock=m.new_stock,
            reason=m.reason,
            reference_number=m.reference_number,
            performed_by_user=m.user.full_name if m.user else "System",
            performed_at=m.performed_at
        ))
    return out

@router.get("/{inventory_id}", response_model=InventoryOut)
def get_inventory_item(inventory_id: int, db: Session = Depends(get_db)):
    inv = db.query(Inventory).filter(Inventory.id == inventory_id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Inventory record not found")

    calculate_inventory_levels(db, inv)
    days_of_cover = None
    if inv.avg_daily_consumption and inv.avg_daily_consumption > 0:
        days_of_cover = round(inv.current_usable_stock / inv.avg_daily_consumption, 1)

    batches_out = [
        BatchOut(
            id=b.id,
            inventory_id=b.inventory_id,
            batch_number=b.batch_number,
            quantity=b.quantity,
            initial_quantity=b.initial_quantity,
            expiry_date=b.expiry_date,
            status=b.status,
            storage_location=b.storage_location,
            received_date=b.received_date
        ) for b in inv.batches
    ]

    return InventoryOut(
        id=inv.id,
        hospital_id=inv.hospital_id,
        hospital_name=inv.hospital.name if inv.hospital else None,
        product_id=inv.product_id,
        product=inv.product,
        current_usable_stock=inv.current_usable_stock,
        total_physical_stock=inv.total_physical_stock,
        min_stock_threshold=inv.min_stock_threshold,
        target_stock_level=inv.target_stock_level,
        avg_daily_consumption=inv.avg_daily_consumption,
        days_of_cover=days_of_cover,
        status_label=compute_status_label(inv),
        batches=batches_out,
        last_updated=inv.last_updated
    )

@router.post("/receipt")
def record_stock_receipt(
    data: StockReceiptCreate,
    current_user: User = Depends(require_roles(["hospital_staff", "admin"])),
    db: Session = Depends(get_db)
):
    """
    Records fictional medical stock receipt.
    Validates quantity > 0, updates or creates batch, recalcs usable stock,
    recalculates shortage & expiry alerts, and logs movement.
    """
    # Permission check: hospital staff can only record for their own hospital unless admin
    if current_user.role == "hospital_staff" and current_user.organization_id != data.hospital_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hospital staff can only record stock receipts for their own facility"
        )

    inv = db.query(Inventory).filter(
        Inventory.hospital_id == data.hospital_id,
        Inventory.product_id == data.product_id
    ).first()

    now = datetime.datetime.utcnow()

    # If inventory record does not exist for this hospital-product pair, initialize it
    if not inv:
        prod = db.query(Product).filter(Product.id == data.product_id).first()
        if not prod:
            raise HTTPException(status_code=404, detail="Product not found")
        inv = Inventory(
            hospital_id=data.hospital_id,
            product_id=data.product_id,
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

    # Check if batch with this batch_number exists for this inventory
    batch = db.query(InventoryBatch).filter(
        InventoryBatch.inventory_id == inv.id,
        InventoryBatch.batch_number == data.batch_number.strip()
    ).first()

    if batch:
        batch.quantity += data.quantity
        batch.initial_quantity += data.quantity
        if data.expiry_date:
            batch.expiry_date = data.expiry_date
    else:
        batch = InventoryBatch(
            inventory_id=inv.id,
            batch_number=data.batch_number.strip(),
            quantity=data.quantity,
            initial_quantity=data.quantity,
            expiry_date=data.expiry_date,
            storage_location=data.storage_location or "Main Pharmacy Store",
            received_date=now
        )
        db.add(batch)
        db.flush()

    # Recalculate inventory totals and exclude expired batches
    calculate_inventory_levels(db, inv)
    db.commit()

    # Record stock movement
    movement = StockMovement(
        hospital_id=data.hospital_id,
        product_id=data.product_id,
        batch_id=batch.id,
        movement_type="RECEIPT",
        quantity=data.quantity,
        previous_stock=prev_usable,
        new_stock=inv.current_usable_stock,
        reason=data.reason,
        reference_number=data.reference_number or f"REC-{now.strftime('%Y%m%d%H%M')}",
        performed_by_user_id=current_user.id,
        performed_at=now
    )
    db.add(movement)

    # Activity log
    log = ActivityLog(
        user_id=current_user.id,
        user_role=current_user.role,
        user_name=current_user.full_name,
        action_type="STOCK_RECEIPT",
        entity_type="Inventory",
        entity_id=str(inv.id),
        details=f"Received {data.quantity} units of {inv.product.name} (Batch: {batch.batch_number}).",
        timestamp=now
    )
    db.add(log)
    db.commit()

    # Recalculate shortage & expiry alerts for this inventory
    alerts = recalculate_alerts_for_inventory(db, inv.id)

    return {
        "status": "success",
        "message": f"Successfully received {data.quantity} units of {inv.product.name}.",
        "previous_usable_stock": prev_usable,
        "new_usable_stock": inv.current_usable_stock,
        "batch_number": batch.batch_number,
        "updated_alerts_count": len(alerts)
    }

@router.post("/issue")
def record_stock_issue(
    data: StockIssueCreate,
    current_user: User = Depends(require_roles(["hospital_staff", "admin"])),
    db: Session = Depends(get_db)
):
    """
    Records stock issued for clinical dispensing / patient care.
    Validates quantity > 0, enforces non-negative balance, applies FEFO across batches,
    updates stock, regenerates shortage alerts, and records movement.
    """
    if current_user.role == "hospital_staff" and current_user.organization_id != data.hospital_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hospital staff can only issue stock for their own facility"
        )

    inv = db.query(Inventory).filter(
        Inventory.hospital_id == data.hospital_id,
        Inventory.product_id == data.product_id
    ).first()

    if not inv:
        raise HTTPException(status_code=404, detail="Inventory record not found")

    # Refresh current levels first
    calculate_inventory_levels(db, inv)

    if inv.current_usable_stock < data.quantity:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Insufficient usable stock! Requested {data.quantity}, but only {inv.current_usable_stock} usable units are available."
        )

    prev_usable = inv.current_usable_stock
    remaining_to_deduct = data.quantity
    now = datetime.datetime.utcnow()

    # If specific batch requested
    if data.batch_id:
        batch = db.query(InventoryBatch).filter(
            InventoryBatch.id == data.batch_id,
            InventoryBatch.inventory_id == inv.id
        ).first()
        if not batch or batch.status == "expired":
            raise HTTPException(status_code=400, detail="Specified batch is invalid or expired")
        if batch.quantity < data.quantity:
            raise HTTPException(
                status_code=400,
                detail=f"Batch {batch.batch_number} only has {batch.quantity} units available"
            )
        batch.quantity -= data.quantity
        deducted_batch_id = batch.id
    else:
        # FEFO strategy: order usable batches by expiry date (nulls last)
        usable_batches = [
            b for b in inv.batches
            if b.status != "expired" and b.quantity > 0
        ]
        usable_batches.sort(key=lambda b: (b.expiry_date is None, b.expiry_date))

        deducted_batch_id = None
        for b in usable_batches:
            if remaining_to_deduct <= 0:
                break
            deduct = min(b.quantity, remaining_to_deduct)
            b.quantity -= deduct
            remaining_to_deduct -= deduct
            deducted_batch_id = b.id

    calculate_inventory_levels(db, inv)
    db.commit()

    # Movement log
    movement = StockMovement(
        hospital_id=data.hospital_id,
        product_id=data.product_id,
        batch_id=deducted_batch_id,
        movement_type="ISSUE",
        quantity=data.quantity,
        previous_stock=prev_usable,
        new_stock=inv.current_usable_stock,
        reason=f"{data.reason} - Recipient: {data.recipient_department}",
        reference_number=data.reference_number or f"ISS-{now.strftime('%Y%m%d%H%M')}",
        performed_by_user_id=current_user.id,
        performed_at=now
    )
    db.add(movement)

    # Activity log
    log = ActivityLog(
        user_id=current_user.id,
        user_role=current_user.role,
        user_name=current_user.full_name,
        action_type="STOCK_ISSUE",
        entity_type="Inventory",
        entity_id=str(inv.id),
        details=f"Issued {data.quantity} units of {inv.product.name} to {data.recipient_department}.",
        timestamp=now
    )
    db.add(log)
    db.commit()

    # Recalculate alerts immediately!
    alerts = recalculate_alerts_for_inventory(db, inv.id)

    return {
        "status": "success",
        "message": f"Successfully issued {data.quantity} units of {inv.product.name}.",
        "previous_usable_stock": prev_usable,
        "new_usable_stock": inv.current_usable_stock,
        "triggered_alerts": [a.alert_type for a in alerts]
    }

@router.post("/adjustment")
def record_stock_adjustment(
    data: StockAdjustmentCreate,
    current_user: User = Depends(require_roles(["hospital_staff", "admin"])),
    db: Session = Depends(get_db)
):
    """
    Adjusts inventory balance to match physical audit.
    Prevents negative balances and updates shortage alerts.
    """
    if current_user.role == "hospital_staff" and current_user.organization_id != data.hospital_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hospital staff can only adjust inventory balances for their own facility"
        )

    inv = db.query(Inventory).filter(
        Inventory.hospital_id == data.hospital_id,
        Inventory.product_id == data.product_id
    ).first()

    if not inv:
        raise HTTPException(status_code=404, detail="Inventory record not found")

    now = datetime.datetime.utcnow()
    prev_usable = inv.current_usable_stock
    diff = data.adjusted_usable_stock - prev_usable

    # Adjust batch or primary batch
    if inv.batches:
        primary_batch = inv.batches[0]
        primary_batch.quantity = max(0, primary_batch.quantity + diff)
    else:
        batch = InventoryBatch(
            inventory_id=inv.id,
            batch_number="BAT-ADJ-AUDIT",
            quantity=data.adjusted_usable_stock,
            initial_quantity=data.adjusted_usable_stock,
            expiry_date=now + datetime.timedelta(days=365),
            storage_location="Main Store",
            received_date=now
        )
        db.add(batch)

    calculate_inventory_levels(db, inv)
    db.commit()

    # Movement
    movement = StockMovement(
        hospital_id=data.hospital_id,
        product_id=data.product_id,
        batch_id=data.batch_id,
        movement_type="ADJUSTMENT",
        quantity=abs(diff),
        previous_stock=prev_usable,
        new_stock=inv.current_usable_stock,
        reason=f"Stock Audit Adjustment: {data.reason}",
        reference_number=f"ADJ-{now.strftime('%Y%m%d%H%M')}",
        performed_by_user_id=current_user.id,
        performed_at=now
    )
    db.add(movement)

    log = ActivityLog(
        user_id=current_user.id,
        user_role=current_user.role,
        user_name=current_user.full_name,
        action_type="STOCK_ADJUSTMENT",
        entity_type="Inventory",
        entity_id=str(inv.id),
        details=f"Adjusted {inv.product.name} usable stock from {prev_usable} to {inv.current_usable_stock}. Reason: {data.reason}",
        timestamp=now
    )
    db.add(log)
    db.commit()

    alerts = recalculate_alerts_for_inventory(db, inv.id)

    return {
        "status": "success",
        "message": f"Inventory adjusted to {inv.current_usable_stock} units.",
        "previous_usable_stock": prev_usable,
        "new_usable_stock": inv.current_usable_stock,
        "updated_alerts_count": len(alerts)
    }

@router.put("/{inventory_id}/thresholds")
def update_inventory_thresholds(
    inventory_id: int,
    data: InventoryThresholdUpdate,
    current_user: User = Depends(require_roles(["admin", "hospital_staff"])),
    db: Session = Depends(get_db)
):
    inv = db.query(Inventory).filter(Inventory.id == inventory_id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Inventory record not found")

    if current_user.role == "hospital_staff" and current_user.organization_id != inv.hospital_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hospital staff can only configure thresholds for their own facility"
        )

    inv.min_stock_threshold = data.min_stock_threshold
    inv.target_stock_level = data.target_stock_level
    inv.avg_daily_consumption = data.avg_daily_consumption
    inv.last_updated = datetime.datetime.utcnow()
    db.commit()

    # Trigger alert re-evaluation with the new thresholds!
    alerts = recalculate_alerts_for_inventory(db, inv.id)

    log = ActivityLog(
        user_id=current_user.id,
        user_role=current_user.role,
        user_name=current_user.full_name,
        action_type="THRESHOLD_UPDATE",
        entity_type="Inventory",
        entity_id=str(inv.id),
        details=f"Updated thresholds for {inv.product.name} (Min: {data.min_stock_threshold}, Target: {data.target_stock_level}, Daily Burn: {data.avg_daily_consumption}).",
        timestamp=datetime.datetime.utcnow()
    )
    db.add(log)
    db.commit()

    return {
        "status": "success",
        "message": "Inventory thresholds updated successfully and alerts recomputed.",
        "min_stock_threshold": inv.min_stock_threshold,
        "target_stock_level": inv.target_stock_level,
        "avg_daily_consumption": inv.avg_daily_consumption,
        "active_alerts_count": len(alerts)
    }
