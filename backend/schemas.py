from pydantic import BaseModel, Field
from typing import List, Optional, Any, Dict
from datetime import datetime

# --- Token & User ---
class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: "UserOut"

class UserLogin(BaseModel):
    username: str
    password: str

class UserCreate(BaseModel):
    username: str
    email: str
    password: str
    full_name: str
    role: str  # admin, hospital_staff, supplier, sponsor
    organization_id: Optional[int] = None
    organization_type: Optional[str] = None

class UserOut(BaseModel):
    id: int
    username: str
    email: str
    full_name: str
    role: str
    organization_id: Optional[int] = None
    organization_type: Optional[str] = None
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True

# --- Organization Out Schemas ---
class HospitalOut(BaseModel):
    id: int
    code: str
    name: str
    province: str
    district: str
    facility_type: str
    bed_capacity: int
    contact_person: str
    contact_phone: str
    contact_email: str
    is_fictional: bool
    created_at: datetime

    class Config:
        from_attributes = True

class SupplierOut(BaseModel):
    id: int
    code: str
    name: str
    categories_supplied: str
    declared_availability_notes: Optional[str] = None
    min_order_value_usd: float
    lead_time_days: int
    contact_name: str
    contact_phone: str
    contact_email: str
    is_fictional: bool
    created_at: datetime

    class Config:
        from_attributes = True

class SponsorOut(BaseModel):
    id: int
    name: str
    sponsor_type: str
    focus_areas: str
    contact_name: str
    contact_phone: str
    contact_email: str
    total_pledged_usd: float
    is_fictional: bool
    created_at: datetime

    class Config:
        from_attributes = True

# --- Product ---
class ProductBase(BaseModel):
    code: str
    name: str
    generic_name: str
    category: str
    dosage_form: Optional[str] = None
    strength_specification: Optional[str] = None
    unit_of_measure: str
    default_min_threshold: int = 50
    target_stock_level: int = 200
    unit_price_estimate_usd: float = 1.0
    requires_expiry_tracking: bool = True
    is_active: bool = True

class ProductCreate(ProductBase):
    pass

