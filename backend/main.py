import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from .database import engine, Base, SessionLocal
from .seed_data import seed_database
from .routers import (
    auth, hospitals, products, inventory, alerts,
    requests, suppliers, sponsors, analytics, logs, settings, export, transfers
)

SERVE_FRONTEND = os.getenv("SERVE_FRONTEND", "").lower() == "true"
FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"

# Initialize database schema
Base.metadata.create_all(bind=engine)

# Auto seed database on startup if empty
db = SessionLocal()
try:
    seed_database(db)
finally:
    db.close()

app = FastAPI(
    title="MediStockIQ API",
    description=(
        "Intelligent Medical Supply Coordination and Inventory Monitoring Platform. "
        "Demonstration Prototype for Zimbabwe Healthcare Supply Chain."
    ),
    version="1.0.0",
    telemetry={"tracing": False, "metrics": False, "logs": False},
)

# Enable CORS for the separate local development servers.
if not SERVE_FRONTEND:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

# Include Routers
app.include_router(auth.router)
app.include_router(hospitals.router)
app.include_router(products.router)
app.include_router(inventory.router)
app.include_router(alerts.router)
app.include_router(requests.router)
app.include_router(suppliers.router)
app.include_router(sponsors.router)
app.include_router(analytics.router)
app.include_router(logs.router)
app.include_router(settings.router)
app.include_router(export.router)
app.include_router(transfers.router)

@app.get("/")
def root():
    if SERVE_FRONTEND:
        return FileResponse(FRONTEND_DIST / "index.html")

    return {
        "platform": "MediStockIQ",
        "description": "Intelligent Medical Supply Coordination and Inventory Monitoring Platform",
        "disclaimer": (
            "MediStockIQ is a demonstration prototype designed to support medical supply coordination "
            "and inventory visibility. All data is fictional. Alerts and recommendations are system-generated "
            "estimates and must be verified by authorised personnel. This prototype does not replace "
            "existing hospital systems or Zimbabwe's established medical supply infrastructure."
        ),
        "status": "operational",
        "version": "1.0.0"
    }

@app.get("/api/health")
def health_check():
    return {"status": "healthy"}


if SERVE_FRONTEND:
    app.mount("/", StaticFiles(directory=FRONTEND_DIST, html=True), name="frontend")
