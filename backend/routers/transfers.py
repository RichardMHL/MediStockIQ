import datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import HospitalTransfer, HospitalCashDonation, Hospital, Product, Inventory, InventoryBatch, StockMovement, ActivityLog
from ..auth import get_current_user

router = APIRouter(prefix="/api/hospital-network", tags=["Hospital Network"])

class TransferCreate(BaseModel):
    source_hospital_id: int
    destination_hospital_id: int
    product_id: int
    quantity: int = Field(gt=0)
    priority: str = "Urgent"
    notes: Optional[str] = None

class TransferUpdate(BaseModel):
    status: Optional[str] = None
    latitude: Optional[float] = Field(default=None, ge=-90, le=90)
    longitude: Optional[float] = Field(default=None, ge=-180, le=180)
    notes: Optional[str] = None

class CashDonationCreate(BaseModel):
    hospital_id: int
    donor_name: str = Field(min_length=2, max_length=150)
    amount_usd: float = Field(gt=0)
    notes: Optional[str] = None

def serialize(t):
    return {"id":t.id,"transfer_number":t.transfer_number,"source_hospital_id":t.source_hospital_id,
        "source_hospital_name":t.source_hospital.name,"destination_hospital_id":t.destination_hospital_id,
        "destination_hospital_name":t.destination_hospital.name,"product_id":t.product_id,
        "product_name":t.product.name,"unit_of_measure":t.product.unit_of_measure,"quantity":t.quantity,
        "estimated_value_usd":t.estimated_value_usd,
        "priority":t.priority,"status":t.status,"notes":t.notes,"latitude":t.dispatch_latitude,
        "longitude":t.dispatch_longitude,"location_updated_at":t.location_updated_at,
        "created_at":t.created_at,"updated_at":t.updated_at}

@router.get("/shortages")
def network_shortages(db: Session = Depends(get_db), user=Depends(get_current_user)):
    rows = db.query(Inventory).filter(Inventory.current_usable_stock <= Inventory.min_stock_threshold).all()
    return [{"hospital_id":i.hospital_id,"hospital_name":i.hospital.name,"product_id":i.product_id,
        "product_name":i.product.name,"category":i.product.category,"unit_of_measure":i.product.unit_of_measure,
        "stock":i.current_usable_stock,"threshold":i.min_stock_threshold,
        "severity":"CRITICAL" if i.current_usable_stock == 0 else "LOW"} for i in rows]

@router.get("/transfers")
def list_transfers(db: Session = Depends(get_db), user=Depends(get_current_user)):
    return [serialize(t) for t in db.query(HospitalTransfer).order_by(HospitalTransfer.created_at.desc()).all()]

@router.get("/cash-donations")
def list_cash_donations(db: Session = Depends(get_db), user=Depends(get_current_user)):
    return [{"id":d.id,"reference_number":d.reference_number,"hospital_id":d.hospital_id,
        "hospital_name":d.hospital.name,"donor_name":d.donor_name,"amount_usd":d.amount_usd,
        "notes":d.notes,"status":d.status,"created_at":d.created_at}
        for d in db.query(HospitalCashDonation).order_by(HospitalCashDonation.created_at.desc()).all()]

