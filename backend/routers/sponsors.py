from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List, Optional
from ..database import get_db
from ..models import Sponsor, SupplyRequest, SupplyRequestItem, SponsorCommitment, Hospital, Product, Alert
from ..schemas import SponsorOut
from ..auth import get_current_user

router = APIRouter(prefix="/api/sponsors", tags=["Sponsor Coordination"])

@router.get("", response_model=List[SponsorOut])
def list_sponsors(db: Session = Depends(get_db)):
    return db.query(Sponsor).order_by(Sponsor.name).all()

@router.get("/unmet-needs")
def list_unmet_supply_needs(db: Session = Depends(get_db)):
    """
    Returns hospital supply requisitions and critical shortages requiring sponsor support.
    Calculates funded vs unfunded gap amounts without real financial transactions.
    """
    # Find active supply requests not yet fulfilled or cancelled
    requests = db.query(SupplyRequest).filter(
        SupplyRequest.status.in_(["Submitted", "Under Review", "Awaiting Supplier Response", "Partially Fulfilled"])
    ).order_by(
        SupplyRequest.priority == "Critical Emergency",
        SupplyRequest.priority == "Urgent",
        SupplyRequest.created_at.desc()
    ).all()

    needs = []
    for req in requests:
        items_detail = []
        for item in req.items:
            items_detail.append({
                "product_id": item.product_id,
                "product_name": item.product.name if item.product else "Unknown",
                "category": item.product.category if item.product else "General",
                "requested_quantity": item.requested_quantity,
                "fulfilled_quantity": item.fulfilled_quantity,
                "unit_price_estimate_usd": item.unit_price_estimate_usd,
                "total_estimated_usd": round(item.requested_quantity * item.unit_price_estimate_usd, 2)
            })

        total_pledged = sum(c.committed_amount_usd for c in req.sponsor_commitments if c.status != "Cancelled")
        unfunded_gap = max(0.0, req.estimated_cost_usd - total_pledged)

        needs.append({
            "request_id": req.id,
            "request_number": req.request_number,
            "hospital_id": req.hospital_id,
            "hospital_name": req.hospital.name if req.hospital else "Hospital",
            "province": req.hospital.province if req.hospital else "Zimbabwe",
            "priority": req.priority,
            "status": req.status,
            "reason": req.reason,
            "estimated_cost_usd": req.estimated_cost_usd,
            "total_pledged_usd": round(total_pledged, 2),
            "unfunded_gap_usd": round(unfunded_gap, 2),
            "created_at": req.created_at,
            "items": items_detail,
            "commitments_count": len(req.sponsor_commitments)
        })

    return needs

@router.get("/{sponsor_id}", response_model=SponsorOut)
def get_sponsor(sponsor_id: int, db: Session = Depends(get_db)):
    s = db.query(Sponsor).filter(Sponsor.id == sponsor_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Sponsor not found")
    return s
