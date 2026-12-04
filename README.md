# MediStockIQ: Intelligent Medical Supply Coordination & Inventory Monitoring Platform

> **Demonstration Disclaimer:**
> "MediStockIQ is a demonstration prototype designed to support medical supply coordination and inventory visibility. All data is fictional. Alerts and recommendations are system-generated estimates and must be verified by authorised personnel. This prototype does not replace existing hospital systems or Zimbabwe's established medical supply infrastructure."

---

## 1. Project Overview

**MediStockIQ** is a modern, responsive web application and decision-support prototype built around the healthcare supply chain in Zimbabwe. It demonstrates how healthcare institutions, pharmaceutical suppliers, and international sponsors can coordinate medical supplies, monitor inventory levels in real-time, identify potential shortages, detect stock approaching expiry, and resolve gaps between medical supply and demand.

### Critical Design Decision: Complementing Existing Systems
MediStockIQ is engineered as a **supplementary platform that complements existing hospital information systems and Zimbabwe's established medical supply infrastructure**. 
* It does **NOT** present itself as a replacement for national procurement agencies (such as NatPharm), hospital systems, or statutory regulatory frameworks.
* It uses **100% fictional demonstration data** for healthcare facilities, pharmaceutical distributors, donor programs, and transactional records.
* It strictly keeps **humans responsible for reviewing and approving all procurement decisions and stock transfers**.
* Sponsor commitments and supplier declarations are kept strictly separate from actual inventory balances. **Inventory only increases when an authorized user physically confirms the receipt of medical stock.**

---

## 2. System Architecture

MediStockIQ is designed with a decoupled client-server architecture:
* **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Lucide React icons, and Recharts interactive charting.
* **Backend:** Python 3.14 with FastAPI REST API, Pydantic data validation, SQLAlchemy ORM, and Role-Based Access Control (RBAC).
* **Database:** SQLite relational store with foreign key constraints, tracking hospitals, products, multi-batch inventory, stock movements, requisitions, supplier responses, and audit logs.
* **Analytical Detection Engine:** Real-time rule evaluation running deterministic mathematical shortage, expiry, and supply-gap calculations.

```mermaid
graph TD
    subgraph Frontend ["Frontend (React 19 + TypeScript + Vite + Tailwind CSS)"]
        UI["Modern Responsive UI"]
        AuthCtx["Auth Context & Demo Switcher"]
        Pages["10 Application Views<br/>(Dashboard, Inventory, Alerts, Expiry, Requests, Suppliers, Sponsors, Analytics, Logs, Settings)"]
        Recharts["Recharts Visualizations & CSV Export"]
    end

    subgraph Backend ["Backend (FastAPI REST API)"]
        API["FastAPI Routers (/api/*)"]
        AuthEngine["Token Auth & RBAC Security Layer"]
        RuleEngine["Explainable Analytics & Shortage Detection Engine<br/>(Rules 1 - 7)"]
        CSVExport["CSV Export Services"]
    end

    subgraph Storage ["Persistent Storage (SQLite)"]
        DB[(medistockiq.db)]
        HospTable["Hospitals, Suppliers, Sponsors"]
        ProdTable["Products, Inventory, Batches"]
        ReqTable["Supply Requests, Responses, Commitments"]
        AuditTable["Stock Movements & Activity Logs"]
    end

    UI --> AuthCtx
    AuthCtx --> Pages
    Pages --> Recharts
    Pages --> API
    API --> AuthEngine
    API --> RuleEngine
    API --> CSVExport
    RuleEngine --> DB
    API --> DB
    DB --> HospTable
    DB --> ProdTable
    DB --> ReqTable
    DB --> AuditTable
```

---

## 3. Relational Database Schema

```mermaid
erDiagram
    HOSPITALS ||--o{ INVENTORY : "holds stock"
    HOSPITALS ||--o{ SUPPLY_REQUESTS : "submits requisitions"
    HOSPITALS ||--o{ STOCK_MOVEMENTS : "records movements"
    HOSPITALS ||--o{ ALERTS : "receives alerts"

    PRODUCTS ||--o{ INVENTORY : "catalogued in"
    PRODUCTS ||--o{ SUPPLY_REQUEST_ITEMS : "ordered in"
    PRODUCTS ||--o{ ALERTS : "monitored by"

    INVENTORY ||--o{ INVENTORY_BATCHES : "tracked in batches"
    INVENTORY_BATCHES ||--o{ STOCK_MOVEMENTS : "audit history"

    SUPPLY_REQUESTS ||--o{ SUPPLY_REQUEST_ITEMS : "contains items"
    SUPPLY_REQUESTS ||--o{ SUPPLIER_RESPONSES : "supplier quotes"
    SUPPLY_REQUESTS ||--o{ SPONSOR_COMMITMENTS : "donor pledges"

    SUPPLIERS ||--o{ SUPPLIER_RESPONSES : "declares availability"
    SPONSORS ||--o{ SPONSOR_COMMITMENTS : "commits support"

    USERS ||--o{ ACTIVITY_LOGS : "performed by"
    USERS ||--o{ STOCK_MOVEMENTS : "verified by"

    HOSPITALS {
        int id PK
        string code
        string name
        string province
        string district
        string facility_type
        int bed_capacity
        boolean is_fictional
    }

    PRODUCTS {
        int id PK
        string code
        string name
        string generic_name
        string category
        string dosage_form
        string unit_of_measure
        int default_min_threshold
        int target_stock_level
        float unit_price_estimate_usd
    }

    INVENTORY {
        int id PK
        int hospital_id FK
        int product_id FK
        int current_usable_stock
        int total_physical_stock
        int min_stock_threshold
        int target_stock_level
        float avg_daily_consumption
        datetime last_updated
    }

    INVENTORY_BATCHES {
        int id PK
        int inventory_id FK
        string batch_number
        int quantity
        datetime expiry_date
        string status
        string storage_location
    }

    SUPPLY_REQUESTS {
        int id PK
        string request_number
        int hospital_id FK
        string status
        string priority
        string reason
        float estimated_cost_usd
        datetime created_at
    }
```