@router.post("/cash-donations")
def create_cash_donation(data: CashDonationCreate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    hospital=db.query(Hospital).filter(Hospital.id==data.hospital_id).first()
    if not hospital: raise HTTPException(404,"Hospital not found")
    donation=HospitalCashDonation(reference_number=f"CD-{datetime.datetime.utcnow():%y%m%d%H%M%S}",
        hospital_id=hospital.id,donor_name=data.donor_name,amount_usd=data.amount_usd,notes=data.notes)
    db.add(donation); db.flush()
    db.add(ActivityLog(user_id=user.id,user_role=user.role,user_name=user.full_name,action_type="CASH_DONATION_RECORDED",
        entity_type="HospitalCashDonation",entity_id=str(donation.id),details=f"${data.amount_usd:.2f} pledged to {hospital.name}"))
    db.commit(); db.refresh(donation)
    return {"id":donation.id,"reference_number":donation.reference_number,"hospital_id":donation.hospital_id,
        "hospital_name":hospital.name,"donor_name":donation.donor_name,"amount_usd":donation.amount_usd,
        "notes":donation.notes,"status":donation.status,"created_at":donation.created_at}

@router.post("/transfers")
def create_transfer(data: TransferCreate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    if data.source_hospital_id == data.destination_hospital_id:
        raise HTTPException(400, "Choose two different hospitals")
    source = db.query(Hospital).filter(Hospital.id == data.source_hospital_id).first()
    destination = db.query(Hospital).filter(Hospital.id == data.destination_hospital_id).first()
    product = db.query(Product).filter(Product.id == data.product_id).first()
    if not source or not destination or not product:
        raise HTTPException(404, "Hospital or medicine not found")
    t = HospitalTransfer(transfer_number=f"HT-{datetime.datetime.utcnow():%y%m%d%H%M%S}",
        source_hospital_id=source.id,destination_hospital_id=destination.id,product_id=product.id,
        quantity=data.quantity,estimated_value_usd=round(data.quantity*product.unit_price_estimate_usd,2),
        priority=data.priority,notes=data.notes,status="Requested")
    db.add(t); db.commit(); db.refresh(t)
    return serialize(t)

@router.patch("/transfers/{transfer_id}")
def update_transfer(transfer_id: int, data: TransferUpdate, db: Session = Depends(get_db), user=Depends(get_current_user)):
    t = db.query(HospitalTransfer).filter(HospitalTransfer.id == transfer_id).first()
    if not t: raise HTTPException(404, "Transfer not found")
    if data.status and data.status not in {"Approved","Dispatched","Received","Declined","Cancelled"}:
        raise HTTPException(400, "Invalid transfer status")
    if data.status == "Dispatched" and t.status not in {"Approved","Dispatched"}:
        raise HTTPException(400, "Approve this transfer before dispatch")
    if data.status == "Approved" and t.status != "Requested":
        raise HTTPException(400, "Only requested transfers can be approved")
    if data.status == "Received" and t.status != "Dispatched":
        raise HTTPException(400, "Only dispatched transfers can be received")
    if data.status == "Received":
        source = db.query(Inventory).filter_by(hospital_id=t.source_hospital_id,product_id=t.product_id).first()
        dest = db.query(Inventory).filter_by(hospital_id=t.destination_hospital_id,product_id=t.product_id).first()
        if not source or source.current_usable_stock < t.quantity: raise HTTPException(400, "Donor stock is insufficient")
        if not dest:
            dest=Inventory(hospital_id=t.destination_hospital_id,product_id=t.product_id,current_usable_stock=0,total_physical_stock=0,
                min_stock_threshold=t.product.default_min_threshold, target_stock_level=t.product.target_stock_level)
            db.add(dest); db.flush()
        remaining=t.quantity
        source_batches=db.query(InventoryBatch).filter(InventoryBatch.inventory_id==source.id,InventoryBatch.quantity>0,
            InventoryBatch.status.in_(["usable","expiring_soon"])).order_by(InventoryBatch.expiry_date.asc().nullslast()).all()
        for batch in source_batches:
            moved=min(remaining,batch.quantity)
            batch.quantity-=moved
            if moved:
                db.add(InventoryBatch(inventory_id=dest.id,batch_number=f"{batch.batch_number}-X{t.id}",quantity=moved,
                    initial_quantity=moved,expiry_date=batch.expiry_date,status=batch.status,storage_location="Inter-hospital transfer"))
            remaining-=moved
            if remaining==0: break
        if source_batches and remaining>0: raise HTTPException(400,"Donor has insufficient transferable batch stock")
        before=source.current_usable_stock; source.current_usable_stock-=t.quantity; source.total_physical_stock=max(0,source.total_physical_stock-t.quantity)
        db.add(StockMovement(hospital_id=t.source_hospital_id,product_id=t.product_id,movement_type="TRANSFER_OUT",quantity=t.quantity,
            previous_stock=before,new_stock=source.current_usable_stock,reason="Inter-hospital emergency exchange",reference_number=t.transfer_number))
        before=dest.current_usable_stock; dest.current_usable_stock+=t.quantity; dest.total_physical_stock+=t.quantity
        db.add(StockMovement(hospital_id=t.destination_hospital_id,product_id=t.product_id,movement_type="TRANSFER_IN",quantity=t.quantity,
            previous_stock=before,new_stock=dest.current_usable_stock,reason="Inter-hospital emergency exchange",reference_number=t.transfer_number))
    if data.status: t.status=data.status
    if data.latitude is not None and data.longitude is not None:
        t.dispatch_latitude=data.latitude; t.dispatch_longitude=data.longitude; t.location_updated_at=datetime.datetime.utcnow()
    if data.notes is not None: t.notes=data.notes
    t.updated_at=datetime.datetime.utcnow()
    db.add(ActivityLog(user_id=user.id,user_role=user.role,user_name=user.full_name,action_type="TRANSFER_UPDATED",
        entity_type="HospitalTransfer",entity_id=str(t.id),details=f"{t.transfer_number} status: {t.status}"))
    db.commit(); db.refresh(t)
    return serialize(t)
