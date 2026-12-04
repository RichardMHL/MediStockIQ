from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from typing import Optional, Dict, Any, List
import datetime
from ..database import get_db
from ..models import (
    Inventory, InventoryBatch, Product, Hospital, SupplyRequest,
    SupplyRequestItem, SupplierResponse, Alert, SponsorCommitment
)
from ..schemas import DashboardStatsOut
from ..analytics_engine import calculate_inventory_levels

router = APIRouter(prefix="/api/analytics", tags=["Analytics & Reports"])

@router.get("/dashboard-summary", response_model=DashboardStatsOut)
def get_dashboard_summary(
    hospital_id: Optional[int] = None,
    db: Session = Depends(get_db)
):
    inv_query = db.query(Inventory)
    req_query = db.query(SupplyRequest)
    alert_query = db.query(Alert).filter(Alert.is_resolved == False)

    if hospital_id:
        inv_query = inv_query.filter(Inventory.hospital_id == hospital_id)
        req_query = req_query.filter(SupplyRequest.hospital_id == hospital_id)
        alert_query = alert_query.filter(Alert.hospital_id == hospital_id)

    inventories = inv_query.all()
    total_products = len(inventories)
    total_stock_units = sum(i.current_usable_stock for i in inventories)

    stockouts = sum(1 for i in inventories if i.current_usable_stock == 0)
    below_thresh = sum(1 for i in inventories if 0 < i.current_usable_stock <= i.min_stock_threshold)

    # Expiry stats
    now = datetime.datetime.utcnow()
    ninety_days = now + datetime.timedelta(days=90)

    batches_query = db.query(InventoryBatch).join(Inventory)
    if hospital_id:
        batches_query = batches_query.filter(Inventory.hospital_id == hospital_id)

    all_batches = batches_query.filter(InventoryBatch.quantity > 0).all()

    expired_count = 0
    expiring_soon_count = 0

    for b in all_batches:
        if b.expiry_date:
            if b.expiry_date < now:
                expired_count += b.quantity
            elif b.expiry_date <= ninety_days:
                expiring_soon_count += b.quantity

    # Supply request stats
    open_requests = req_query.filter(
        SupplyRequest.status.in_(["Submitted", "Under Review", "Awaiting Supplier Response", "Partially Fulfilled"])
    ).count()

    awaiting_action = req_query.filter(
        SupplyRequest.status.in_(["Submitted", "Awaiting Supplier Response"])
    ).count()

    supply_gaps = alert_query.filter(Alert.alert_type == "SUPPLY_GAP").count()

    return DashboardStatsOut(
        total_products_tracked=total_products,
        total_stock_units=total_stock_units,
        products_below_threshold=below_thresh,
        stockouts_count=stockouts,
        products_expiring_soon=expiring_soon_count,
        products_expired=expired_count,
        open_requests_count=open_requests,
        potential_supply_gaps_count=supply_gaps,
        requests_awaiting_action=awaiting_action
    )

@router.get("/category-distribution")
def get_category_distribution(
    hospital_id: Optional[int] = None,
    db: Session = Depends(get_db)
):
    query = db.query(Inventory).join(Product)
    if hospital_id:
        query = query.filter(Inventory.hospital_id == hospital_id)

    records = query.all()
    categories_data = {}

    for r in records:
        cat = r.product.category
        if cat not in categories_data:
            categories_data[cat] = {
                "category": cat,
                "total_usable_stock": 0,
                "products_count": 0,
                "low_stock_count": 0
            }
        categories_data[cat]["total_usable_stock"] += r.current_usable_stock
        categories_data[cat]["products_count"] += 1
        if r.current_usable_stock <= r.min_stock_threshold:
            categories_data[cat]["low_stock_count"] += 1

    return list(categories_data.values())

@router.get("/shortages-by-category")
def get_shortages_by_category(
    hospital_id: Optional[int] = None,
    db: Session = Depends(get_db)
):
    query = db.query(Alert).join(Product).filter(
        Alert.is_resolved == False,
        Alert.alert_type.in_(["CRITICAL_STOCKOUT", "CRITICAL_BELOW_THRESHOLD", "LOW_STOCK_WARNING"])
    )
    if hospital_id:
        query = query.filter(Alert.hospital_id == hospital_id)

    alerts = query.all()
    cat_counts = {}
    for a in alerts:
        cat = a.product.category
        if cat not in cat_counts:
            cat_counts[cat] = {"category": cat, "critical": 0, "warning": 0}
        if a.severity == "CRITICAL":
            cat_counts[cat]["critical"] += 1
        else:
            cat_counts[cat]["warning"] += 1

    return list(cat_counts.values())

