import datetime
from sqlalchemy import (
    Column, Integer, String, Float, Boolean, DateTime, ForeignKey, Text, JSON
)
from sqlalchemy.orm import relationship
from .database import Base

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    email = Column(String(100), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    full_name = Column(String(100), nullable=False)
    role = Column(String(30), nullable=False)  # admin, hospital_staff, supplier, sponsor
    organization_id = Column(Integer, nullable=True)  # References Hospital.id, Supplier.id, or Sponsor.id
    organization_type = Column(String(30), nullable=True)  # hospital, supplier, sponsor, system
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    # Relationships
    activity_logs = relationship("ActivityLog", back_populates="user")


class Hospital(Base):
    __tablename__ = "hospitals"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(20), unique=True, index=True, nullable=False)
    name = Column(String(150), nullable=False)
    province = Column(String(50), nullable=False)
    district = Column(String(50), nullable=False)
    facility_type = Column(String(50), nullable=False)  # Central Referral, Provincial General, District Hospital, Clinic
    bed_capacity = Column(Integer, default=100)
    contact_person = Column(String(100), nullable=False)
    contact_phone = Column(String(50), nullable=False)
    contact_email = Column(String(100), nullable=False)
    is_fictional = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    # Relationships
    inventory_items = relationship("Inventory", back_populates="hospital", cascade="all, delete-orphan")
    supply_requests = relationship("SupplyRequest", back_populates="hospital", cascade="all, delete-orphan")
    alerts = relationship("Alert", back_populates="hospital", cascade="all, delete-orphan")
    stock_movements = relationship("StockMovement", back_populates="hospital", cascade="all, delete-orphan")


class Supplier(Base):
    __tablename__ = "suppliers"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(20), unique=True, index=True, nullable=False)
    name = Column(String(150), nullable=False)
    categories_supplied = Column(Text, nullable=False)  # Comma-separated or JSON list
    declared_availability_notes = Column(Text, nullable=True)
    min_order_value_usd = Column(Float, default=0.0)
    lead_time_days = Column(Integer, default=3)
    contact_name = Column(String(100), nullable=False)
    contact_phone = Column(String(50), nullable=False)
    contact_email = Column(String(100), nullable=False)
    is_fictional = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    # Relationships
    responses = relationship("SupplierResponse", back_populates="supplier")


class Sponsor(Base):
    __tablename__ = "sponsors"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), nullable=False)
    sponsor_type = Column(String(50), nullable=False)  # International NGO, Philanthropic Foundation, Bilateral Donor, Corporate CSR
    focus_areas = Column(Text, nullable=False)
    contact_name = Column(String(100), nullable=False)
    contact_phone = Column(String(50), nullable=False)
    contact_email = Column(String(100), nullable=False)
    total_pledged_usd = Column(Float, default=0.0)
    is_fictional = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    # Relationships
    commitments = relationship("SponsorCommitment", back_populates="sponsor")


class Product(Base):
    __tablename__ = "products"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(30), unique=True, index=True, nullable=False)
    name = Column(String(150), nullable=False)
    generic_name = Column(String(150), nullable=False)
    category = Column(String(50), nullable=False)  # Essential Medicines, Surgical & Consumables, IV Fluids, Diagnostic Supplies, Medical Gases, Wound Care
    dosage_form = Column(String(50), nullable=True)  # Tablet, Capsule, Injection, Liquid, Kit, Cylinder
    strength_specification = Column(String(100), nullable=True)  # e.g., 500mg, 10ml, 50 pieces/box
    unit_of_measure = Column(String(30), nullable=False)  # Box, Bottle, Vial, Pack, Cylinder, Unit
    default_min_threshold = Column(Integer, default=50)
    target_stock_level = Column(Integer, default=200)
    unit_price_estimate_usd = Column(Float, default=1.0)
    requires_expiry_tracking = Column(Boolean, default=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    # Relationships
    inventory_records = relationship("Inventory", back_populates="product")
    request_items = relationship("SupplyRequestItem", back_populates="product")


class Inventory(Base):
    __tablename__ = "inventory"

    id = Column(Integer, primary_key=True, index=True)
    hospital_id = Column(Integer, ForeignKey("hospitals.id"), nullable=False)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    current_usable_stock = Column(Integer, default=0, nullable=False)
    total_physical_stock = Column(Integer, default=0, nullable=False)
    min_stock_threshold = Column(Integer, default=50, nullable=False)
    target_stock_level = Column(Integer, default=200, nullable=False)
    avg_daily_consumption = Column(Float, nullable=True)  # Float or None if insufficient
    last_updated = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)

    # Relationships
    hospital = relationship("Hospital", back_populates="inventory_items")
    product = relationship("Product", back_populates="inventory_records")
    batches = relationship("InventoryBatch", back_populates="inventory", cascade="all, delete-orphan")


