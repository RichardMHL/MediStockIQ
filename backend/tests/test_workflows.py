import pytest
import datetime
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from backend.main import app
from backend.database import Base, get_db
from backend.models import User, Hospital, Product, Inventory, InventoryBatch, SupplyRequest, SupplyRequestItem, SupplierResponse, SponsorCommitment
from backend.auth import hash_password, create_access_token
from backend.analytics_engine import calculate_inventory_levels, recalculate_alerts_for_inventory, recalculate_supply_gap_alerts

# Setup in-memory SQLite database for testing with StaticPool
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
def setup_test_db():
    app.dependency_overrides[get_db] = override_get_db
    Base.metadata.create_all(bind=engine_test)
    db = TestingSessionLocal()
    now = datetime.datetime.utcnow()

    # Seed minimal test data
    h1 = Hospital(id=1, code="HOSP-TEST", name="Test Hospital", province="Harare", district="Central", facility_type="District", bed_capacity=100, contact_person="Dr. Tester", contact_phone="123", contact_email="test@hosp.com", is_fictional=True)
    db.add(h1)

    p1 = Product(id=1, code="MED-TEST-1", name="Test Amoxicillin", generic_name="Amoxicillin", category="Essential Medicines", unit_of_measure="Box", default_min_threshold=20, target_stock_level=100, unit_price_estimate_usd=5.0)
    p2 = Product(id=2, code="MED-TEST-2", name="Test Paracetamol", generic_name="Paracetamol", category="Essential Medicines", unit_of_measure="Tin", default_min_threshold=10, target_stock_level=50, unit_price_estimate_usd=2.0)
    db.add_all([p1, p2])

    u_admin = User(id=1, username="admin", email="admin@test.com", password_hash=hash_password("demo123"), full_name="Admin User", role="admin", organization_id=None, organization_type="system", is_active=True)
    u_staff = User(id=2, username="staff", email="staff@test.com", password_hash=hash_password("demo123"), full_name="Staff User", role="hospital_staff", organization_id=1, organization_type="hospital", is_active=True)
    db.add_all([u_admin, u_staff])

    # Add initial inventory: Product 1 with 15 units (Below min threshold of 20!)
    inv1 = Inventory(id=1, hospital_id=1, product_id=1, current_usable_stock=15, total_physical_stock=15, min_stock_threshold=20, target_stock_level=100, avg_daily_consumption=2.0)
    db.add(inv1)
    b1 = InventoryBatch(id=1, inventory_id=1, batch_number="B-101", quantity=15, initial_quantity=15, expiry_date=now + datetime.timedelta(days=180), storage_location="Shelf 1")
    db.add(b1)

    db.commit()
    db.close()

    yield

    Base.metadata.drop_all(bind=engine_test)
    app.dependency_overrides.pop(get_db, None)

def test_login_and_demo_login():
    res = client.post("/api/auth/demo-login/admin")
    assert res.status_code == 200
    data = res.json()
    assert "access_token" in data
    assert data["user"]["role"] == "admin"

def test_inventory_stock_receipt_increases_stock_and_resolves_shortage():
    token = create_access_token({"sub": "staff", "role": "hospital_staff", "org_id": 1, "org_type": "hospital"})
    headers = {"Authorization": f"Bearer {token}"}

    # Verify initial stock is 15
    res = client.get("/api/inventory?hospital_id=1")
    assert res.status_code == 200
    items = res.json()
    inv_item = next(i for i in items if i["product_id"] == 1)
    assert inv_item["current_usable_stock"] == 15
    assert inv_item["status_label"] == "Critical Low"

    # Record stock receipt of 30 units -> total 45
    # With min_threshold 20 and daily burn 2.0:
    # 45 - (14 * 2.0) = 17 <= 20 -> Correctly classified as 'Low Warning' by Rule 2!
    receipt_data = {
        "hospital_id": 1,
        "product_id": 1,
        "batch_number": "B-NEW-202",
        "quantity": 30,
        "storage_location": "Main Store Shelf 2",
        "reason": "Test supplier arrival"
    }
    res_receipt = client.post("/api/inventory/receipt", json=receipt_data, headers=headers)
    assert res_receipt.status_code == 200
    result = res_receipt.json()
    assert result["new_usable_stock"] == 45

    res_after = client.get("/api/inventory?hospital_id=1")
    inv_after = next(i for i in res_after.json() if i["product_id"] == 1)
    assert inv_after["current_usable_stock"] == 45
    assert inv_after["status_label"] == "Low Warning"

    # Now receive another 30 units -> total 75 units (75 - 28 = 47 > 20 -> Adequate!)
    res_receipt2 = client.post("/api/inventory/receipt", json={
        "hospital_id": 1,
        "product_id": 1,
        "batch_number": "B-NEW-203",
        "quantity": 30,
        "storage_location": "Main Store Shelf 2",
        "reason": "Second supplier arrival"
    }, headers=headers)
    assert res_receipt2.status_code == 200

    res_after2 = client.get("/api/inventory?hospital_id=1")
    inv_after2 = next(i for i in res_after2.json() if i["product_id"] == 1)
    assert inv_after2["current_usable_stock"] == 75
    assert inv_after2["status_label"] == "Adequate"