@router.get("/expiry-timeline")
def get_expiry_timeline(
    hospital_id: Optional[int] = None,
    db: Session = Depends(get_db)
):
    now = datetime.datetime.utcnow()
    d30 = now + datetime.timedelta(days=30)
    d60 = now + datetime.timedelta(days=60)
    d90 = now + datetime.timedelta(days=90)

    query = db.query(InventoryBatch).join(Inventory)
    if hospital_id:
        query = query.filter(Inventory.hospital_id == hospital_id)

    batches = query.filter(
        InventoryBatch.quantity > 0,
        InventoryBatch.expiry_date.isnot(None)
    ).all()

    buckets = {
        "Expired": 0,
        "Expiring <= 30 Days": 0,
        "Expiring 31-60 Days": 0,
        "Expiring 61-90 Days": 0,
        "Adequate (> 90 Days)": 0,
    }

    for b in batches:
        if b.expiry_date < now:
            buckets["Expired"] += b.quantity
        elif b.expiry_date <= d30:
            buckets["Expiring <= 30 Days"] += b.quantity
        elif b.expiry_date <= d60:
            buckets["Expiring 31-60 Days"] += b.quantity
        elif b.expiry_date <= d90:
            buckets["Expiring 61-90 Days"] += b.quantity
        else:
            buckets["Adequate (> 90 Days)"] += b.quantity

    return [{"timeframe": k, "units": v} for k, v in buckets.items()]

@router.get("/demand-vs-supply")
def get_demand_vs_supply(db: Session = Depends(get_db)):
    """
    Compares total requested quantities across hospitals with total declared supplier availability.
    """
    items = db.query(SupplyRequestItem).join(SupplyRequest).filter(
        SupplyRequest.status.notin_(["Cancelled", "Draft"])
    ).all()

    demand_map = {}
    for itm in items:
        prod_name = itm.product.name
        if prod_name not in demand_map:
            demand_map[prod_name] = {
                "product_name": prod_name,
                "category": itm.product.category,
                "requested": 0,
                "declared_supply": 0
            }
        demand_map[prod_name]["requested"] += itm.requested_quantity

    # Match supplier declared quantities
    responses = db.query(SupplierResponse).join(SupplyRequest).filter(
        SupplierResponse.response_status.in_(["Accepted", "Partially Accepted"])
    ).all()

    for resp in responses:
        for itm in resp.request.items:
            prod_name = itm.product.name
            if prod_name in demand_map:
                demand_map[prod_name]["declared_supply"] += resp.declared_available_quantity

    # Top items sorted by requested volume
    chart_data = sorted(demand_map.values(), key=lambda x: x["requested"], reverse=True)[:8]
    return chart_data

@router.get("/request-status-breakdown")
def get_request_status_breakdown(
    hospital_id: Optional[int] = None,
    db: Session = Depends(get_db)
):
    query = db.query(SupplyRequest)
    if hospital_id:
        query = query.filter(SupplyRequest.hospital_id == hospital_id)

    reqs = query.all()
    breakdown = {}
    for r in reqs:
        breakdown[r.status] = breakdown.get(r.status, 0) + 1

    return [{"status": k, "count": v} for k, v in breakdown.items()]

@router.get("/inter-hospital-transfers")
def get_inter_hospital_transfer_recommendations(db: Session = Depends(get_db)):
    """
    Identifies medicines approaching expiry (e.g. <= 60 days) at one facility
    while another facility experiences a critical shortage/stockout of the SAME medicine.
    Generates explainable recommendations for authorised personnel to review.
    """
    now = datetime.datetime.utcnow()
    d60 = now + datetime.timedelta(days=60)

    # 1. Find batches expiring within 60 days
    expiring_batches = db.query(InventoryBatch).join(Inventory).filter(
        InventoryBatch.quantity > 0,
        InventoryBatch.expiry_date.isnot(None),
        InventoryBatch.expiry_date >= now,
        InventoryBatch.expiry_date <= d60
    ).all()

    recommendations = []

    for batch in expiring_batches:
        donor_inv = batch.inventory
        product_id = donor_inv.product_id
        donor_hospital = donor_inv.hospital

        # 2. Find any hospital with critical shortage or stockout of this same product
        recipient_invs = db.query(Inventory).filter(
            Inventory.product_id == product_id,
            Inventory.hospital_id != donor_hospital.id,
            Inventory.current_usable_stock <= Inventory.min_stock_threshold
        ).all()

        for rec_inv in recipient_invs:
            recipient_hospital = rec_inv.hospital
            product = donor_inv.product
            days_to_expiry = (batch.expiry_date - now).days

            recommendations.append({
                "product_id": product.id,
                "product_name": product.name,
                "category": product.category,
                "donor_hospital_id": donor_hospital.id,
                "donor_hospital_name": donor_hospital.name,
                "donor_batch_number": batch.batch_number,
                "batch_quantity": batch.quantity,
                "days_until_expiry": days_to_expiry,
                "recipient_hospital_id": recipient_hospital.id,
                "recipient_hospital_name": recipient_hospital.name,
                "recipient_current_stock": rec_inv.current_usable_stock,
                "recipient_min_threshold": rec_inv.min_stock_threshold,
                "suggested_transfer_quantity": min(batch.quantity, rec_inv.target_stock_level - rec_inv.current_usable_stock),
                "recommendation_reason": (
                    f"Authorised medical review recommended: {donor_hospital.name} holds {batch.quantity} units "
                    f"of {product.name} (Batch {batch.batch_number}) expiring in {days_to_expiry} days. "
                    f"{recipient_hospital.name} is currently experiencing a critical shortage "
                    f"({rec_inv.current_usable_stock} units in stock vs {rec_inv.min_stock_threshold} min threshold). "
                    f"A lawful stock transfer could prevent product expiry wastage and address urgent patient needs. "
                    f"Disclaimer: Physical transfers must be verified, approved by authorized pharmacy directors, and comply with cold-chain storage regulations."
                )
            })

    return recommendations
