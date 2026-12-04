import httpx

base = "http://localhost:8000"

print("--- Testing Complete End-to-End User Journey ---")

# 1. Login as Harare Hospital Staff
r_login_staff = httpx.post(f"{base}/api/auth/demo-login/harare")
assert r_login_staff.status_code == 200, f"Staff login failed: {r_login_staff.text}"
staff_data = r_login_staff.json()
token_staff = staff_data["access_token"]
headers_staff = {"Authorization": f"Bearer {token_staff}"}
print("1. Logged in as Harare Staff:", staff_data["user"]["full_name"])

# 2. Check Paracetamol initial inventory for Harare (hospital_id: 1, product_id: 1)
r_inv = httpx.get(f"{base}/api/inventory?hospital_id=1", headers=headers_staff)
inv_items = r_inv.json()
pcm_item = next(i for i in inv_items if i["product_id"] == 1)
print(f"2. Initial Paracetamol Stock: {pcm_item['current_usable_stock']} ({pcm_item['status_label']})")

# 3. Create emergency supply requisition
r_req = httpx.post(
    f"{base}/api/requests",
    json={
        "hospital_id": 1,
        "priority": "Critical Emergency",
        "reason": "Outpatient clinic acute Paracetamol stockout",
        "items": [{"product_id": 1, "requested_quantity": 50, "unit_price_estimate_usd": 8.50}]
    },
    headers=headers_staff
)
assert r_req.status_code == 200, f"Request creation failed: {r_req.text}"
req_data = r_req.json()
request_id = req_data["id"]
req_number = req_data["request_number"]
print(f"3. Created Supply Requisition: {req_number} (Status: {req_data['status']}, Est Cost: ${req_data['estimated_cost_usd']})")

# 4. Login as ZimPharma supplier
r_login_supp = httpx.post(f"{base}/api/auth/demo-login/zimpharma")
token_supp = r_login_supp.json()["access_token"]
headers_supp = {"Authorization": f"Bearer {token_supp}"}
print("4. Logged in as Supplier: ZimPharma Logistics")

# 5. Supplier responds with declared availability
r_supp_resp = httpx.post(
    f"{base}/api/requests/{request_id}/supplier-response",
    json={
        "supplier_id": 1,
        "response_status": "Accepted",
        "declared_available_quantity": 50,
        "estimated_lead_time_days": 2,
        "supplier_notes": "Stock available for dispatch from Harare warehouse within 48h."
    },
    headers=headers_supp
)
assert r_supp_resp.status_code == 200, f"Supplier response failed: {r_supp_resp.text}"
print("5. Supplier declared availability: 50 units, 2-day lead time")

# 6. Login as Sponsor
r_login_spon = httpx.post(f"{base}/api/auth/demo-login/sponsor")
token_spon = r_login_spon.json()["access_token"]
headers_spon = {"Authorization": f"Bearer {token_spon}"}
print("6. Logged in as Sponsor: African Healthcare Resilience Initiative")

# 7. Sponsor pledges funding commitment
r_spon_commit = httpx.post(
    f"{base}/api/requests/{request_id}/sponsor-commitment",
    json={
        "sponsor_id": 1,
        "commitment_type": "Full Sponsorship",
        "committed_amount_usd": 425.0,
        "notes": "Emergency grant pledged to cover 50 Paracetamol units."
    },
    headers=headers_spon
)
assert r_spon_commit.status_code == 200, f"Sponsor commitment failed: {r_spon_commit.text}"
print("7. Sponsor pledged $425.00 commitment")

# Verify inventory has NOT changed yet (separation of pledge from stock)
r_inv_check = httpx.get(f"{base}/api/inventory?hospital_id=1", headers=headers_staff)
pcm_check = next(i for i in r_inv_check.json() if i["product_id"] == 1)
assert pcm_check["current_usable_stock"] == pcm_item["current_usable_stock"], "Inventory should not change on sponsorship pledge!"
print("8. Verified: Hospital stock remained untouched after sponsor pledge.")

# 9. Hospital confirms delivery arrival of 50 units
r_confirm = httpx.post(
    f"{base}/api/requests/{request_id}/confirm-receipt",
    params={
        "product_id": 1,
        "delivered_quantity": 50,
        "batch_number": "BAT-PCM-E2E-001",
        "expiry_date": "2027-10-15"
    },
    headers=headers_staff
)
assert r_confirm.status_code == 200, f"Receipt confirmation failed: {r_confirm.text}"
confirm_data = r_confirm.json()
print("9. Hospital confirmed physical delivery arrival:", confirm_data["message"])

# 10. Verify new inventory and resolved status
r_inv_final = httpx.get(f"{base}/api/inventory?hospital_id=1", headers=headers_staff)
pcm_final = next(i for i in r_inv_final.json() if i["product_id"] == 1)
print(f"10. Final Paracetamol Stock: {pcm_final['current_usable_stock']} units (Status: {pcm_final['status_label']})")
assert pcm_final["current_usable_stock"] >= 50, "Inventory did not increase properly!"

print("--- End-to-End Workflow Verification PASSED SUCCESSFULY! ---")
