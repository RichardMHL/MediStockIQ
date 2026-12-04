from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List, Optional
import datetime
from ..database import get_db
from ..models import Alert, Hospital, Product, User, ActivityLog
from ..schemas import AlertOut
from ..auth import get_current_user, require_roles
from ..analytics_engine import recalculate_all_inventory_alerts

router = APIRouter(prefix="/api/alerts", tags=["Shortage & Expiry Alerts"])

@router.get("", response_model=List[AlertOut])
def list_alerts(
    hospital_id: Optional[int] = None,
    severity: Optional[str] = None,
    alert_type: Optional[str] = None,
    is_resolved: Optional[bool] = False,
    db: Session = Depends(get_db)
):
    query = db.query(Alert).join(Hospital).join(Product)

    if hospital_id:
        query = query.filter(Alert.hospital_id == hospital_id)
    if severity and severity != "All":
        query = query.filter(Alert.severity == severity)
    if alert_type and alert_type != "All":
        query = query.filter(Alert.alert_type == alert_type)
    if is_resolved is not None:
        query = query.filter(Alert.is_resolved == is_resolved)

    alerts = query.order_by(
        Alert.is_resolved.asc(),
        Alert.severity.desc(),
        Alert.created_at.desc()
    ).all()

    out = []
    for a in alerts:
        out.append(AlertOut(
            id=a.id,
            hospital_id=a.hospital_id,
            hospital_name=a.hospital.name if a.hospital else None,
            product_id=a.product_id,
            product_name=a.product.name if a.product else None,
            alert_type=a.alert_type,
            severity=a.severity,
            message=a.message,
            explanation=a.explanation,
            recommended_action=a.recommended_action,
            metrics_snapshot=a.metrics_snapshot,
            is_resolved=a.is_resolved,
            created_at=a.created_at,
            resolved_at=a.resolved_at
        ))
    return out

@router.post("/recalculate")
def force_recalculate_alerts(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Force triggers system-wide rule engine recalculation across all inventory records.
    """
    count = recalculate_all_inventory_alerts(db)

    log = ActivityLog(
        user_id=current_user.id,
        user_role=current_user.role,
        user_name=current_user.full_name,
        action_type="SYSTEM_RECALCULATION",
        entity_type="Alert",
        entity_id="ALL",
        details=f"Recalculated shortage and expiry alerts across {count} inventory records.",
        timestamp=datetime.datetime.utcnow()
    )
    db.add(log)
    db.commit()

    active_count = db.query(Alert).filter(Alert.is_resolved == False).count()
    return {
        "status": "success",
        "message": f"Successfully evaluated inventory rules across {count} records.",
        "active_alerts_count": active_count
    }

@router.put("/{alert_id}/resolve")
def resolve_alert(
    alert_id: int,
    current_user: User = Depends(require_roles(["admin", "hospital_staff"])),
    db: Session = Depends(get_db)
):
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")

    if current_user.role == "hospital_staff" and current_user.organization_id != alert.hospital_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hospital staff can only resolve alerts for their own facility"
        )

    alert.is_resolved = True
    alert.resolved_at = datetime.datetime.utcnow()
    db.commit()

    log = ActivityLog(
        user_id=current_user.id,
        user_role=current_user.role,
        user_name=current_user.full_name,
        action_type="ALERT_RESOLVED",
        entity_type="Alert",
        entity_id=str(alert.id),
        details=f"Alert '{alert.message}' marked resolved by {current_user.full_name}.",
        timestamp=datetime.datetime.utcnow()
    )
    db.add(log)
    db.commit()

    return {"status": "success", "message": "Alert marked as resolved"}