class InventoryBatch(Base):
    __tablename__ = "inventory_batches"

    id = Column(Integer, primary_key=True, index=True)
    inventory_id = Column(Integer, ForeignKey("inventory.id"), nullable=False)
    batch_number = Column(String(50), nullable=False)
    quantity = Column(Integer, default=0, nullable=False)  # Current quantity in this batch
    initial_quantity = Column(Integer, default=0, nullable=False)
    expiry_date = Column(DateTime, nullable=True)  # None if non-expirable
    status = Column(String(30), default="usable")  # usable, expiring_soon, expired, quarantined, depleted
    storage_location = Column(String(100), default="Main Pharmacy Store")
    received_date = Column(DateTime, default=datetime.datetime.utcnow)

    # Relationships
    inventory = relationship("Inventory", back_populates="batches")


class StockMovement(Base):
    __tablename__ = "stock_movements"

    id = Column(Integer, primary_key=True, index=True)
    hospital_id = Column(Integer, ForeignKey("hospitals.id"), nullable=False)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    batch_id = Column(Integer, ForeignKey("inventory_batches.id"), nullable=True)
    movement_type = Column(String(30), nullable=False)  # RECEIPT, ISSUE, ADJUSTMENT, EXPIRED_WRITE_OFF, TRANSFER_IN, TRANSFER_OUT
    quantity = Column(Integer, nullable=False)
    previous_stock = Column(Integer, nullable=False)
    new_stock = Column(Integer, nullable=False)
    reason = Column(String(255), nullable=False)
    reference_number = Column(String(100), nullable=True)
    performed_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    performed_at = Column(DateTime, default=datetime.datetime.utcnow)

    # Relationships
    hospital = relationship("Hospital", back_populates="stock_movements")
    product = relationship("Product")
    batch = relationship("InventoryBatch")
    user = relationship("User")


class SupplyRequest(Base):
    __tablename__ = "supply_requests"

    id = Column(Integer, primary_key=True, index=True)
    request_number = Column(String(50), unique=True, index=True, nullable=False)
    hospital_id = Column(Integer, ForeignKey("hospitals.id"), nullable=False)
    requester_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    status = Column(String(40), default="Submitted", nullable=False)  
    # Draft, Submitted, Under Review, Awaiting Supplier Response, Partially Fulfilled, Fulfilled, Rejected, Cancelled
    priority = Column(String(30), default="Routine", nullable=False)  # Routine, Urgent, Critical Emergency
    reason = Column(Text, nullable=False)
    estimated_cost_usd = Column(Float, default=0.0)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)

    # Relationships
    hospital = relationship("Hospital", back_populates="supply_requests")
    requester = relationship("User")
    items = relationship("SupplyRequestItem", back_populates="request", cascade="all, delete-orphan")
    supplier_responses = relationship("SupplierResponse", back_populates="request", cascade="all, delete-orphan")
    sponsor_commitments = relationship("SponsorCommitment", back_populates="request", cascade="all, delete-orphan")


class SupplyRequestItem(Base):
    __tablename__ = "supply_request_items"

    id = Column(Integer, primary_key=True, index=True)
    request_id = Column(Integer, ForeignKey("supply_requests.id"), nullable=False)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    requested_quantity = Column(Integer, nullable=False)
    approved_quantity = Column(Integer, default=0)
    fulfilled_quantity = Column(Integer, default=0)
    unit_price_estimate_usd = Column(Float, default=0.0)

    # Relationships
    request = relationship("SupplyRequest", back_populates="items")
    product = relationship("Product", back_populates="request_items")


class SupplierResponse(Base):
    __tablename__ = "supplier_responses"

    id = Column(Integer, primary_key=True, index=True)
    request_id = Column(Integer, ForeignKey("supply_requests.id"), nullable=False)
    supplier_id = Column(Integer, ForeignKey("suppliers.id"), nullable=False)
    response_status = Column(String(40), nullable=False)  # Under Review, Accepted, Partially Accepted, Rejected, Fulfilled
    declared_available_quantity = Column(Integer, default=0)
    estimated_lead_time_days = Column(Integer, default=3)
    supplier_notes = Column(Text, nullable=True)
    responded_at = Column(DateTime, default=datetime.datetime.utcnow)

    # Relationships
    request = relationship("SupplyRequest", back_populates="supplier_responses")
    supplier = relationship("Supplier", back_populates="responses")


