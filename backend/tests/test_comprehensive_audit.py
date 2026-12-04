import pytest
import datetime
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from backend.main import app
from backend.database import Base, get_db
from backend.models import (
    User, Hospital, Product, Inventory, InventoryBatch, SupplyRequest,
    SupplyRequestItem, Supplier, Sponsor, Alert, StockMovement
)
from backend.auth import hash_password, create_access_token

# Setup StaticPool in-memory SQLite for comprehensive test isolation
SQLALCHEMY_TEST_DATABASE_URL = "sqlite:///:memory:"
engine_test = create_engine(
    SQLALCHEMY_TEST_DATABASE_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine_test)

def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()

client = TestClient(app)

@pytest.fixture(autouse=True)
def setup_audit_db():
    app.dependency_overrides[get_db] = override_get_db
    Base.metadata.create_all(bind=engine_test)
    db = TestingSessionLocal()
    now = datetime.datetime.utcnow()

    # Hospitals
    h1 = Hospital(id=1, code="H-HAR", name="Harare Hospital", province="Harare", district="Central", facility_type="Central", bed_capacity=500, contact_person="Dr. H", contact_phone="111", contact_email="h1@test.com", is_fictional=True)
    h2 = Hospital(id=2, code="H-BYO", name="Bulawayo Hospital", province="Bulawayo", district="Urban", facility_type="District", bed_capacity=300, contact_person="Dr. B", contact_phone="222", contact_email="h2@test.com", is_fictional=True)
    db.add_all([h1, h2])

    # Products
    p1 = Product(id=1, code="MED-PCM", name="Paracetamol 500mg", generic_name="Paracetamol", category="Essential Medicines", unit_of_measure="Tin", default_min_threshold=20, target_stock_level=100, unit_price_estimate_usd=4.0)
    p2 = Product(id=2, code="SUR-GLV", name="Surgical Gloves", generic_name="Gloves", category="Surgical & Consumables", unit_of_measure="Box", default_min_threshold=30, target_stock_level=120, unit_price_estimate_usd=6.0)
    db.add_all([p1, p2])

    # Suppliers & Sponsors
    s1 = Supplier(id=1, code="SPL-ZIM", name="ZimPharma", categories_supplied="Essential Medicines", min_order_value_usd=100.0, lead_time_days=3, contact_name="S1", contact_phone="333", contact_email="s1@test.com", is_fictional=True)
    sp1 = Sponsor(id=1, name="Resilience Fund", sponsor_type="NGO", focus_areas="Essential Medicines", contact_name="SP1", contact_phone="444", contact_email="sp1@test.com", total_pledged_usd=10000.0, is_fictional=True)
    db.add_all([s1, sp1])

    # Users for all roles
    u_admin = User(id=1, username="admin", email="admin@test.com", password_hash=hash_password("demo123"), full_name="Admin", role="admin", is_active=True)
    u_harare = User(id=2, username="harare.staff", email="harare@test.com", password_hash=hash_password("demo123"), full_name="Harare Staff", role="hospital_staff", organization_id=1, organization_type="hospital", is_active=True)
    u_bulawayo = User(id=3, username="bulawayo.staff", email="byo@test.com", password_hash=hash_password("demo123"), full_name="Bulawayo Staff", role="hospital_staff", organization_id=2, organization_type="hospital", is_active=True)
    u_supplier = User(id=4, username="zimpharma", email="supp@test.com", password_hash=hash_password("demo123"), full_name="ZimPharma User", role="supplier", organization_id=1, organization_type="supplier", is_active=True)
    u_sponsor = User(id=5, username="sponsor_user", email="spon@test.com", password_hash=hash_password("demo123"), full_name="Sponsor User", role="sponsor", organization_id=1, organization_type="sponsor", is_active=True)
    db.add_all([u_admin, u_harare, u_bulawayo, u_supplier, u_sponsor])

    # Initial inventory: Harare has 10 units Paracetamol (Min threshold is 20 -> Critical shortage!)
    inv1 = Inventory(id=1, hospital_id=1, product_id=1, current_usable_stock=10, total_physical_stock=10, min_stock_threshold=20, target_stock_level=100, avg_daily_consumption=2.0)
    db.add(inv1)
    b1 = InventoryBatch(id=1, inventory_id=1, batch_number="BAT-INIT-01", quantity=10, initial_quantity=10, expiry_date=now + datetime.timedelta(days=200), storage_location="Shelf 1")
    db.add(b1)

    db.commit()
    db.close()

    yield

    Base.metadata.drop_all(bind=engine_test)
    app.dependency_overrides.pop(get_db, None)

