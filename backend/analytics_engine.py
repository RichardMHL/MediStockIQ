import datetime
from typing import List, Dict, Any, Optional
from sqlalchemy.orm import Session
from .models import Inventory, InventoryBatch, Alert, Product, Hospital, SupplyRequest, SupplyRequestItem, SupplierResponse, SystemSetting, ActivityLog

def get_system_setting(db: Session, key: str, default_value: str) -> str:
    setting = db.query(SystemSetting).filter(SystemSetting.key == key).first()
    if setting:
        return setting.value
    return default_value

def calculate_inventory_levels(db: Session, inventory: Inventory) -> Dict[str, Any]:
    """
    Recalculates usable vs expired stock for an inventory record by examining batches.
    Excludes expired batches from usable stock.
    Updates inventory.current_usable_stock and inventory.total_physical_stock.
    """
    now = datetime.datetime.utcnow()
    total_physical = 0
    total_usable = 0
    expired_count = 0
    expiring_30_count = 0
    expiring_60_count = 0
    expiring_90_count = 0

    batches = db.query(InventoryBatch).filter(InventoryBatch.inventory_id == inventory.id).all()

    for batch in batches:
        total_physical += batch.quantity
        if batch.quantity <= 0:
            batch.status = "depleted"
            continue

        if batch.expiry_date:
            days_to_expiry = (batch.expiry_date - now).days
            if days_to_expiry < 0:
                batch.status = "expired"
                expired_count += batch.quantity
            elif days_to_expiry <= 30:
                batch.status = "expiring_30"
                expiring_30_count += batch.quantity
                total_usable += batch.quantity
            elif days_to_expiry <= 60:
                batch.status = "expiring_60"
                expiring_60_count += batch.quantity
                total_usable += batch.quantity
            elif days_to_expiry <= 90:
                batch.status = "expiring_90"
                expiring_90_count += batch.quantity
                total_usable += batch.quantity
            else:
                batch.status = "usable"
                total_usable += batch.quantity
        else:
            batch.status = "usable"
            total_usable += batch.quantity

    inventory.total_physical_stock = total_physical
    inventory.current_usable_stock = total_usable
    inventory.last_updated = now

    return {
        "total_physical": total_physical,
        "total_usable": total_usable,
        "expired": expired_count,
        "expiring_30": expiring_30_count,
        "expiring_60": expiring_60_count,
        "expiring_90": expiring_90_count,
    }