class SponsorCommitment(Base):
    __tablename__ = "sponsor_commitments"

    id = Column(Integer, primary_key=True, index=True)
    request_id = Column(Integer, ForeignKey("supply_requests.id"), nullable=False)
    sponsor_id = Column(Integer, ForeignKey("sponsors.id"), nullable=False)
    commitment_type = Column(String(50), nullable=False)  # Full Sponsorship, Partial Sponsorship, In-Kind Medical Supply
    committed_amount_usd = Column(Float, default=0.0)
    notes = Column(Text, nullable=True)
    status = Column(String(40), default="Pledged")  # Pledged, Approved, Stock In Transit, Disbursed, Cancelled
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    # Relationships
    request = relationship("SupplyRequest", back_populates="sponsor_commitments")
    sponsor = relationship("Sponsor", back_populates="commitments")


class Alert(Base):
    __tablename__ = "alerts"

    id = Column(Integer, primary_key=True, index=True)
    hospital_id = Column(Integer, ForeignKey("hospitals.id"), nullable=False)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    alert_type = Column(String(50), nullable=False)  
    # CRITICAL_STOCKOUT, CRITICAL_BELOW_THRESHOLD, LOW_STOCK_WARNING, EXPIRED_STOCK, EXPIRING_30_DAYS, EXPIRING_60_DAYS, EXPIRING_90_DAYS, SUPPLY_GAP
    severity = Column(String(20), nullable=False)  # CRITICAL, HIGH, MEDIUM, LOW
    message = Column(String(255), nullable=False)
    explanation = Column(Text, nullable=False)
    recommended_action = Column(Text, nullable=False)
    metrics_snapshot = Column(JSON, nullable=True)
    is_resolved = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    resolved_at = Column(DateTime, nullable=True)

    # Relationships
    hospital = relationship("Hospital", back_populates="alerts")
    product = relationship("Product")


class HospitalTransfer(Base):
    __tablename__ = "hospital_transfers"

    id = Column(Integer, primary_key=True, index=True)
    transfer_number = Column(String(50), unique=True, index=True, nullable=False)
    source_hospital_id = Column(Integer, ForeignKey("hospitals.id"), nullable=False)
    destination_hospital_id = Column(Integer, ForeignKey("hospitals.id"), nullable=False)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    quantity = Column(Integer, nullable=False)
    estimated_value_usd = Column(Float, default=0.0, nullable=False)
    priority = Column(String(30), default="Urgent", nullable=False)
    status = Column(String(30), default="Requested", nullable=False)
    notes = Column(Text, nullable=True)
    dispatch_latitude = Column(Float, nullable=True)
    dispatch_longitude = Column(Float, nullable=True)
    location_updated_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)

    source_hospital = relationship("Hospital", foreign_keys=[source_hospital_id])
    destination_hospital = relationship("Hospital", foreign_keys=[destination_hospital_id])
    product = relationship("Product")


class HospitalCashDonation(Base):
    __tablename__ = "hospital_cash_donations"

    id = Column(Integer, primary_key=True, index=True)
    reference_number = Column(String(50), unique=True, index=True, nullable=False)
    hospital_id = Column(Integer, ForeignKey("hospitals.id"), nullable=False)
    donor_name = Column(String(150), nullable=False)
    amount_usd = Column(Float, nullable=False)
    notes = Column(Text, nullable=True)
    status = Column(String(30), default="Pledged", nullable=False)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    hospital = relationship("Hospital")


class ActivityLog(Base):
    __tablename__ = "activity_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    user_role = Column(String(50), nullable=False)
    user_name = Column(String(100), nullable=False)
    action_type = Column(String(50), nullable=False)  # LOGIN, STOCK_RECEIPT, STOCK_ISSUE, ADJUSTMENT, REQUEST_CREATED, REQUEST_UPDATED, SUPPLIER_RESPONSE, SPONSOR_COMMITMENT, SYSTEM_RECALCULATION
    entity_type = Column(String(50), nullable=False)  # Inventory, SupplyRequest, Batch, Alert, System
    entity_id = Column(String(50), nullable=True)
    details = Column(Text, nullable=False)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)

    # Relationships
    user = relationship("User", back_populates="activity_logs")


class SystemSetting(Base):
    __tablename__ = "system_settings"

    id = Column(Integer, primary_key=True, index=True)
    key = Column(String(50), unique=True, index=True, nullable=False)
    value = Column(String(255), nullable=False)
    description = Column(String(255), nullable=True)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)
