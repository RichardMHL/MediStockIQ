import datetime
from sqlalchemy.orm import Session
from .database import engine, Base, SessionLocal
from .models import (
    User, Hospital, Supplier, Sponsor, Product, Inventory, InventoryBatch,
    StockMovement, SupplyRequest, SupplyRequestItem, SupplierResponse,
    SponsorCommitment, Alert, ActivityLog, SystemSetting, HospitalTransfer, HospitalCashDonation
)
from .auth import hash_password
from .analytics_engine import calculate_inventory_levels, recalculate_all_inventory_alerts, recalculate_supply_gap_alerts

def seed_database(db: Session):
    # Ensure tables exist
    Base.metadata.create_all(bind=engine)

    # Check if already seeded
    if db.query(Hospital).first() is not None:
        print("Database already contains data. Refreshing analytics alerts.")
        recalculate_all_inventory_alerts(db)
        return

    print("Seeding MediStockIQ demonstration database with realistic Zimbabwe healthcare supply chain data...")

    now = datetime.datetime.utcnow()

    # 1. System Settings
    settings = [
        SystemSetting(key="LOW_STOCK_WARNING_DAYS", value="14", description="Days of projected burn to warn before breach"),
        SystemSetting(key="EXPIRY_WARNING_DAYS_1", value="30", description="Urgent expiry threshold in days"),
        SystemSetting(key="EXPIRY_WARNING_DAYS_2", value="60", description="Advisory expiry threshold in days"),
        SystemSetting(key="EXPIRY_WARNING_DAYS_3", value="90", description="Early monitoring expiry threshold in days"),
        SystemSetting(key="CURRENCY_LABEL", value="USD", description="System currency notation"),
    ]
    db.add_all(settings)
    db.flush()

    # 2. Hospitals (4 demonstration facilities)
    hospitals = [
        Hospital(
            id=1,
            code="HCRH-01",
            name="Harare Central Referral Teaching Hospital",
            province="Harare Metropolitan",
            district="Harare Central",
            facility_type="Central Referral Teaching Hospital",
            bed_capacity=1200,
            contact_person="Dr. Farai Muringani (Head of Pharmacy)",
            contact_phone="+263 242 700 001",
            contact_email="pharmacy.harare@medistockiq.demo",
            is_fictional=True,
        ),
        Hospital(
            id=2,
            code="BMDH-02",
            name="Bulawayo Metropolitan District Hospital",
            province="Bulawayo",
            district="Bulawayo City",
            facility_type="District Hospital",
            bed_capacity=450,
            contact_person="Sr. Thandeka Ncube (Chief Pharmacist)",
            contact_phone="+263 292 600 002",
            contact_email="pharmacy.bulawayo@medistockiq.demo",
            is_fictional=True,
        ),
        Hospital(
            id=3,
            code="GPGH-03",
            name="Gweru Provincial General Hospital",
            province="Midlands",
            district="Gweru Urban",
            facility_type="Provincial General Hospital",
            bed_capacity=350,
            contact_person="Mr. Tafadzwa Chikwava (Medical Stores Supt)",
            contact_phone="+263 542 500 003",
            contact_email="stores.gweru@medistockiq.demo",
            is_fictional=True,
        ),
        Hospital(
            id=4,
            code="MDHC-04",
            name="Mutare District Healthcare Centre",
            province="Manicaland",
            district="Mutare Rural",
            facility_type="District Hospital",
            bed_capacity=180,
            contact_person="Sr. Ruvimbo Chidemo (Inventory Officer)",
            contact_phone="+263 202 400 004",
            contact_email="stores.mutare@medistockiq.demo",
            is_fictional=True,
        ),
    ]
    db.add_all(hospitals)
    db.flush()

    # 3. Medical Suppliers (6 demonstration distributors)
    suppliers = [
        Supplier(
            id=1,
            code="SPL-ZIMPH",
            name="ZimPharma Logistics Ltd",
            categories_supplied="Essential Medicines, Antibiotics, Chronic Care",
            declared_availability_notes="Verified distribution hub in Harare; weekly cold-chain deliveries across provinces.",
            min_order_value_usd=250.0,
            lead_time_days=3,
            contact_name="Blessing Moyo (Logistics Director)",
            contact_phone="+263 772 100 200",
            contact_email="orders@zimpharma.demo",
            is_fictional=True,
        ),
        Supplier(
            id=2,
            code="SPL-CHITUNG",
            name="Chitungwiza Medical Supplies Co.",
            categories_supplied="Surgical & Consumables, Personal Protective Equipment, Syringes",
            declared_availability_notes="Bulk PPE importer; high capacity for disposable consumables.",
            min_order_value_usd=150.0,
            lead_time_days=2,
            contact_name="Tendai Marowa (Sales Manager)",
            contact_phone="+263 773 200 300",
            contact_email="supply@chitungwiza-med.demo",
            is_fictional=True,
        ),
        Supplier(
            id=3,
            code="SPL-BAVARIA",
            name="Bavaria-Africa Health Diagnostics",
            categories_supplied="Diagnostic Supplies, Rapid Test Kits, Laboratory Reagents",
            declared_availability_notes="Specialized temperature-controlled diagnostic logistics.",
            min_order_value_usd=350.0,
            lead_time_days=4,
            contact_name="Dr. Rutendo Sibanda (Technical Liaison)",
            contact_phone="+263 774 300 400",
            contact_email="diagnostics@bavaria-africa.demo",
            is_fictional=True,
        ),
        Supplier(
            id=4,
            code="SPL-MASHOX",
            name="Mashonaland Oxygen & Medical Gas",
            categories_supplied="Medical Gases, Oxygen Cylinders, Regulators",
            declared_availability_notes="Medical grade oxygen refills with dedicated delivery fleet.",
            min_order_value_usd=200.0,
            lead_time_days=1,
            contact_name="Nyasha Dziva (Operations Lead)",
            contact_phone="+263 775 400 500",
            contact_email="dispatch@mashox.demo",
            is_fictional=True,
        ),
        Supplier(
            id=5,
            code="SPL-VICFALLS",
            name="Victoria Falls Healthcare Distribution",
            categories_supplied="Wound Care, Disinfectants, Infection Control",
            declared_availability_notes="Regional warehouse serving western and central provinces.",
            min_order_value_usd=120.0,
            lead_time_days=3,
            contact_name="Sipho Khumalo (Account Executive)",
            contact_phone="+263 776 500 600",
            contact_email="orders@vicfalls-health.demo",
            is_fictional=True,
        ),
        Supplier(
            id=6,
            code="SPL-SAVANNA",
            name="Savanna Bio-Medicals Ltd",
            categories_supplied="Intravenous Fluids, Infusion Sets, Critical Care Electrolytes",
            declared_availability_notes="Direct manufacturing partner for standard IV infusions.",
            min_order_value_usd=300.0,
            lead_time_days=2,
            contact_name="Grace Masuku (Client Support)",
            contact_phone="+263 777 600 700",
            contact_email="contact@savanna-bio.demo",
            is_fictional=True,
        ),
    ]
    db.add_all(suppliers)
    db.flush()

    # 4. Sponsors & Donors (4 demonstration partners)
    sponsors = [
        Sponsor(
            id=1,
            name="African Healthcare Resilience Initiative",
            sponsor_type="International NGO",
            focus_areas="Essential Medicines, Maternal Health, Pediatric Care",
            contact_name="Dr. Amanda Sithole (Program Coordinator)",
            contact_phone="+263 712 900 100",
            contact_email="partnerships@ahri-health.demo",
            total_pledged_usd=65000.0,
            is_fictional=True,
        ),
        Sponsor(
            id=2,
            name="Global Health Partnership Trust",
            sponsor_type="Philanthropic Foundation",
            focus_areas="Medical Oxygen, Critical Emergency Consumables, Infectious Diseases",
            contact_name="Marcus Vance (Country Director)",
            contact_phone="+263 713 900 200",
            contact_email="grants@ghpt-africa.demo",
            total_pledged_usd=90000.0,
            is_fictional=True,
        ),
        Sponsor(
            id=3,
            name="Southern Africa Medical Relief Fund",
            sponsor_type="Bilateral Donor Initiative",
            focus_areas="Surgical Supplies, Infection Control, Provincial Hospital Equipping",
            contact_name="Evelyn Mutasa (Relief Officer)",
            contact_phone="+263 714 900 300",
            contact_email="relief@samrf-aid.demo",
            total_pledged_usd=45000.0,
            is_fictional=True,
        ),
        Sponsor(
            id=4,
            name="Zambezi Community Health Foundation",
            sponsor_type="Corporate CSR",
            focus_areas="Primary Healthcare, Diagnostic Test Kits, Rural Facility Support",
            contact_name="Tawanda Shumba (CSR Manager)",
            contact_phone="+263 715 900 400",
            contact_email="csr@zambezi-foundation.demo",
            total_pledged_usd=30000.0,
            is_fictional=True,
        ),
    ]
    db.add_all(sponsors)
    db.flush()

    # 5. Users (Demo accounts for each role)
    users = [
        User(
            id=1,
            username="admin",
            email="admin@medistockiq.demo",
            password_hash=hash_password("demo123"),
            full_name="Kudzai Gumbo (System Administrator)",
            role="admin",
            organization_id=None,
            organization_type="system",
            is_active=True,
        ),
        User(
            id=2,
            username="harare.staff",
            email="harare.staff@medistockiq.demo",
            password_hash=hash_password("demo123"),
            full_name="Dr. Farai Muringani (Harare Hospital Staff)",
            role="hospital_staff",
            organization_id=1,
            organization_type="hospital",
            is_active=True,
        ),
        User(
            id=3,
            username="bulawayo.staff",
            email="bulawayo.staff@medistockiq.demo",
            password_hash=hash_password("demo123"),
            full_name="Sr. Thandeka Ncube (Bulawayo Hospital Staff)",
            role="hospital_staff",
            organization_id=2,
            organization_type="hospital",
            is_active=True,
        ),
        User(
            id=4,
            username="gweru.staff",
            email="gweru.staff@medistockiq.demo",
            password_hash=hash_password("demo123"),
            full_name="Mr. Tafadzwa Chikwava (Gweru Hospital Staff)",
            role="hospital_staff",
            organization_id=3,
            organization_type="hospital",
            is_active=True,
        ),
        User(
            id=5,
            username="mutare.staff",
            email="mutare.staff@medistockiq.demo",
            password_hash=hash_password("demo123"),
            full_name="Sr. Ruvimbo Chidemo (Mutare Hospital Staff)",
            role="hospital_staff",
            organization_id=4,
            organization_type="hospital",
            is_active=True,
        ),
        User(
            id=6,
            username="zimpharma",
            email="zimpharma@medistockiq.demo",
            password_hash=hash_password("demo123"),
            full_name="Blessing Moyo (ZimPharma Supplier)",
            role="supplier",
            organization_id=1,
            organization_type="supplier",
            is_active=True,
        ),
        User(
            id=7,
            username="chitungwiza",
            email="chitungwiza@medistockiq.demo",
            password_hash=hash_password("demo123"),
            full_name="Tendai Marowa (Chitungwiza Supplies)",
            role="supplier",
            organization_id=2,
            organization_type="supplier",
            is_active=True,
        ),
        User(
            id=8,
            username="sponsor.resilience",
            email="sponsor.resilience@medistockiq.demo",
            password_hash=hash_password("demo123"),
            full_name="Dr. Amanda Sithole (AHRI Sponsor)",
            role="sponsor",
            organization_id=1,
            organization_type="sponsor",
            is_active=True,
        ),
        User(
            id=9,
            username="sponsor.ght",
            email="sponsor.ght@medistockiq.demo",
            password_hash=hash_password("demo123"),
            full_name="Marcus Vance (GHPT Sponsor)",
            role="sponsor",
            organization_id=2,
            organization_type="sponsor",
            is_active=True,
        ),
    ]
    db.add_all(users)
    db.flush()

    # 6. Products (24 realistic medical items across 6 categories)
    products = [
        # Essential Medicines
        Product(
            id=1, code="MED-PCM-500", name="Paracetamol Tablets 500mg",
            generic_name="Paracetamol", category="Essential Medicines",
            dosage_form="Tablet", strength_specification="500mg (1000 tabs/tin)",
            unit_of_measure="Tin (1000s)", default_min_threshold=40, target_stock_level=160,
            unit_price_estimate_usd=8.50, requires_expiry_tracking=True
        ),
        Product(
            id=2, code="MED-AMX-500", name="Amoxicillin Capsules 500mg",
            generic_name="Amoxicillin", category="Essential Medicines",
            dosage_form="Capsule", strength_specification="500mg (500 caps/box)",
            unit_of_measure="Box (500s)", default_min_threshold=30, target_stock_level=120,
            unit_price_estimate_usd=14.00, requires_expiry_tracking=True
        ),
        Product(
            id=3, code="MED-IBU-400", name="Ibuprofen Tablets 400mg",
            generic_name="Ibuprofen", category="Essential Medicines",
            dosage_form="Tablet", strength_specification="400mg (500 tabs/box)",
            unit_of_measure="Box (500s)", default_min_threshold=25, target_stock_level=100,
            unit_price_estimate_usd=9.00, requires_expiry_tracking=True
        ),
        Product(
            id=4, code="MED-AL-20", name="Artemether / Lumefantrine (Coartem)",
            generic_name="Artemether + Lumefantrine", category="Essential Medicines",
            dosage_form="Tablet", strength_specification="20/120mg (24 tabs/pack)",
            unit_of_measure="Pack (24s)", default_min_threshold=50, target_stock_level=200,
            unit_price_estimate_usd=3.20, requires_expiry_tracking=True
        ),
        Product(
            id=5, code="MED-MET-500", name="Metformin Tablets 500mg",
            generic_name="Metformin Hydrochloride", category="Essential Medicines",
            dosage_form="Tablet", strength_specification="500mg (500 tabs/box)",
            unit_of_measure="Box (500s)", default_min_threshold=20, target_stock_level=90,
            unit_price_estimate_usd=7.50, requires_expiry_tracking=True
        ),
        Product(
            id=6, code="MED-CTX-1G", name="Ceftriaxone Powder for Injection 1g",
            generic_name="Ceftriaxone Sodium", category="Essential Medicines",
            dosage_form="Injection", strength_specification="1g (10 vials/box)",
            unit_of_measure="Box (10 vials)", default_min_threshold=35, target_stock_level=150,
            unit_price_estimate_usd=18.00, requires_expiry_tracking=True
        ),
        Product(
            id=7, code="MED-CIP-500", name="Ciprofloxacin Tablets 500mg",
            generic_name="Ciprofloxacin", category="Essential Medicines",
            dosage_form="Tablet", strength_specification="500mg (100 tabs/pack)",
            unit_of_measure="Pack (100s)", default_min_threshold=30, target_stock_level=110,
            unit_price_estimate_usd=6.00, requires_expiry_tracking=True
        ),
        Product(
            id=8, code="MED-SAL-100", name="Salbutamol Inhaler 100mcg",
            generic_name="Salbutamol", category="Essential Medicines",
            dosage_form="Inhaler", strength_specification="100mcg (200 doses)",
            unit_of_measure="Inhaler Unit", default_min_threshold=25, target_stock_level=80,
            unit_price_estimate_usd=4.50, requires_expiry_tracking=True
        ),

        # Surgical & Consumables
        Product(
            id=9, code="SUR-GLV-L", name="Disposable Examination Gloves (Latex Free - L)",
            generic_name="Nitrile Examination Gloves", category="Surgical & Consumables",
            dosage_form="Consumable", strength_specification="Size L (100 gloves/box)",
            unit_of_measure="Box (100s)", default_min_threshold=60, target_stock_level=300,
            unit_price_estimate_usd=6.50, requires_expiry_tracking=True
        ),
        Product(
            id=10, code="SUR-MSK-3P", name="Surgical Face Masks 3-Ply",
            generic_name="Surgical Mask", category="Surgical & Consumables",
            dosage_form="Consumable", strength_specification="3-Ply Tie/Loop (50 masks/box)",
            unit_of_measure="Box (50s)", default_min_threshold=50, target_stock_level=250,
            unit_price_estimate_usd=3.50, requires_expiry_tracking=True
        ),
        Product(
            id=11, code="SUR-SYR-5M", name="Sterile Disposable Syringes 5ml with 21G Needle",
            generic_name="Syringe 5ml", category="Surgical & Consumables",
            dosage_form="Consumable", strength_specification="5ml luer lock (100/box)",
            unit_of_measure="Box (100s)", default_min_threshold=45, target_stock_level=220,
            unit_price_estimate_usd=8.00, requires_expiry_tracking=True
        ),
        Product(
            id=12, code="SUR-SYR-10M", name="Sterile Disposable Syringes 10ml with 21G Needle",
            generic_name="Syringe 10ml", category="Surgical & Consumables",
            dosage_form="Consumable", strength_specification="10ml luer lock (100/box)",
            unit_of_measure="Box (100s)", default_min_threshold=35, target_stock_level=180,
            unit_price_estimate_usd=9.50, requires_expiry_tracking=True
        ),
        Product(
            id=13, code="SUR-CAN-20G", name="IV Cannula 20G with Injection Port",
            generic_name="Intravenous Cannula", category="Surgical & Consumables",
            dosage_form="Consumable", strength_specification="20G Pink (50 units/box)",
            unit_of_measure="Box (50s)", default_min_threshold=30, target_stock_level=150,
            unit_price_estimate_usd=12.00, requires_expiry_tracking=True
        ),
        Product(
            id=14, code="SUR-GWN-DIS", name="Disposable Examination Gowns (Fluid Resistant)",
            generic_name="Isolation Gown", category="Surgical & Consumables",
            dosage_form="Consumable", strength_specification="Non-woven fluid-resistant (25/pack)",
            unit_of_measure="Pack (25s)", default_min_threshold=20, target_stock_level=100,
            unit_price_estimate_usd=16.00, requires_expiry_tracking=False
        ),

        # Intravenous Fluids
        Product(
            id=15, code="IVF-NS-500", name="Normal Saline 0.9% (500ml IV Infusion)",
            generic_name="Sodium Chloride 0.9%", category="IV Fluids",
            dosage_form="Liquid Infusion", strength_specification="500ml flexible bag",
            unit_of_measure="Bag (500ml)", default_min_threshold=80, target_stock_level=400,
            unit_price_estimate_usd=1.80, requires_expiry_tracking=True
        ),
        Product(
            id=16, code="IVF-RL-500", name="Ringer's Lactate Solution (500ml IV Infusion)",
            generic_name="Hartmann's Solution", category="IV Fluids",
            dosage_form="Liquid Infusion", strength_specification="500ml flexible bag",
            unit_of_measure="Bag (500ml)", default_min_threshold=70, target_stock_level=350,
            unit_price_estimate_usd=2.10, requires_expiry_tracking=True
        ),
        Product(
            id=17, code="IVF-D5W-500", name="Dextrose 5% in Water (500ml IV Infusion)",
            generic_name="Glucose 5%", category="IV Fluids",
            dosage_form="Liquid Infusion", strength_specification="500ml flexible bag",
            unit_of_measure="Bag (500ml)", default_min_threshold=50, target_stock_level=250,
            unit_price_estimate_usd=2.00, requires_expiry_tracking=True
        ),

        # Diagnostic Supplies
        Product(
            id=18, code="DIA-MAL-RDT", name="Malaria Rapid Diagnostic Test (Pf/Pv RDT)",
            generic_name="Malaria Antigen Detection Kit", category="Diagnostic Supplies",
            dosage_form="Diagnostic Kit", strength_specification="25 cassettes/kit with buffer",
            unit_of_measure="Kit (25 tests)", default_min_threshold=30, target_stock_level=140,
            unit_price_estimate_usd=22.00, requires_expiry_tracking=True
        ),
        Product(
            id=19, code="DIA-HIV-RDT", name="HIV 1/2 Rapid Antibody Screening Test",
            generic_name="HIV Rapid Screening Kit", category="Diagnostic Supplies",
            dosage_form="Diagnostic Kit", strength_specification="50 strips/kit with chase buffer",
            unit_of_measure="Kit (50 tests)", default_min_threshold=25, target_stock_level=120,
            unit_price_estimate_usd=38.00, requires_expiry_tracking=True
        ),
        Product(
            id=20, code="DIA-GLU-STR", name="Blood Glucose Test Strips",
            generic_name="Glucose Reagent Strips", category="Diagnostic Supplies",
            dosage_form="Strips", strength_specification="50 strips/vial",
            unit_of_measure="Vial (50s)", default_min_threshold=20, target_stock_level=80,
            unit_price_estimate_usd=11.50, requires_expiry_tracking=True
        ),

        # Medical Gases
        Product(
            id=21, code="GAS-OXY-10L", name="Medical Oxygen High-Pressure Cylinder 10L",
            generic_name="Medical Oxygen 99.5%", category="Medical Gases",
            dosage_form="Cylinder", strength_specification="10 Litre Pin Index 150 Bar",
            unit_of_measure="Cylinder Refill", default_min_threshold=15, target_stock_level=60,
            unit_price_estimate_usd=25.00, requires_expiry_tracking=False
        ),

        # Wound Care & Disinfectants
        Product(
            id=22, code="WND-POVI-500", name="Povidone Iodine Antiseptic Solution 10%",
            generic_name="Povidone Iodine 10%", category="Wound Care",
            dosage_form="Liquid Solution", strength_specification="500ml Amber Bottle",
            unit_of_measure="Bottle (500ml)", default_min_threshold=25, target_stock_level=100,
            unit_price_estimate_usd=5.80, requires_expiry_tracking=True
        ),
        Product(
            id=23, code="WND-GAU-100", name="Sterile Gauze Dressing Swabs 10x10cm",
            generic_name="Cotton Gauze Swabs", category="Wound Care",
            dosage_form="Dressing", strength_specification="10x10cm 8-ply (100 swabs/pack)",
            unit_of_measure="Pack (100s)", default_min_threshold=40, target_stock_level=200,
            unit_price_estimate_usd=7.20, requires_expiry_tracking=True
        ),
        Product(
            id=24, code="WND-CHL-500", name="Chlorhexidine Gluconate 4% Surgical Scrub",
            generic_name="Chlorhexidine 4%", category="Wound Care",
            dosage_form="Liquid Soap", strength_specification="500ml Pump Dispenser",
            unit_of_measure="Bottle (500ml)", default_min_threshold=20, target_stock_level=90,
            unit_price_estimate_usd=6.50, requires_expiry_tracking=True
        ),
    ]
    db.add_all(products)
    db.flush()

    # 7. Inventory and Batches for Hospitals
    # We will seed records covering all test scenarios:
    # - Stockout (stock = 0)
    # - Critical shortage (< min_threshold)
    # - Low stock warning (stock will breach in < 14 days)
    # - Missing consumption data (avg_daily_consumption is None)
    # - Expired batches (past date)
    # - Expiring within 30 days
    # - Expiring within 60 days
    # - Healthy stock with long expiry (1-2 years)

    inventory_configs = [
        # --- Harare Hospital (Hospital ID 1) ---
        # 1. Paracetamol: Stockout! (0 usable stock)
        {
            "hospital_id": 1, "product_id": 1, "min": 40, "target": 160, "burn": 6.5,
            "batches": [
                {"num": "BAT-PCM-001", "qty": 0, "exp": now - datetime.timedelta(days=12), "loc": "Main Store Shelf A1"},
            ]
        },
        # 2. Amoxicillin: Critical below threshold! (usable 12, min 30)
        {
            "hospital_id": 1, "product_id": 2, "min": 30, "target": 120, "burn": 4.0,
            "batches": [
                {"num": "BAT-AMX-101", "qty": 12, "exp": now + datetime.timedelta(days=140), "loc": "Store B2"},
                {"num": "BAT-AMX-098", "qty": 8, "exp": now - datetime.timedelta(days=5), "loc": "Quarantine B"},  # Expired
            ]
        },
        # 3. Ibuprofen: Healthy stock (85 units)
        {
            "hospital_id": 1, "product_id": 3, "min": 25, "target": 100, "burn": 3.0,
            "batches": [
                {"num": "BAT-IBU-301", "qty": 85, "exp": now + datetime.timedelta(days=320), "loc": "Store A3"},
            ]
        },
        # 4. Artemether: Urgent expiry (35 units expiring in 22 days!)
        {
            "hospital_id": 1, "product_id": 4, "min": 50, "target": 200, "burn": 2.5,
            "batches": [
                {"num": "BAT-ART-401", "qty": 35, "exp": now + datetime.timedelta(days=22), "loc": "Store A4"},
                {"num": "BAT-ART-402", "qty": 80, "exp": now + datetime.timedelta(days=360), "loc": "Store A4"},
            ]
        },
        # 6. Ceftriaxone: Low stock warning (stock 42, min 35, burn 3.0 -> breaches in 2.3 days)
        {
            "hospital_id": 1, "product_id": 6, "min": 35, "target": 150, "burn": 3.0,
            "batches": [
                {"num": "BAT-CTX-601", "qty": 42, "exp": now + datetime.timedelta(days=200), "loc": "Cold Room R1"},
            ]
        },
        # 9. Disposable Gloves: Expired stock present (40 expired + 180 usable)
        {
            "hospital_id": 1, "product_id": 9, "min": 60, "target": 300, "burn": 10.0,
            "batches": [
                {"num": "BAT-GLV-901", "qty": 40, "exp": now - datetime.timedelta(days=18), "loc": "Quarantine Q1"},
                {"num": "BAT-GLV-902", "qty": 180, "exp": now + datetime.timedelta(days=400), "loc": "Consumables Store"},
            ]
        },
        # 11. Syringes 5ml: Low warning
        {
            "hospital_id": 1, "product_id": 11, "min": 45, "target": 220, "burn": 7.0,
            "batches": [
                {"num": "BAT-SYR-111", "qty": 55, "exp": now + datetime.timedelta(days=300), "loc": "Shelf C1"},
            ]
        },
        # 15. Normal Saline: High burn, adequate stock
        {
            "hospital_id": 1, "product_id": 15, "min": 80, "target": 400, "burn": 15.0,
            "batches": [
                {"num": "BAT-NS-151", "qty": 240, "exp": now + datetime.timedelta(days=280), "loc": "IV Pallet 1"},
            ]
        },
        # 18. Malaria RDT: Expiring in 50 days (Warning 60d)
        {
            "hospital_id": 1, "product_id": 18, "min": 30, "target": 140, "burn": 2.0,
            "batches": [
                {"num": "BAT-RDT-181", "qty": 45, "exp": now + datetime.timedelta(days=48), "loc": "Lab Fridge 2"},
            ]
        },
        # 21. Medical Oxygen: Missing consumption rate!
        {
            "hospital_id": 1, "product_id": 21, "min": 15, "target": 60, "burn": None,
            "batches": [
                {"num": "BAT-OXY-211", "qty": 22, "exp": None, "loc": "Gas Manifold Room"},
            ]
        },

        # --- Bulawayo Hospital (Hospital ID 2) ---
        # 1. Paracetamol: Ample stock (140 units) -> candidate for inter-hospital transfer to Harare!
        {
            "hospital_id": 2, "product_id": 1, "min": 35, "target": 140, "burn": 3.0,
            "batches": [
                {"num": "BAT-PCM-201", "qty": 140, "exp": now + datetime.timedelta(days=350), "loc": "Bulawayo Store A"},
            ]
        },
        # 9. Disposable Gloves: Critical below threshold (18 units, min 50)
        {
            "hospital_id": 2, "product_id": 9, "min": 50, "target": 250, "burn": 8.0,
            "batches": [
                {"num": "BAT-GLV-291", "qty": 18, "exp": now + datetime.timedelta(days=220), "loc": "Bulawayo Store C"},
            ]
        },
        # 10. Surgical Masks: Expiring in 28 days!
        {
            "hospital_id": 2, "product_id": 10, "min": 40, "target": 200, "burn": 5.0,
            "batches": [
                {"num": "BAT-MSK-201", "qty": 50, "exp": now + datetime.timedelta(days=28), "loc": "Bulawayo Store C"},
            ]
        },
        # 15. Normal Saline: Low stock warning (stock 90, min 70, burn 8.0 -> breaches in 2.5 days)
        {
            "hospital_id": 2, "product_id": 15, "min": 70, "target": 350, "burn": 8.0,
            "batches": [
                {"num": "BAT-NS-251", "qty": 90, "exp": now + datetime.timedelta(days=300), "loc": "IV Bay 2"},
            ]
        },
        # 21. Medical Oxygen: Stockout! (0 cylinders)
        {
            "hospital_id": 2, "product_id": 21, "min": 12, "target": 50, "burn": 2.0,
            "batches": [
                {"num": "BAT-OXY-221", "qty": 0, "exp": None, "loc": "Cylinder Yard"},
            ]
        },

        # --- Gweru Provincial General Hospital (Hospital ID 3) ---
        # 2. Amoxicillin: Adequate stock (105 units)
        {
            "hospital_id": 3, "product_id": 2, "min": 25, "target": 110, "burn": 2.5,
            "batches": [
                {"num": "BAT-AMX-301", "qty": 105, "exp": now + datetime.timedelta(days=290), "loc": "Gweru Pharmacy"},
            ]
        },
        # 6. Ceftriaxone: Critical shortage (usable 8, min 30)
        {
            "hospital_id": 3, "product_id": 6, "min": 30, "target": 120, "burn": 2.0,
            "batches": [
                {"num": "BAT-CTX-361", "qty": 8, "exp": now + datetime.timedelta(days=180), "loc": "Gweru Cold Store"},
            ]
        },
        # 16. Ringer's Lactate: Healthy stock (210 units)
        {
            "hospital_id": 3, "product_id": 16, "min": 50, "target": 250, "burn": 5.0,
            "batches": [
                {"num": "BAT-RL-361", "qty": 210, "exp": now + datetime.timedelta(days=400), "loc": "Gweru Fluid Depot"},
            ]
        },
        # 19. HIV RDT: Expired stock written off (15 expired + 45 usable)
        {
            "hospital_id": 3, "product_id": 19, "min": 20, "target": 90, "burn": 1.5,
            "batches": [
                {"num": "BAT-HIV-391", "qty": 15, "exp": now - datetime.timedelta(days=8), "loc": "Quarantine Lab"},
                {"num": "BAT-HIV-392", "qty": 45, "exp": now + datetime.timedelta(days=320), "loc": "Main Diagnostic Store"},
            ]
        },

        # --- Mutare District Healthcare Centre (Hospital ID 4) ---
        # 4. Artemether: Stockout (0 units)
        {
            "hospital_id": 4, "product_id": 4, "min": 35, "target": 150, "burn": 3.0,
            "batches": [
                {"num": "BAT-ART-441", "qty": 0, "exp": now - datetime.timedelta(days=3), "loc": "Dispensary Unit"},
            ]
        },
        # 7. Ciprofloxacin: Missing consumption rate! (stock 15, min 25)
        {
            "hospital_id": 4, "product_id": 7, "min": 25, "target": 100, "burn": None,
            "batches": [
                {"num": "BAT-CIP-471", "qty": 15, "exp": now + datetime.timedelta(days=190), "loc": "Mutare Shelf B"},
            ]
        },
        # 11. Syringes 5ml: Critical below threshold (10 units, min 35)
        {
            "hospital_id": 4, "product_id": 11, "min": 35, "target": 160, "burn": 4.0,
            "batches": [
                {"num": "BAT-SYR-411", "qty": 10, "exp": now + datetime.timedelta(days=310), "loc": "Mutare Consumables"},
            ]
        },
        # 21. Medical Oxygen: Critical below threshold (3 cylinders, min 10)
        {
            "hospital_id": 4, "product_id": 21, "min": 10, "target": 40, "burn": 1.0,
            "batches": [
                {"num": "BAT-OXY-421", "qty": 3, "exp": None, "loc": "Mutare Ward Supply"},
            ]
        },
    ]

    for item in inventory_configs:
        inv = Inventory(
            hospital_id=item["hospital_id"],
            product_id=item["product_id"],
            current_usable_stock=0,
            total_physical_stock=0,
            min_stock_threshold=item["min"],
            target_stock_level=item["target"],
            avg_daily_consumption=item["burn"],
            last_updated=now,
        )
        db.add(inv)
        db.flush()

        for b in item["batches"]:
            batch = InventoryBatch(
                inventory_id=inv.id,
                batch_number=b["num"],
                quantity=b["qty"],
                initial_quantity=b["qty"] + 20,
                expiry_date=b["exp"],
                storage_location=b["loc"],
                received_date=now - datetime.timedelta(days=60),
            )
            db.add(batch)

        db.flush()
        calculate_inventory_levels(db, inv)

    db.commit()

    # 8. Historical Stock Movements
    movements = [
        StockMovement(
            hospital_id=1, product_id=1, batch_id=None,
            movement_type="ISSUE", quantity=25, previous_stock=25, new_stock=0,
            reason="Wards emergency dispensing - Acute Paracetamol depletion",
            reference_number="ISS-2026-0014", performed_by_user_id=2,
            performed_at=now - datetime.timedelta(days=2)
        ),
        StockMovement(
            hospital_id=1, product_id=2, batch_id=None,
            movement_type="RECEIPT", quantity=50, previous_stock=10, new_stock=60,
            reason="Scheduled delivery from ZimPharma Logistics",
            reference_number="REC-2026-0102", performed_by_user_id=2,
            performed_at=now - datetime.timedelta(days=14)
        ),
        StockMovement(
            hospital_id=1, product_id=9, batch_id=None,
            movement_type="EXPIRED_WRITE_OFF", quantity=40, previous_stock=220, new_stock=180,
            reason="Quarantine write-off for expired batch BAT-GLV-901",
            reference_number="ADJ-2026-0044", performed_by_user_id=1,
            performed_at=now - datetime.timedelta(days=1)
        ),
        StockMovement(
            hospital_id=2, product_id=21, batch_id=None,
            movement_type="ISSUE", quantity=6, previous_stock=6, new_stock=0,
            reason="ICU ventilation cylinders consumed",
            reference_number="ISS-2026-0089", performed_by_user_id=3,
            performed_at=now - datetime.timedelta(days=3)
        ),
        StockMovement(
            hospital_id=3, product_id=6, batch_id=None,
            movement_type="ISSUE", quantity=20, previous_stock=28, new_stock=8,
            reason="Inpatient pediatric ward dispensing",
            reference_number="ISS-2026-0122", performed_by_user_id=4,
            performed_at=now - datetime.timedelta(days=4)
        ),
    ]
    db.add_all(movements)
    db.flush()

    # 9. Supply Requests & Workflow Data (10+ requests)
    reqs = [
        # Request 1: Harare Hospital urgent Paracetamol & Ceftriaxone
        SupplyRequest(
            id=1,
            request_number="REQ-HCRH-2026-001",
            hospital_id=1,
            requester_user_id=2,
            status="Awaiting Supplier Response",
            priority="Critical Emergency",
            reason="Complete stockout of Paracetamol 500mg in outpatient dispensary; low stock of Ceftriaxone 1g in pediatric wards.",
            estimated_cost_usd=1360.0,
            created_at=now - datetime.timedelta(days=2),
        ),
        # Request 2: Harare Hospital Gloves & Masks
        SupplyRequest(
            id=2,
            request_number="REQ-HCRH-2026-002",
            hospital_id=1,
            requester_user_id=2,
            status="Submitted",
            priority="Urgent",
            reason="Routine buffer restoration for surgical face masks and exam gloves before regional peak.",
            estimated_cost_usd=975.0,
            created_at=now - datetime.timedelta(days=1),
        ),
        # Request 3: Bulawayo Hospital Medical Oxygen (Stockout)
        SupplyRequest(
            id=3,
            request_number="REQ-BMDH-2026-003",
            hospital_id=2,
            requester_user_id=3,
            status="Awaiting Supplier Response",
            priority="Critical Emergency",
            reason="Zero stock of medical oxygen cylinders. Urgent replenishment required for emergency trauma unit.",
            estimated_cost_usd=1250.0,
            created_at=now - datetime.timedelta(days=3),
        ),
        # Request 4: Bulawayo Hospital Syringes and Gloves
        SupplyRequest(
            id=4,
            request_number="REQ-BMDH-2026-004",
            hospital_id=2,
            requester_user_id=3,
            status="Partially Fulfilled",
            priority="Urgent",
            reason="Sterile syringe 5ml supplies approaching critical safety threshold.",
            estimated_cost_usd=1100.0,
            created_at=now - datetime.timedelta(days=6),
        ),
        # Request 5: Gweru Provincial Hospital Ceftriaxone
        SupplyRequest(
            id=5,
            request_number="REQ-GPGH-2026-005",
            hospital_id=3,
            requester_user_id=4,
            status="Under Review",
            priority="Urgent",
            reason="Hospital reserve below 10 vials. High burn rate due to seasonal respiratory infections.",
            estimated_cost_usd=1800.0,
            created_at=now - datetime.timedelta(days=4),
        ),
        # Request 6: Mutare District Healthcare Artemether Stockout
        SupplyRequest(
            id=6,
            request_number="REQ-MDHC-2026-006",
            hospital_id=4,
            requester_user_id=5,
            status="Submitted",
            priority="Critical Emergency",
            reason="Acute malaria case presentations with zero Artemether tablets in clinic stock.",
            estimated_cost_usd=480.0,
            created_at=now - datetime.timedelta(hours=18),
        ),
        # Request 7: Mutare District Syringes & Oxygen
        SupplyRequest(
            id=7,
            request_number="REQ-MDHC-2026-007",
            hospital_id=4,
            requester_user_id=5,
            status="Draft",
            priority="Routine",
            reason="Draft requisition for upcoming monthly buffer replenishment.",
            estimated_cost_usd=820.0,
            created_at=now - datetime.timedelta(hours=5),
        ),
        # Request 8: Harare Hospital Normal Saline
        SupplyRequest(
            id=8,
            request_number="REQ-HCRH-2026-008",
            hospital_id=1,
            requester_user_id=2,
            status="Fulfilled",
            priority="Routine",
            reason="Scheduled quarterly procurement of IV Normal Saline infusions.",
            estimated_cost_usd=720.0,
            created_at=now - datetime.timedelta(days=12),
        ),
        # Request 9: Bulawayo Rapid Diagnostic Kits
        SupplyRequest(
            id=9,
            request_number="REQ-BMDH-2026-009",
            hospital_id=2,
            requester_user_id=3,
            status="Submitted",
            priority="Routine",
            reason="Antenatal clinic diagnostic test kits seasonal buffer restocking.",
            estimated_cost_usd=1520.0,
            created_at=now - datetime.timedelta(days=2),
        ),
        # Request 10: Gweru Hospital Wound Care Supplies
        SupplyRequest(
            id=10,
            request_number="REQ-GPGH-2026-010",
            hospital_id=3,
            requester_user_id=4,
            status="Cancelled",
            priority="Routine",
            reason="Order cancelled due to duplicate entry by auxiliary pharmacy clerk.",
            estimated_cost_usd=450.0,
            created_at=now - datetime.timedelta(days=15),
        ),
    ]
    db.add_all(reqs)
    db.flush()

    # Request Items
    req_items = [
        # Req 1: Paracetamol 100 tins, Ceftriaxone 50 boxes
        SupplyRequestItem(request_id=1, product_id=1, requested_quantity=100, approved_quantity=100, fulfilled_quantity=0, unit_price_estimate_usd=8.50),
        SupplyRequestItem(request_id=1, product_id=6, requested_quantity=50, approved_quantity=50, fulfilled_quantity=0, unit_price_estimate_usd=18.00),

        # Req 2: Gloves 100 boxes, Masks 100 boxes
        SupplyRequestItem(request_id=2, product_id=9, requested_quantity=100, approved_quantity=0, fulfilled_quantity=0, unit_price_estimate_usd=6.50),
        SupplyRequestItem(request_id=2, product_id=10, requested_quantity=100, approved_quantity=0, fulfilled_quantity=0, unit_price_estimate_usd=3.50),

        # Req 3: Oxygen 50 cylinders
        SupplyRequestItem(request_id=3, product_id=21, requested_quantity=50, approved_quantity=50, fulfilled_quantity=0, unit_price_estimate_usd=25.00),

        # Req 4: Syringes 100 boxes
        SupplyRequestItem(request_id=4, product_id=11, requested_quantity=100, approved_quantity=100, fulfilled_quantity=40, unit_price_estimate_usd=8.00),

        # Req 5: Ceftriaxone 100 boxes
        SupplyRequestItem(request_id=5, product_id=6, requested_quantity=100, approved_quantity=100, fulfilled_quantity=0, unit_price_estimate_usd=18.00),

        # Req 6: Artemether 150 packs
        SupplyRequestItem(request_id=6, product_id=4, requested_quantity=150, approved_quantity=0, fulfilled_quantity=0, unit_price_estimate_usd=3.20),

        # Req 7: Oxygen 20 cyl, Syringes 40 boxes
        SupplyRequestItem(request_id=7, product_id=21, requested_quantity=20, approved_quantity=0, fulfilled_quantity=0, unit_price_estimate_usd=25.00),
        SupplyRequestItem(request_id=7, product_id=11, requested_quantity=40, approved_quantity=0, fulfilled_quantity=0, unit_price_estimate_usd=8.00),

        # Req 8: Normal Saline 400 bags
        SupplyRequestItem(request_id=8, product_id=15, requested_quantity=400, approved_quantity=400, fulfilled_quantity=400, unit_price_estimate_usd=1.80),

        # Req 9: HIV RDT 40 kits
        SupplyRequestItem(request_id=9, product_id=19, requested_quantity=40, approved_quantity=0, fulfilled_quantity=0, unit_price_estimate_usd=38.00),

        # Req 10: Povidone Iodine 50 bottles
        SupplyRequestItem(request_id=10, product_id=22, requested_quantity=50, approved_quantity=0, fulfilled_quantity=0, unit_price_estimate_usd=5.80),
    ]
    db.add_all(req_items)
    db.flush()

    # 10. Supplier Responses (Demonstrates declared supply availability and lead times)
    responses = [
        # Supplier response to Req 1 (ZimPharma can provide 70 tins out of 100 requested Paracetamol -> leaves gap of 30)
        SupplierResponse(
            request_id=1,
            supplier_id=1,
            response_status="Partially Accepted",
            declared_available_quantity=70,
            estimated_lead_time_days=3,
            supplier_notes="Harare central depot has 70 tins available immediately; secondary batch arriving next week.",
            responded_at=now - datetime.timedelta(days=1),
        ),
        # Supplier response to Req 3 (Mashonaland Oxygen can supply 30 cylinders out of 50 -> leaves gap of 20)
        SupplierResponse(
            request_id=3,
            supplier_id=4,
            response_status="Partially Accepted",
            declared_available_quantity=30,
            estimated_lead_time_days=1,
            supplier_notes="Can dispatch 30 refills within 24 hours. Balance subject to factory cylinder turnover.",
            responded_at=now - datetime.timedelta(days=2),
        ),
        # Supplier response to Req 4 (Chitungwiza supplies fulfilled 40 units)
        SupplierResponse(
            request_id=4,
            supplier_id=2,
            response_status="Accepted",
            declared_available_quantity=100,
            estimated_lead_time_days=2,
            supplier_notes="First consignment of 40 delivered; balance scheduled for Tuesday.",
            responded_at=now - datetime.timedelta(days=5),
        ),
    ]
    db.add_all(responses)
    db.flush()

    # 11. Sponsor Commitments (Demonstrates linking sponsors to supply requests without fake money transfers)
    commitments = [
        # AHRI sponsors Req 1 Paracetamol deficit
        SponsorCommitment(
            request_id=1,
            sponsor_id=1,
            commitment_type="Partial Financial",
            committed_amount_usd=500.0,
            notes="Fictional emergency grant committed toward closing the Paracetamol procurement gap for Harare Referral.",
            status="Pledged",
            created_at=now - datetime.timedelta(hours=20),
        ),
        # GHPT sponsors Req 3 Oxygen Cylinders
        SponsorCommitment(
            request_id=3,
            sponsor_id=2,
            commitment_type="Full Sponsorship",
            committed_amount_usd=1250.0,
            notes="Full sponsorship commitment for emergency oxygen cylinders to Bulawayo District Hospital.",
            status="Approved",
            created_at=now - datetime.timedelta(days=1),
        ),
        # SAMRF sponsors Req 4 Syringes in-kind
        SponsorCommitment(
            request_id=4,
            sponsor_id=3,
            commitment_type="In-Kind Medical Supply",
            committed_amount_usd=400.0,
            notes="Committed delivery of 50 boxes sterile consumables from partner humanitarian reserve.",
            status="Stock In Transit",
            created_at=now - datetime.timedelta(days=3),
        ),
    ]
    db.add_all(commitments)
    db.flush()

    # 12. Initial Activity Logs
    logs = [
        ActivityLog(
            user_id=1, user_role="admin", user_name="Kudzai Gumbo",
            action_type="SYSTEM_INITIALIZATION", entity_type="System", entity_id="ALL",
            details="System seed completed with 4 hospitals, 6 suppliers, 4 sponsors, and 24 essential medical supplies.",
            timestamp=now - datetime.timedelta(days=7)
        ),
        ActivityLog(
            user_id=2, user_role="hospital_staff", user_name="Dr. Farai Muringani",
            action_type="REQUEST_CREATED", entity_type="SupplyRequest", entity_id="REQ-HCRH-2026-001",
            details="Created Critical Emergency supply request for Paracetamol 500mg and Ceftriaxone 1g.",
            timestamp=now - datetime.timedelta(days=2)
        ),
        ActivityLog(
            user_id=6, user_role="supplier", user_name="Blessing Moyo",
            action_type="SUPPLIER_RESPONSE", entity_type="SupplyRequest", entity_id="REQ-HCRH-2026-001",
            details="ZimPharma declared availability for 70 tins with 3-day estimated lead time.",
            timestamp=now - datetime.timedelta(days=1)
        ),
        ActivityLog(
            user_id=8, user_role="sponsor", user_name="Dr. Amanda Sithole",
            action_type="SPONSOR_COMMITMENT", entity_type="SupplyRequest", entity_id="REQ-HCRH-2026-001",
            details="AHRI committed $500.00 Partial Financial sponsorship to support Paracetamol supply gap.",
            timestamp=now - datetime.timedelta(hours=20)
        ),
    ]
    db.add_all(logs)
    db.commit()

    # 13. Generate Initial Analytics Alerts from seed inventory and requests
    recalculate_all_inventory_alerts(db)
    recalculate_supply_gap_alerts(db, 1)
    recalculate_supply_gap_alerts(db, 3)

    print("MediStockIQ demonstration database initialized and alerts computed successfully.")

if __name__ == "__main__":
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