---

## 4. Intelligent Shortage & Expiry Detection Engine (Rules 1 - 7)

MediStockIQ does not display static or hardcoded cards. All shortage, expiry, and supply-gap alerts are computed mathematically by `backend/analytics_engine.py` on live inventory data:

### RULE 1: Critical Shortage
* **Stockout:** $\text{Usable Stock} = 0$. Severe alert (`CRITICAL_STOCKOUT`) indicating immediate clinical risk.
* **Below Safety Threshold:** $0 < \text{Usable Stock} \le \text{Minimum Stock Threshold}$. Urgent alert (`CRITICAL_BELOW_THRESHOLD`) warning that safety buffers are depleted.

### RULE 2: Low Stock Warning
* When $\text{Usable Stock} > \text{Minimum Stock Threshold}$, but projected daily burn will breach the minimum threshold within the configurable warning period (default 14 days):
  $$\text{Usable Stock} - (\text{Average Daily Consumption} \times \text{Warning Days}) \le \text{Minimum Stock Threshold}$$
* Alert: `LOW_STOCK_WARNING` (High Severity).

### RULE 3: Estimated Days of Cover
* Formula:
  $$\text{Days of Cover} = \frac{\text{Current Usable Stock}}{\text{Average Daily Consumption}}$$
* If daily consumption is zero or unavailable, the system displays `"Insufficient consumption data"` rather than inventing an inaccurate metric.

### RULE 4: Recommended Reorder Quantity
* Suggests replenishment quantity required to restore the authorized target reserve buffer:
  $$\text{Suggested Reorder Quantity} = \max(0, \, \text{Target Stock Level} - \text{Current Usable Stock})$$
* Clearly labeled as a **system-generated recommendation**, not an approved purchase order.

### RULE 5: Batch Expiry Risk & Wastage Quarantine
* **Expired Batches:** If $\text{Expiry Date} < \text{Today}$, the batch is quarantined, status set to `expired`, and its quantity is **strictly subtracted from usable stock**.
* **Expiring $\le$ 30 Days:** Flagged as urgent (`EXPIRING_30_DAYS`) to enforce First-Expired, First-Out (FEFO) dispensing.
* **Expiring $\le$ 60 Days / 90 Days:** Flagged for monitoring and inter-facility transfer feasibility.
* **Inter-Hospital Transfers:** When stock of an essential product expires within 60 days at Hospital A while Hospital B has a critical shortage or stockout of the exact same product, the engine recommends an inter-hospital transfer to prevent wastage.

### RULE 6: Potential Supply Gap
* Compares total hospital requisitioned quantities with declared available supplier quantities:
  $$\text{Potential Supply Gap} = \max(0, \, \text{Requested Quantity} - \text{Declared Available Supply})$$
* Alerts stakeholders to procurement deficits requiring alternative distributors or donor funding.

### RULE 7: Projected Stockout Date
* Estimates calendar date when inventory will reach zero if consumption rate persists:
  $$\text{Estimated Days Until Stockout} = \frac{\text{Current Usable Stock}}{\text{Average Daily Consumption}}$$
  $$\text{Projected Stockout Date} = \text{Today} + \text{Estimated Days Until Stockout}$$
* Calculated only when positive consumption history exists.

---

## 5. Stakeholder Roles & Demonstration Accounts

All demo accounts use the standard development password: **`demo123`**. The application includes a **1-Click Persona Switcher** on both the login screen and the persistent top navigation bar.