# Helper auth token generator
def get_auth_header(user_id: int, username: str, role: str, org_id: int = None, org_type: str = None):
    token = create_access_token({"sub": username, "role": role, "org_id": org_id, "org_type": org_type})
    return {"Authorization": f"Bearer {token}"}

# 1. Test Backend RBAC & Facility Scoping Enforcement
def test_rbac_facility_scoping_enforcement():
    headers_harare = get_auth_header(2, "harare.staff", "hospital_staff", 1, "hospital")

    # Harare staff attempting to record receipt at Bulawayo (Hospital 2) MUST be rejected with 403
    res_forbidden_receipt = client.post("/api/inventory/receipt", json={
        "hospital_id": 2,
        "product_id": 1,
        "batch_number": "BAT-UNAUTH",
        "quantity": 20,
    }, headers=headers_harare)
    assert res_forbidden_receipt.status_code == 403

    # Harare staff attempting to adjust inventory at Bulawayo MUST be rejected with 403
    res_forbidden_adj = client.post("/api/inventory/adjustment", json={
        "hospital_id": 2,
        "product_id": 1,
        "adjusted_usable_stock": 50,
        "reason": "Unauthorized test"
    }, headers=headers_harare)
    assert res_forbidden_adj.status_code == 403

    # Harare staff attempting to issue stock from Bulawayo MUST be rejected with 403
    res_forbidden_issue = client.post("/api/inventory/issue", json={
        "hospital_id": 2,
        "product_id": 1,
        "quantity": 5,
    }, headers=headers_harare)
    assert res_forbidden_issue.status_code == 403

# 2. Test Quantity Validation (Rejecting negative and zero inputs)
def test_quantity_validation():
    headers_harare = get_auth_header(2, "harare.staff", "hospital_staff", 1, "hospital")

    # Reject receipt with quantity <= 0
    res_zero_receipt = client.post("/api/inventory/receipt", json={
        "hospital_id": 1,
        "product_id": 1,
        "batch_number": "B-ZERO",
        "quantity": 0,
    }, headers=headers_harare)
    assert res_zero_receipt.status_code == 422  # Pydantic validation error

    # Reject issue with quantity <= 0
    res_zero_issue = client.post("/api/inventory/issue", json={
        "hospital_id": 1,
        "product_id": 1,
        "quantity": -5,
    }, headers=headers_harare)
    assert res_zero_issue.status_code == 422

    # Reject over-issuing beyond usable stock (10 available, asking for 25)
    res_over_issue = client.post("/api/inventory/issue", json={
        "hospital_id": 1,
        "product_id": 1,
        "quantity": 25,
    }, headers=headers_harare)
    assert res_over_issue.status_code == 400
    assert "Insufficient usable stock" in res_over_issue.json()["detail"]

# 3. Test Dynamic Alert Recalculation on Inventory Changes
def test_dynamic_alert_recalculation():
    headers_harare = get_auth_header(2, "harare.staff", "hospital_staff", 1, "hospital")

    # Recalculate alerts initially -> Paracetamol has 10 units vs 20 min threshold
    client.post("/api/alerts/recalculate", headers=headers_harare)
    alerts_res = client.get("/api/alerts?hospital_id=1&is_resolved=false")
    alerts = alerts_res.json()
    assert any(a["alert_type"] == "CRITICAL_BELOW_THRESHOLD" for a in alerts)

    # Receive 80 units -> Stock becomes 90 (90 - 28 burn = 62 > 20 -> Adequate!)
    res_rec = client.post("/api/inventory/receipt", json={
        "hospital_id": 1,
        "product_id": 1,
        "batch_number": "BAT-REC-80",
        "quantity": 80,
    }, headers=headers_harare)
    assert res_rec.status_code == 200

    # Verify critical shortage alert is now resolved!
    alerts_after_rec = client.get("/api/alerts?hospital_id=1&is_resolved=false").json()
    assert not any(a["alert_type"] == "CRITICAL_BELOW_THRESHOLD" for a in alerts_after_rec)

    # Issue 75 units -> Stock drops to 15 (15 < 20 min threshold -> Alert re-triggers!)
    res_issue = client.post("/api/inventory/issue", json={
        "hospital_id": 1,
        "product_id": 1,
        "quantity": 75,
        "recipient_department": "Outpatient"
    }, headers=headers_harare)
    assert res_issue.status_code == 200

    alerts_after_issue = client.get("/api/alerts?hospital_id=1&is_resolved=false").json()
    assert any(a["alert_type"] == "CRITICAL_BELOW_THRESHOLD" for a in alerts_after_issue)