def recalculate_alerts_for_inventory(db: Session, inventory_id: int) -> List[Alert]:
    """
    Evaluates rules 1, 2, 3, 4, 5, 7 for a specific inventory record.
    Deactivates obsolete active alerts and creates new alerts as conditions require.
    """
    now = datetime.datetime.utcnow()
    inventory = db.query(Inventory).filter(Inventory.id == inventory_id).first()
    if not inventory:
        return []

    # First update batches and usable counts
    batch_stats = calculate_inventory_levels(db, inventory)
    product = db.query(Product).filter(Product.id == inventory.product_id).first()
    hospital = db.query(Hospital).filter(Hospital.id == inventory.hospital_id).first()

    warning_days = int(get_system_setting(db, "LOW_STOCK_WARNING_DAYS", "14"))

    # Resolve existing unresolved alerts for this hospital & product to refresh with fresh evaluations
    existing_alerts = db.query(Alert).filter(
        Alert.hospital_id == inventory.hospital_id,
        Alert.product_id == inventory.product_id,
        Alert.is_resolved == False
    ).all()

    generated_alerts = []

    # Rule 3 & 7: Days of Cover & Projected Stockout
    days_of_cover: Optional[float] = None
    days_of_cover_text = "Insufficient consumption data"
    projected_stockout_date: Optional[str] = None

    if inventory.avg_daily_consumption and inventory.avg_daily_consumption > 0:
        days_of_cover = round(inventory.current_usable_stock / inventory.avg_daily_consumption, 1)
        days_of_cover_text = f"{days_of_cover} days"
        est_stockout_dt = now + datetime.timedelta(days=days_of_cover)
        projected_stockout_date = est_stockout_dt.strftime("%Y-%m-%d")

    # Rule 4: Recommended Reorder Quantity
    suggested_reorder = max(0, inventory.target_stock_level - inventory.current_usable_stock)

    # RULE 1: CRITICAL SHORTAGE (Stockout or Below Threshold)
    if inventory.current_usable_stock == 0:
        alert = Alert(
            hospital_id=inventory.hospital_id,
            product_id=inventory.product_id,
            alert_type="CRITICAL_STOCKOUT",
            severity="CRITICAL",
            message=f"CRITICAL: {product.name} is completely OUT OF STOCK at {hospital.name}.",
            explanation=(
                f"Usable stock is 0 {product.unit_of_measure} (Minimum threshold: {inventory.min_stock_threshold}). "
                f"Average daily consumption: {inventory.avg_daily_consumption or 'Unknown'} {product.unit_of_measure}/day. "
                f"Days of cover: 0 days. Immediate clinical risk."
            ),
            recommended_action=(
                f"Submit emergency procurement request for estimated replenishment of {suggested_reorder} {product.unit_of_measure}. "
                f"Check partner facilities for urgent transfer feasibility."
            ),
            metrics_snapshot={
                "current_usable_stock": 0,
                "min_threshold": inventory.min_stock_threshold,
                "target_stock_level": inventory.target_stock_level,
                "suggested_reorder_qty": suggested_reorder,
                "days_of_cover": days_of_cover,
                "projected_stockout": now.strftime("%Y-%m-%d"),
            },
            is_resolved=False,
            created_at=now
        )
        db.add(alert)
        generated_alerts.append(alert)

    elif inventory.current_usable_stock <= inventory.min_stock_threshold:
        alert = Alert(
            hospital_id=inventory.hospital_id,
            product_id=inventory.product_id,
            alert_type="CRITICAL_BELOW_THRESHOLD",
            severity="CRITICAL",
            message=f"CRITICAL: {product.name} stock ({inventory.current_usable_stock}) is below safety threshold ({inventory.min_stock_threshold}).",
            explanation=(
                f"Current usable stock is {inventory.current_usable_stock} {product.unit_of_measure}, which breaches the safety threshold of {inventory.min_stock_threshold}. "
                f"Estimated Days of Cover: {days_of_cover_text}. "
                + (f"Projected stockout date: {projected_stockout_date}." if projected_stockout_date else "Consumption rate unknown.")
            ),
            recommended_action=(
                f"Initiate replenishment order for {suggested_reorder} {product.unit_of_measure} to restore target reserve ({inventory.target_stock_level} {product.unit_of_measure})."
            ),
            metrics_snapshot={
                "current_usable_stock": inventory.current_usable_stock,
                "min_threshold": inventory.min_stock_threshold,
                "target_stock_level": inventory.target_stock_level,
                "suggested_reorder_qty": suggested_reorder,
                "days_of_cover": days_of_cover,
                "projected_stockout": projected_stockout_date,
            },
            is_resolved=False,
            created_at=now
        )
        db.add(alert)
        generated_alerts.append(alert)

    # RULE 2: LOW STOCK (Projected to breach threshold within warning period)
    elif inventory.avg_daily_consumption and inventory.avg_daily_consumption > 0:
        stock_after_warning = inventory.current_usable_stock - (inventory.avg_daily_consumption * warning_days)
        if stock_after_warning <= inventory.min_stock_threshold:
            alert = Alert(
                hospital_id=inventory.hospital_id,
                product_id=inventory.product_id,
                alert_type="LOW_STOCK_WARNING",
                severity="HIGH",
                message=f"WARNING: {product.name} projected to fall below safety threshold within {warning_days} days.",
                explanation=(
                    f"Current usable stock is {inventory.current_usable_stock} {product.unit_of_measure}. "
                    f"At average daily burn rate of {inventory.avg_daily_consumption} {product.unit_of_measure}/day, "
                    f"stock will breach the minimum threshold ({inventory.min_stock_threshold}) in approximately "
                    f"{max(1, round((inventory.current_usable_stock - inventory.min_stock_threshold) / inventory.avg_daily_consumption, 1))} days. "
                    f"Days of cover: {days_of_cover_text}."
                ),
                recommended_action=(
                    f"Review supplier lead times and plan purchase order for {suggested_reorder} {product.unit_of_measure} before shortage occurs."
                ),
                metrics_snapshot={
                    "current_usable_stock": inventory.current_usable_stock,
                    "min_threshold": inventory.min_stock_threshold,
                    "target_stock_level": inventory.target_stock_level,
                    "suggested_reorder_qty": suggested_reorder,
                    "days_of_cover": days_of_cover,
                    "projected_stockout": projected_stockout_date,
                },
                is_resolved=False,
                created_at=now
            )
            db.add(alert)
            generated_alerts.append(alert)

    # RULE 5: EXPIRY RISK ALERTS
    if batch_stats["expired"] > 0:
        alert = Alert(
            hospital_id=inventory.hospital_id,
            product_id=inventory.product_id,
            alert_type="EXPIRED_STOCK",
            severity="CRITICAL",
            message=f"EXPIRED STOCK: {batch_stats['expired']} units of {product.name} have expired.",
            explanation=(
                f"{batch_stats['expired']} units have passed their expiration date and have been automatically quarantined and excluded from usable stock. "
                f"Total physical stock: {inventory.total_physical_stock}, Usable stock: {inventory.current_usable_stock}."
            ),
            recommended_action=(
                "Quarantine expired batches immediately in accordance with pharmaceutical disposal protocols. "
                "Verify replacement stock to maintain patient coverage."
            ),
            metrics_snapshot={
                "expired_units": batch_stats["expired"],
                "usable_stock": inventory.current_usable_stock,
            },
            is_resolved=False,
            created_at=now
        )
        db.add(alert)
        generated_alerts.append(alert)

    if batch_stats["expiring_30"] > 0:
        alert = Alert(
            hospital_id=inventory.hospital_id,
            product_id=inventory.product_id,
            alert_type="EXPIRING_30_DAYS",
            severity="HIGH",
            message=f"EXPIRY WARNING: {batch_stats['expiring_30']} units of {product.name} expire within 30 days.",
            explanation=(
                f"{batch_stats['expiring_30']} units are approaching expiry within 30 days. "
                f"At current consumption rate ({inventory.avg_daily_consumption or 'unknown'} / day), "
                f"risk of wastage exists unless prioritized for immediate dispensing or inter-facility transfer."
            ),
            recommended_action=(
                "Apply First-Expired, First-Out (FEFO) dispensing policy. "
                "Authorised personnel should assess whether an approved inter-hospital transfer to a higher-volume hospital could prevent stock loss."
            ),
            metrics_snapshot={
                "expiring_30_units": batch_stats["expiring_30"],
                "usable_stock": inventory.current_usable_stock,
            },
            is_resolved=False,
            created_at=now
        )
        db.add(alert)
        generated_alerts.append(alert)

    elif batch_stats["expiring_60"] > 0:
        alert = Alert(
            hospital_id=inventory.hospital_id,
            product_id=inventory.product_id,
            alert_type="EXPIRING_60_DAYS",
            severity="MEDIUM",
            message=f"EXPIRY ADVISORY: {batch_stats['expiring_60']} units of {product.name} expire within 60 days.",
            explanation=f"Batch stock approaching expiry within 60 days. Early monitoring recommended.",
            recommended_action="Prioritize batch usage in pharmacy dispensing queues.",
            metrics_snapshot={"expiring_60_units": batch_stats["expiring_60"]},
            is_resolved=False,
            created_at=now
        )
        db.add(alert)
        generated_alerts.append(alert)

    # Mark old alerts that are no longer triggered as resolved
    new_types = {a.alert_type for a in generated_alerts}
    for old_alert in existing_alerts:
        if old_alert.alert_type not in new_types:
            old_alert.is_resolved = True
            old_alert.resolved_at = now

    db.commit()
    return generated_alerts