def test_inventory_stock_issue_and_prevent_negative_balance():
    token = create_access_token({"sub": "staff", "role": "hospital_staff", "org_id": 1, "org_type": "hospital"})
    headers = {"Authorization": f"Bearer {token}"}

    # Try to issue 50 units when only 15 exist -> MUST BE REJECTED
    res_over_issue = client.post("/api/inventory/issue", json={
        "hospital_id": 1,
        "product_id": 1,
        "quantity": 50,
        "recipient_department": "Emergency",
        "reason": "Excess test dispensing"
    }, headers=headers)
    assert res_over_issue.status_code == 400
    assert "Insufficient usable stock" in res_over_issue.json()["detail"]

    # Valid issue of 5 units -> Stock drops from 15 to 10
    res_valid_issue = client.post("/api/inventory/issue", json={
        "hospital_id": 1,
        "product_id": 1,
        "quantity": 5,
        "recipient_department": "Ward 3",
        "reason": "Prescription dispensing"
    }, headers=headers)
    assert res_valid_issue.status_code == 200
    assert res_valid_issue.json()["new_usable_stock"] == 10

def test_expired_batches_excluded_from_usable_stock():
    db = TestingSessionLocal()
    now = datetime.datetime.utcnow()
    # Add expired batch to Inventory 1
    exp_batch = InventoryBatch(
        inventory_id=1,
        batch_number="B-EXPIRED-99",
        quantity=25,
        initial_quantity=25,
        expiry_date=now - datetime.timedelta(days=10),
        storage_location="Quarantine Bay"
    )
    db.add(exp_batch)
    db.commit()

    inv = db.query(Inventory).filter(Inventory.id == 1).first()
    levels = calculate_inventory_levels(db, inv)
    db.commit()

    # Total physical stock should be 15 (usable) + 25 (expired) = 40
    # Usable stock must strictly be 15
    assert levels["total_physical"] == 40
    assert levels["total_usable"] == 15
    assert levels["expired"] == 25
    assert inv.current_usable_stock == 15
    db.close()

def test_supply_request_creation_and_sponsor_commitment_separation():
    token_staff = create_access_token({"sub": "staff", "role": "hospital_staff", "org_id": 1, "org_type": "hospital"})
    headers_staff = {"Authorization": f"Bearer {token_staff}"}

    # Submit request
    req_payload = {
        "hospital_id": 1,
        "priority": "Urgent",
        "reason": "Test Requisition for Amoxicillin",
        "items": [{"product_id": 1, "requested_quantity": 40}]
    }
    res_req = client.post("/api/requests", json=req_payload, headers=headers_staff)
    assert res_req.status_code == 200
    req_data = res_req.json()
    assert req_data["status"] == "Submitted"
    assert req_data["estimated_cost_usd"] == 200.0  # 40 * $5.0

    # Sponsor records commitment
    db = TestingSessionLocal()
    from backend.models import Sponsor
    s = Sponsor(id=1, name="Test Sponsor", sponsor_type="NGO", focus_areas="Essential Medicines", contact_name="A", contact_phone="1", contact_email="a@test.com", is_fictional=True)
    db.add(s)
    u_sponsor = User(id=3, username="sponsor_user", email="sp@test.com", password_hash=hash_password("demo123"), full_name="Sponsor User", role="sponsor", organization_id=1, organization_type="sponsor", is_active=True)
    db.add(u_sponsor)
    db.commit()
    db.close()

    token_sponsor = create_access_token({"sub": "sponsor_user", "role": "sponsor", "org_id": 1, "org_type": "sponsor"})
    headers_sponsor = {"Authorization": f"Bearer {token_sponsor}"}

    commit_res = client.post(f"/api/requests/{req_data['id']}/sponsor-commitment", json={
        "sponsor_id": 1,
        "commitment_type": "Full Sponsorship",
        "committed_amount_usd": 200.0,
        "notes": "Full funding grant approved"
    }, headers=headers_sponsor)
    assert commit_res.status_code == 200

    # CRITICAL CHECK: Inventory MUST NOT have changed because of sponsorship!
    inv_res = client.get("/api/inventory?hospital_id=1")
    inv_item = next(i for i in inv_res.json() if i["product_id"] == 1)
    assert inv_item["current_usable_stock"] == 15  # Remained exactly 15!
