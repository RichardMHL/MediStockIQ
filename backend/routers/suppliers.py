from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List, Optional
from ..database import get_db
from ..models import Supplier, Product, User, ActivityLog
from ..schemas import SupplierOut
from ..auth import get_current_user, require_roles
import datetime

router = APIRouter(prefix="/api/suppliers", tags=["Supplier Coordination"])

@router.get("", response_model=List[SupplierOut])
def list_suppliers(
    category: Optional[str] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db)
):
    query = db.query(Supplier)
    if category and category != "All":
        query = query.filter(Supplier.categories_supplied.ilike(f"%{category}%"))
    if search:
        query = query.filter(
            (Supplier.name.ilike(f"%{search}%")) |
            (Supplier.categories_supplied.ilike(f"%{search}%"))
        )
    return query.order_by(Supplier.name).all()

@router.get("/recommendations/{product_id}")
def get_supplier_recommendations(product_id: int, db: Session = Depends(get_db)):
    """
    Returns explainable supplier recommendations for a shortage product based on
    category matching and declared delivery lead time.
    """
    prod = db.query(Product).filter(Product.id == product_id).first()
    if not prod:
        raise HTTPException(status_code=404, detail="Product not found")

    suppliers = db.query(Supplier).all()
    recommendations = []

    for s in suppliers:
        # Match category keyword
        cat_match = prod.category.lower() in s.categories_supplied.lower() or any(
            word.lower() in s.categories_supplied.lower()
            for word in prod.category.split()
        )
        if cat_match:
            recommendations.append({
                "supplier_id": s.id,
                "supplier_name": s.name,
                "lead_time_days": s.lead_time_days,
                "min_order_value_usd": s.min_order_value_usd,
                "contact_email": s.contact_email,
                "contact_phone": s.contact_phone,
                "declared_availability_notes": s.declared_availability_notes,
                "recommendation_reason": (
                    f"Suggested because the supplier has declared availability for '{prod.category}' "
                    f"and an estimated delivery lead time of {s.lead_time_days} days. "
                    f"Availability and delivery have not been independently verified."
                )
            })

    # Sort by lead time (fastest first)
    recommendations.sort(key=lambda r: r["lead_time_days"])

    return {
        "product_id": prod.id,
        "product_name": prod.name,
        "category": prod.category,
        "suggested_suppliers": recommendations
    }

@router.get("/{supplier_id}", response_model=SupplierOut)
def get_supplier(supplier_id: int, db: Session = Depends(get_db)):
    s = db.query(Supplier).filter(Supplier.id == supplier_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Supplier not found")
    return s

@router.put("/{supplier_id}")
def update_supplier_profile(
    supplier_id: int,
    declared_availability_notes: Optional[str] = None,
    lead_time_days: Optional[int] = None,
    min_order_value_usd: Optional[float] = None,
    current_user: User = Depends(require_roles(["supplier", "admin"])),
    db: Session = Depends(get_db)
):
    if current_user.role == "supplier" and current_user.organization_id != supplier_id:
        raise HTTPException(status_code=403, detail="Supplier can only update their own profile")

    s = db.query(Supplier).filter(Supplier.id == supplier_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Supplier not found")

    if declared_availability_notes is not None:
        s.declared_availability_notes = declared_availability_notes
    if lead_time_days is not None:
        s.lead_time_days = lead_time_days
    if min_order_value_usd is not None:
        s.min_order_value_usd = min_order_value_usd

    db.commit()

    log = ActivityLog(
        user_id=current_user.id,
        user_role=current_user.role,
        user_name=current_user.full_name,
        action_type="SUPPLIER_PROFILE_UPDATE",
        entity_type="Supplier",
        entity_id=str(s.id),
        details=f"Updated supplier availability and lead times for {s.name}.",
        timestamp=datetime.datetime.utcnow()
    )
    db.add(log)
    db.commit()

    return {"status": "success", "message": "Supplier profile updated successfully"}
