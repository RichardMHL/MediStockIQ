from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from typing import List, Optional
from ..database import get_db
from ..models import ActivityLog
from ..schemas import ActivityLogOut

router = APIRouter(prefix="/api/logs", tags=["Activity Logs"])

@router.get("", response_model=List[ActivityLogOut])
def list_activity_logs(
    limit: int = Query(100, le=500),
    action_type: Optional[str] = None,
    user_role: Optional[str] = None,
    db: Session = Depends(get_db)
):
    query = db.query(ActivityLog)
    if action_type and action_type != "All":
        query = query.filter(ActivityLog.action_type == action_type)
    if user_role and user_role != "All":
        query = query.filter(ActivityLog.user_role == user_role)

    return query.order_by(ActivityLog.timestamp.desc()).limit(limit).all()
