import csv
import io
from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import Inventory, Alert, SupplyRequest, Product, Hospital
from ..auth import get_current_user

router = APIRouter(prefix="/api/export", tags=["CSV Export"])

@router.get("/inventory-csv")
def export_inventory_csv(db: Session = Depends(get_db)):
    output = io.StringIO()
    writer = csv.writer(output)

    writer.writerow([
        "Hospital", "Product Code", "Product Name", "Generic Name", "Category",
        "Dosage Form", "Unit", "Usable Stock", "Total Physical Stock",
        "Min Threshold", "Target Level", "Avg Daily Burn", "Estimated Days Cover", "Last Updated"
    ])

    items = db.query(Inventory).join(Product).join(Hospital).order_by(Hospital.name, Product.name).all()
    for inv in items:
        days_cover = round(inv.current_usable_stock / inv.avg_daily_consumption, 1) if (inv.avg_daily_consumption and inv.avg_daily_consumption > 0) else "N/A"
        writer.writerow([
            inv.hospital.name,
            inv.product.code,
            inv.product.name,
            inv.product.generic_name,
            inv.product.category,
            inv.product.dosage_form or "",
            inv.product.unit_of_measure,
            inv.current_usable_stock,
            inv.total_physical_stock,
            inv.min_stock_threshold,
            inv.target_stock_level,
            inv.avg_daily_consumption or "N/A",
            days_cover,
            inv.last_updated.strftime("%Y-%m-%d %H:%M") if inv.last_updated else ""
        ])

    return Response(
        content=output.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=medistockiq_inventory_report.csv"}
    )

@router.get("/alerts-csv")
def export_alerts_csv(db: Session = Depends(get_db)):
    output = io.StringIO()
    writer = csv.writer(output)

    writer.writerow([
        "Alert ID", "Severity", "Alert Type", "Hospital", "Product",
        "Message", "Explanation", "Recommended Action", "Status", "Created At"
    ])

    alerts = db.query(Alert).join(Product).join(Hospital).order_by(Alert.severity.desc(), Alert.created_at.desc()).all()
    for a in alerts:
        writer.writerow([
            a.id,
            a.severity,
            a.alert_type,
            a.hospital.name,
            a.product.name,
            a.message,
            a.explanation,
            a.recommended_action,
            "Resolved" if a.is_resolved else "Active",
            a.created_at.strftime("%Y-%m-%d %H:%M")
        ])

    return Response(
        content=output.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=medistockiq_alerts_report.csv"}
    )

@router.get("/requests-csv")
def export_requests_csv(db: Session = Depends(get_db)):
    output = io.StringIO()
    writer = csv.writer(output)

    writer.writerow([
        "Request Number", "Hospital", "Priority", "Status", "Estimated Cost (USD)",
        "Items Requested", "Reason", "Date Submitted"
    ])

    reqs = db.query(SupplyRequest).join(Hospital).order_by(SupplyRequest.created_at.desc()).all()
    for r in reqs:
        items_summary = "; ".join([f"{i.requested_quantity}x {i.product.name}" for i in r.items])
        writer.writerow([
            r.request_number,
            r.hospital.name,
            r.priority,
            r.status,
            f"${r.estimated_cost_usd:.2f}",
            items_summary,
            r.reason,
            r.created_at.strftime("%Y-%m-%d %H:%M")
        ])

    return Response(
        content=output.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=medistockiq_requests_report.csv"}
    )