| Role | Username | Password | Fictional Stakeholder Organization | Primary Responsibilities |
|---|---|---|---|---|
| **Administrator** | `admin` | `demo123` | System Administrator / Oversight | Full access to all 4 hospitals, threshold configuration, demo data reset, audit trail |
| **Hospital Staff** | `harare.staff` | `demo123` | Harare Central Referral Teaching Hospital | Manage facility inventory, record receipts/issues, submit emergency requisitions, confirm delivery |
| **Hospital Staff** | `bulawayo.staff` | `demo123` | Bulawayo Metropolitan District Hospital | Local district stock monitoring, oxygen reserves, consumable dispensing |
| **Medical Supplier** | `zimpharma` | `demo123` | ZimPharma Logistics Ltd | Review incoming hospital requests, declare availability and delivery lead times |
| **Medical Supplier** | `chitungwiza` | `demo123` | Chitungwiza Medical Supplies Co. | PPE & consumable catalog, update lead time and declared availability |
| **Sponsor / Donor** | `sponsor.resilience`| `demo123` | African Healthcare Resilience Initiative (AHRI) | Review cross-hospital supply deficits, view unfunded gaps, pledge financial/in-kind support |

---

## 6. Installation & Startup Instructions

### Prerequisites
* **Python:** 3.10+ (tested on Python 3.14)
* **Node.js:** v18+ (tested on Node v24)
* **npm:** v9+

### Step 1: Clone or Navigate to the Project Root
```bash
cd medistockIQ
```

### Step 2: Set up the Python Backend
1. Create and activate a Python virtual environment:
   ```bash
   # Windows PowerShell
   python -m venv venv
   .\venv\Scripts\Activate.ps1

   # Linux / macOS
   python3 -m venv venv
   source venv/bin/activate
   ```

2. Install backend dependencies:
   ```bash
   python -m pip install -r requirements-dev.txt
   ```

3. Seed the demonstration database:
   ```bash
   python -m backend.seed_data
   ```

4. Start the FastAPI backend server:
   ```bash
   python -m uvicorn backend.main:app --host 0.0.0.0 --port 8000 --reload
   ```
   * The API server will be live at `http://localhost:8000`.
   * Interactive API documentation is accessible at `http://localhost:8000/docs`.

### Step 3: Set up the React Frontend
1. In a new terminal, navigate to the `frontend` folder:
   ```bash
   cd frontend
   ```

2. Install npm dependencies:
   ```bash
   # Windows PowerShell
   cmd /c npm install

   # Linux / macOS
   npm install
   ```

3. Start the Vite development server:
   ```bash
   cmd /c npm run dev
   # or
   npm run dev
   ```
   * Open your web browser at **`http://localhost:5173`** (or the port displayed in the console).

### Configuring a deployed frontend
During local development, the frontend uses `http://localhost:8000` for the API. Production builds use the same origin by default, so the combined Render deployment does not need `VITE_API_BASE_URL`. For a separately hosted frontend, set it to the public API origin before building. See `frontend/.env.example`; Vite embeds this value in the browser bundle, so do not put secrets in it.

### Deploying a public demonstration
The root `render.yaml` and `Dockerfile` configure a single Render web service that builds the frontend and serves it from FastAPI. Connect the repository to Render and create a Blueprint from `render.yaml`; Render assigns a provider URL under `onrender.com` if the chosen service name is available. The free service can sleep when idle, and its filesystem is temporary, so database changes can be lost after restarts or redeploys. This remains a fictional-data demonstration and must not be used for real patient, hospital, or confidential information.

The deployment generates `MEDISTOCKIQ_SECRET_KEY` through Render. `MEDISTOCKIQ_DB_PATH` can point SQLite to another location when running somewhere with persistent storage. The default local key is only for local demonstration use; public mode refuses to start without the generated secret.

---

## 7. Running the Automated Test Suite

A complete automated test suite validates the core workflows, including stock receipts, issues, prevention of negative inventory balances, exclusion of expired batches, and the separation of sponsor commitments from stock balances:

```bash
# In the project root (with venv activated):
python -m pytest backend/tests -v
```

All 11 test cases will pass with exit code 0.

To run the live End-to-End user journey test against the running server:
```bash
python backend/tests/test_e2e_journey.py
```

---

## 8. Current Prototype Limitations & Future Improvements

### Current Limitations
1. **Fictional Data Only:** The system intentionally runs on fictional healthcare facilities, suppliers, and consumption figures to protect institutional confidentiality during demonstration.
2. **Simplified Local Auth:** Uses token headers with deterministic hashing tailored for seamless demonstration and evaluation rather than an external OAuth2/OIDC SSO provider.
3. **No Direct Financial Integration:** In accordance with safety constraints, the platform deliberately excludes live banking, RTGS, or mobile money APIs; donor pledges remain commitments until verified receipt.

### Future Roadmap for Pilot Deployments
1. **Interoperability Standards (FHIR / HL7):** Integration with national health management information systems (DHIS2, OpenMRS) through HL7 FHIR-compliant medical supply endpoints.
2. **Automated GS1 Barcode Scanning:** Mobile camera scanning of DataMatrix/GS1 barcodes on medicine boxes to accelerate physical stock audits and automated batch registration.
3. **Machine Learning Burn Rate Forecasting:** Enhancing simple moving average consumption estimates with seasonal epidemiological forecasting (e.g., malaria medication surges during rainy seasons).
4. **Offline-First Synchronization:** Service worker caching and local indexedDB synchronization for rural district clinics operating with intermittent electrical and internet connectivity.
