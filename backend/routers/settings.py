from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List
import datetime
from ..database import get_db, Base, engine
from ..models import SystemSetting, User, ActivityLog
from ..schemas import SystemSettingOut, SystemSettingUpdate
from ..auth import require_roles
from ..seed_data import seed_database
from ..analytics_engine import recalculate_all_inventory_alerts

router = APIRouter(prefix="/api/settings", tags=["Settings"])

@router.get("", response_model=List[SystemSettingOut])
def list_settings(db: Session = Depends(get_db)):
    return db.query(SystemSetting).all()

@router.put("/{key}", response_model=SystemSettingOut)
def update_setting(
    key: str,
    data: SystemSettingUpdate,
    current_user: User = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db)
):
    setting = db.query(SystemSetting).filter(SystemSetting.key == key).first()
    if not setting:
        setting = SystemSetting(key=key, value=data.value, updated_at=datetime.datetime.utcnow())
        db.add(setting)
    else:
        setting.value = data.value
        setting.updated_at = datetime.datetime.utcnow()

    db.commit()
    db.refresh(setting)

    # Re-evaluate alerts whenever detection thresholds change!
    recalculate_all_inventory_alerts(db)

    log = ActivityLog(
        user_id=current_user.id,
        user_role=current_user.role,
        user_name=current_user.full_name,
        action_type="SETTING_UPDATED",
        entity_type="SystemSetting",
        entity_id=key,
        details=f"Updated system parameter '{key}' to '{data.value}'. Alerts re-evaluated.",
        timestamp=datetime.datetime.utcnow()
    )
    db.add(log)
    db.commit()

    return setting

@router.post("/reset-demo-data")
def reset_demonstration_data(
    current_user: User = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db)
):
    """
    Safely resets the local demonstration dataset back to original seed state.
    Available to administrators for clean test and presentation runs.
    """
    # Drop all tables and recreate
    Base.metadata.drop_all(bind=engine)
    seed_database(db)

    return {
        "status": "success",
        "message": "MediStockIQ demonstration dataset has been successfully reset to initial seed state."
    }