class ProductOut(ProductBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True

# --- Inventory & Batches ---
class BatchBase(BaseModel):
    batch_number: str
    quantity: int
    expiry_date: Optional[datetime] = None
    storage_location: Optional[str] = "Main Pharmacy Store"

class BatchCreate(BatchBase):
    inventory_id: Optional[int] = None

class BatchOut(BatchBase):
    id: int
    inventory_id: int
    initial_quantity: int
    status: str
    received_date: datetime

    class Config:
        from_attributes = True

class InventoryOut(BaseModel):
    id: int
    hospital_id: int
    hospital_name: Optional[str] = None
    product_id: int
    product: ProductOut
    current_usable_stock: int
    total_physical_stock: int
    min_stock_threshold: int
    target_stock_level: int
    avg_daily_consumption: Optional[float] = None
    days_of_cover: Optional[float] = None
    status_label: str  # Out of Stock, Critical Low, Low Warning, Adequate, Surplus
    batches: List[BatchOut] = []
    last_updated: datetime

    class Config:
        from_attributes = True

class StockReceiptCreate(BaseModel):
    hospital_id: int
    product_id: int
    batch_number: str
    quantity: int = Field(gt=0, description="Quantity must be strictly positive")
    expiry_date: Optional[datetime] = None
    storage_location: Optional[str] = "Main Pharmacy Store"
    supplier_id: Optional[int] = None
    reference_number: Optional[str] = None
    reason: str = "Standard Procurement Delivery"

class StockIssueCreate(BaseModel):
    hospital_id: int
    product_id: int
    batch_id: Optional[int] = None
    quantity: int = Field(gt=0, description="Quantity must be strictly positive")
    recipient_department: str = "Ward / Clinic Outpatient"
    reference_number: Optional[str] = None
    reason: str = "Ward Dispensing / Patient Care"

class StockAdjustmentCreate(BaseModel):
    hospital_id: int
    product_id: int
    batch_id: Optional[int] = None
    adjusted_usable_stock: int = Field(ge=0, description="Stock cannot be negative")
    reason: str

class InventoryThresholdUpdate(BaseModel):
    min_stock_threshold: int = Field(ge=0)
    target_stock_level: int = Field(ge=0)
    avg_daily_consumption: Optional[float] = None

# --- Stock Movements ---
class StockMovementOut(BaseModel):
    id: int
    hospital_id: int
    hospital_name: Optional[str] = None
    product_id: int
    product_name: Optional[str] = None
    batch_id: Optional[int] = None
    movement_type: str
    quantity: int
    previous_stock: int
    new_stock: int
    reason: str
    reference_number: Optional[str] = None
    performed_by_user: Optional[str] = None
    performed_at: datetime

    class Config:
        from_attributes = True

# --- Requests ---
class SupplyRequestItemCreate(BaseModel):
    product_id: int
    requested_quantity: int = Field(gt=0)
    unit_price_estimate_usd: Optional[float] = 0.0

class SupplyRequestItemOut(BaseModel):
    id: int
    request_id: int
    product_id: int
    product: ProductOut
    requested_quantity: int
    approved_quantity: int
    fulfilled_quantity: int
    unit_price_estimate_usd: float

    class Config:
        from_attributes = True

class SupplierResponseCreate(BaseModel):
    supplier_id: int
    response_status: str  # Accepted, Partially Accepted, Rejected, Under Review
    declared_available_quantity: int = Field(ge=0)
    estimated_lead_time_days: int = Field(ge=1)
    supplier_notes: Optional[str] = None

class SupplierResponseOut(BaseModel):
    id: int
    request_id: int
    supplier_id: int
    supplier_name: Optional[str] = None
    response_status: str
    declared_available_quantity: int
    estimated_lead_time_days: int
    supplier_notes: Optional[str] = None
    responded_at: datetime

    class Config:
        from_attributes = True

class SponsorCommitmentCreate(BaseModel):
    sponsor_id: int
    commitment_type: str  # Full Sponsorship, Partial Sponsorship, In-Kind Medical Supply
    committed_amount_usd: float = Field(ge=0.0)
    notes: Optional[str] = None

class SponsorCommitmentOut(BaseModel):
    id: int
    request_id: int
    sponsor_id: int
    sponsor_name: Optional[str] = None
    commitment_type: str
    committed_amount_usd: float
    notes: Optional[str] = None
    status: str
    created_at: datetime

    class Config:
        from_attributes = True

class SupplyRequestCreate(BaseModel):
    hospital_id: int
    priority: str = "Routine"  # Routine, Urgent, Critical Emergency
    reason: str
    items: List[SupplyRequestItemCreate]

class SupplyRequestStatusUpdate(BaseModel):
    status: str
    reason_or_notes: Optional[str] = None

class SupplyRequestOut(BaseModel):
    id: int
    request_number: str
    hospital_id: int
    hospital_name: Optional[str] = None
    requester_user_id: Optional[int] = None
    requester_name: Optional[str] = None
    status: str
    priority: str
    reason: str
    estimated_cost_usd: float
    items: List[SupplyRequestItemOut] = []
    supplier_responses: List[SupplierResponseOut] = []
    sponsor_commitments: List[SponsorCommitmentOut] = []
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True

# --- Alerts ---
class AlertOut(BaseModel):
    id: int
    hospital_id: int
    hospital_name: Optional[str] = None
    product_id: int
    product_name: Optional[str] = None
    alert_type: str
    severity: str
    message: str
    explanation: str
    recommended_action: str
    metrics_snapshot: Optional[Dict[str, Any]] = None
    is_resolved: bool
    created_at: datetime
    resolved_at: Optional[datetime] = None

    class Config:
        from_attributes = True

# --- Logs & Settings ---
class ActivityLogOut(BaseModel):
    id: int
    user_id: Optional[int] = None
    user_role: str
    user_name: str
    action_type: str
    entity_type: str
    entity_id: Optional[str] = None
    details: str
    timestamp: datetime

    class Config:
        from_attributes = True

class SystemSettingOut(BaseModel):
    key: str
    value: str
    description: Optional[str] = None
    updated_at: datetime

    class Config:
        from_attributes = True

class SystemSettingUpdate(BaseModel):
    value: str

# --- Analytics Summary ---
class DashboardStatsOut(BaseModel):
    total_products_tracked: int
    total_stock_units: int
    products_below_threshold: int
    stockouts_count: int
    products_expiring_soon: int
    products_expired: int
    open_requests_count: int
    potential_supply_gaps_count: int
    requests_awaiting_action: int