# 4. Test Expired Stock Strictly Excluded from Usable Inventory
def test_expired_stock_exclusion():
    headers_harare = get_auth_header(2, "harare.staff", "hospital_staff", 1, "hospital")
    now = datetime.datetime.utcnow()

    # Receive batch with past expiry date
    past_date = (now - datetime.timedelta(days=15)).strftime("%Y-%m-%d")
    res_expired_rec = client.post("/api/inventory/receipt", json={
        "hospital_id": 1,
        "product_id": 1,
        "batch_number": "BAT-EXPIRED-DELIV",
        "quantity": 30,
        "expiry_date": past_date,
    }, headers=headers_harare)
    assert res_expired_rec.status_code == 200

    # Usable stock must NOT include the expired 30 units!
    inv = client.get("/api/inventory?hospital_id=1").json()
    pcm = next(i for i in inv if i["product_id"] == 1)
    assert pcm["current_usable_stock"] == 10  # Stayed 10!
    assert pcm["total_physical_stock"] == 40  # 10 usable + 30 physical expired

    # Expiry alert triggered
    alerts = client.get("/api/alerts?hospital_id=1&is_resolved=false").json()
    assert any(a["alert_type"] == "EXPIRED_STOCK" for a in alerts)

# 5. Test Supplier Response and Supply Gap Alert
def test_supplier_response_and_gap_alert():
    headers_harare = get_auth_header(2, "harare.staff", "hospital_staff", 1, "hospital")
    headers_supplier = get_auth_header(4, "zimpharma", "supplier", 1, "supplier")

    # Hospital requests 100 boxes of Gloves
    req_res = client.post("/api/requests", json={
        "hospital_id": 1,
        "priority": "Urgent",
        "reason": "Ward supply shortage",
        "items": [{"product_id": 2, "requested_quantity": 100}]
    }, headers=headers_harare)
    assert req_res.status_code == 200
    req_id = req_res.json()["id"]

    # Existing requests can already be waiting in the supplier-response queue.
    db = TestingSessionLocal()
    request = db.query(SupplyRequest).filter(SupplyRequest.id == req_id).first()
    request.status = "Awaiting Supplier Response"
    db.commit()
    db.close()

    # Supplier declares availability for only 60 boxes (Gap of 40)
    supp_res = client.post(f"/api/requests/{req_id}/supplier-response", json={
        "supplier_id": 1,
        "response_status": "Partially Accepted",
        "declared_available_quantity": 60,
        "estimated_lead_time_days": 3,
        "supplier_notes": "Only 60 boxes in local warehouse"
    }, headers=headers_supplier)
    assert supp_res.status_code == 200

    updated_request = client.get(f"/api/requests/{req_id}").json()
    assert updated_request["status"] == "Under Review"
    assert len(updated_request["supplier_responses"]) == 1
    assert updated_request["supplier_responses"][0]["declared_available_quantity"] == 60

    # Verify SUPPLY_GAP alert generated for this deficit!
    alerts = client.get("/api/alerts?hospital_id=1&alert_type=SUPPLY_GAP").json()
    assert len(alerts) > 0
    assert "40 units" in alerts[0]["message"] or "40" in str(alerts[0]["metrics_snapshot"])

# 6. Test CSV Export Endpoints
def test_csv_exports():
    for url in ["/api/export/inventory-csv", "/api/export/alerts-csv", "/api/export/requests-csv"]:
        res = client.get(url)
        assert res.status_code == 200
        assert "text/csv" in res.headers["content-type"]
        assert len(res.text) > 20
