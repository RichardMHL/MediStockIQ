from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from ..database import get_db
from ..models import User, ActivityLog
from ..schemas import UserLogin, UserOut, TokenResponse
from ..auth import verify_password, create_access_token, get_current_user
import datetime

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

DEMO_ACCOUNTS_INFO = [
    {
        "role": "admin",
        "username": "admin",
        "password": "demo123",
        "name": "Kudzai Gumbo",
        "organization": "System Administrator",
        "description": "Full access to all facilities, settings, alerts, and management",
    },
    {
        "role": "hospital_staff",
        "username": "harare.staff",
        "password": "demo123",
        "name": "Dr. Farai Muringani",
        "organization": "Harare Central Referral Teaching Hospital",
        "description": "Manage hospital inventory, issue/receive stock, submit requisitions",
    },
    {
        "role": "hospital_staff",
        "username": "bulawayo.staff",
        "password": "demo123",
        "name": "Sr. Thandeka Ncube",
        "organization": "Bulawayo Metropolitan District Hospital",
        "description": "Monitor local district stock, identify critical shortages",
    },
    {
        "role": "supplier",
        "username": "zimpharma",
        "password": "demo123",
        "name": "Blessing Moyo",
        "organization": "ZimPharma Logistics Ltd",
        "description": "Review incoming hospital requests, declare availability & lead times",
    },
    {
        "role": "supplier",
        "username": "chitungwiza",
        "password": "demo123",
        "name": "Tendai Marowa",
        "organization": "Chitungwiza Medical Supplies Co.",
        "description": "Medical consumables and PPE distribution partner",
    },
    {
        "role": "sponsor",
        "username": "sponsor.resilience",
        "password": "demo123",
        "name": "Dr. Amanda Sithole",
        "organization": "African Healthcare Resilience Initiative",
        "description": "Explore cross-hospital supply gaps and record support commitments",
    },
]

@router.get("/demo-accounts")
def get_demo_accounts():
    """Returns available demonstration accounts for easy switching"""
    return DEMO_ACCOUNTS_INFO

@router.post("/login", response_model=TokenResponse)
def login(credentials: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == credentials.username).first()
    if not user or not verify_password(credentials.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password. Use demo credentials (e.g. admin / demo123)"
        )
    if not user.is_active:
        raise HTTPException(status_code=400, detail="Account is deactivated")

    # Generate token
    token = create_access_token(data={
        "sub": user.username,
        "role": user.role,
        "org_id": user.organization_id,
        "org_type": user.organization_type
    })

    # Log action
    log = ActivityLog(
        user_id=user.id,
        user_role=user.role,
        user_name=user.full_name,
        action_type="LOGIN",
        entity_type="User",
        entity_id=str(user.id),
        details=f"User {user.username} logged in successfully.",
        timestamp=datetime.datetime.utcnow()
    )
    db.add(log)
    db.commit()

    return {
        "access_token": token,
        "token_type": "bearer",
        "user": user
    }

@router.post("/demo-login/{account_key}", response_model=TokenResponse)
def demo_login(account_key: str, db: Session = Depends(get_db)):
    """Convenient 1-click switch between demonstration personas"""
    mapping = {
        "admin": "admin",
        "harare": "harare.staff",
        "bulawayo": "bulawayo.staff",
        "gweru": "gweru.staff",
        "mutare": "mutare.staff",
        "supplier": "zimpharma",
        "zimpharma": "zimpharma",
        "chitungwiza": "chitungwiza",
        "sponsor": "sponsor.resilience",
        "resilience": "sponsor.resilience",
        "ght": "sponsor.ght",
    }
    target_username = mapping.get(account_key.lower(), account_key)
    user = db.query(User).filter(User.username == target_username).first()
    if not user:
        raise HTTPException(status_code=404, detail=f"Demo account '{account_key}' not found")

    token = create_access_token(data={
        "sub": user.username,
        "role": user.role,
        "org_id": user.organization_id,
        "org_type": user.organization_type
    })

    log = ActivityLog(
        user_id=user.id,
        user_role=user.role,
        user_name=user.full_name,
        action_type="DEMO_SWITCH",
        entity_type="User",
        entity_id=str(user.id),
        details=f"Switched persona to {user.full_name} ({user.role}).",
        timestamp=datetime.datetime.utcnow()
    )
    db.add(log)
    db.commit()

    return {
        "access_token": token,
        "token_type": "bearer",
        "user": user
    }

@router.get("/me", response_model=UserOut)
def get_current_user_profile(current_user: User = Depends(get_current_user)):
    return current_user
