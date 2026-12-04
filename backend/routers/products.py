from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List, Optional
from ..database import get_db
from ..models import Product, User, ActivityLog
from ..schemas import ProductOut, ProductCreate
from ..auth import get_current_user, require_roles
import datetime

router = APIRouter(prefix="/api/products", tags=["Products"])

@router.get("", response_model=List[ProductOut])
def list_products(
    category: Optional[str] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db)
):
    query = db.query(Product).filter(Product.is_active == True)
    if category and category != "All":
        query = query.filter(Product.category == category)
    if search:
        search_fmt = f"%{search.strip()}%"
        query = query.filter(
            (Product.name.ilike(search_fmt)) |
            (Product.generic_name.ilike(search_fmt)) |
            (Product.code.ilike(search_fmt))
        )
    return query.order_by(Product.category, Product.name).all()

@router.get("/categories", response_model=List[str])
def list_categories(db: Session = Depends(get_db)):
    results = db.query(Product.category).distinct().all()
    return [r[0] for r in results if r[0]]

@router.get("/{product_id}", response_model=ProductOut)
def get_product(product_id: int, db: Session = Depends(get_db)):
    p = db.query(Product).filter(Product.id == product_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Product not found")
    return p

@router.post("", response_model=ProductOut)
def create_product(
    data: ProductCreate,
    current_user: User = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db)
):
    existing = db.query(Product).filter(Product.code == data.code).first()
    if existing:
        raise HTTPException(status_code=400, detail="Product code already exists")
    
    product = Product(**data.dict())
    db.add(product)
    db.commit()
    db.refresh(product)

    log = ActivityLog(
        user_id=current_user.id,
        user_role=current_user.role,
        user_name=current_user.full_name,
        action_type="PRODUCT_CREATED",
        entity_type="Product",
        entity_id=str(product.id),
        details=f"Created product {product.name} ({product.code}).",
        timestamp=datetime.datetime.utcnow()
    )
    db.add(log)
    db.commit()

    return product