def recalculate_supply_gap_alerts(db: Session, request_id: int) -> Optional[Alert]:
    """
    Evaluates RULE 6: Potential Supply Gap between requested quantity and declared supplier availability.
    """
    now = datetime.datetime.utcnow()
    req = db.query(SupplyRequest).filter(SupplyRequest.id == request_id).first()
    if not req:
        return None

    hospital = db.query(Hospital).filter(Hospital.id == req.hospital_id).first()

    # Sum requested quantities
    items = db.query(SupplyRequestItem).filter(SupplyRequestItem.request_id == req.id).all()
    total_requested = sum(item.requested_quantity for item in items)

    # Sum declared available supplier responses
    responses = db.query(SupplierResponse).filter(
        SupplierResponse.request_id == req.id,
        SupplierResponse.response_status.in_(["Accepted", "Partially Accepted"])
    ).all()
    total_declared = sum(r.declared_available_quantity for r in responses)

    potential_gap = max(0, total_requested - total_declared)

    # Check existing supply gap alert for this request
    existing_alert = db.query(Alert).filter(
        Alert.hospital_id == req.hospital_id,
        Alert.alert_type == "SUPPLY_GAP",
        Alert.message.contains(req.request_number),
        Alert.is_resolved == False
    ).first()

    if potential_gap > 0 and len(responses) > 0:
        first_item = items[0] if items else None
        prod_id = first_item.product_id if first_item else 1
        product = db.query(Product).filter(Product.id == prod_id).first()
        prod_name = product.name if product else "Medical Supplies"

        msg = f"SUPPLY GAP: Request {req.request_number} has an unmet deficit of {potential_gap} units."
        exp = (
            f"Hospital requested {total_requested} units of {prod_name}. "
            f"Suppliers have declared ability to supply {total_declared} units, leaving a potential gap of {potential_gap} units. "
            f"Note: Declared supplier availability is an estimate and not an immediate commercial guarantee."
        )
        rec = (
            "Review secondary suppliers in the supplier network, or submit request to Sponsor Coordination for potential emergency funding / in-kind support."
        )

        if existing_alert:
            existing_alert.message = msg
            existing_alert.explanation = exp
            existing_alert.metrics_snapshot = {
                "request_number": req.request_number,
                "requested": total_requested,
                "declared": total_declared,
                "potential_gap": potential_gap
            }
            db.commit()
            return existing_alert
        else:
            alert = Alert(
                hospital_id=req.hospital_id,
                product_id=prod_id,
                alert_type="SUPPLY_GAP",
                severity="HIGH",
                message=msg,
                explanation=exp,
                recommended_action=rec,
                metrics_snapshot={
                    "request_number": req.request_number,
                    "requested": total_requested,
                    "declared": total_declared,
                    "potential_gap": potential_gap
                },
                is_resolved=False,
                created_at=now
            )
            db.add(alert)
            db.commit()
            return alert
    elif potential_gap == 0 and existing_alert:
        existing_alert.is_resolved = True
        existing_alert.resolved_at = now
        db.commit()

    return None

def recalculate_all_inventory_alerts(db: Session):
    """
    Scans all inventory records across all hospitals and refreshes shortage and expiry alerts.
    """
    inventories = db.query(Inventory).all()
    count = 0
    for inv in inventories:
        recalculate_alerts_for_inventory(db, inv.id)
        count += 1
    return count
