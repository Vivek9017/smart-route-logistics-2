"""
🚀 Smart Route Logistics — Main FastAPI Application

Entry point for the backend server.
Mounts all routers, initializes database, and sets up WebSocket.
"""
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
import os

from backend.database.database import init_db
from backend.database.seed_data import seed_database
from backend.routes import delivery, optimization, tracking, weather, auth, assignments
from backend.agents.monitoring_agent import MonitoringAgent

# --- Initialize FastAPI App ---
app = FastAPI(
    title="🚀 Smart Route Logistics",
    description="Intelligent logistics system with Agentic AI for route optimization",
    version="1.0.0",
)

# --- CORS Middleware (allow frontend to connect) ---
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- Initialize Agents ---
monitoring_agent = MonitoringAgent()
tracking.set_monitoring_agent(monitoring_agent)

# --- Mount Routers ---
app.include_router(delivery.router)
app.include_router(optimization.router)
app.include_router(tracking.router)
app.include_router(weather.router)
app.include_router(auth.router)
app.include_router(assignments.router)

# --- Serve Frontend Static Files ---
frontend_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), "frontend")
if os.path.exists(frontend_dir):
    app.mount("/static", StaticFiles(directory=frontend_dir), name="static")


# --- Startup Event ---
@app.on_event("startup")
async def startup_event():
    """Initialize database and seed data on startup."""
    print("\nStarting Smart Route Logistics Server...")
    print("=" * 50)
    init_db()
    seed_database()
    print("=" * 50)
    print("Server ready! Open http://localhost:8000 in your browser")
    print("API Docs: http://localhost:8000/docs")
    print("=" * 50 + "\n")


# --- WebSocket Endpoint for Live Tracking ---
@app.websocket("/ws/tracking/{job_id}")
async def websocket_tracking(websocket: WebSocket, job_id: int):
    """
    WebSocket endpoint for real-time delivery tracking.
    
    Connect to this endpoint to receive live position updates:
    - position_update: Vehicle moved
    - stop_arrival: Vehicle arrived at delivery stop
    - delay_alert: Delay detected
    - delivery_complete: All deliveries finished
    """
    await websocket.accept()
    monitoring_agent.add_websocket(job_id, websocket)

    try:
        # Keep connection alive and listen for client messages
        while True:
            data = await websocket.receive_text()
            # Client can send "ping" to keep alive
            if data == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        monitoring_agent.remove_websocket(job_id, websocket)
    except Exception:
        monitoring_agent.remove_websocket(job_id, websocket)


# --- Serve Frontend ---
@app.get("/")
@app.get("/login.html")
async def serve_frontend():
    """Serve the login page by default."""
    login_path = os.path.join(frontend_dir, "login.html")
    if os.path.exists(login_path):
        return FileResponse(login_path)
    return {
        "message": "Smart Route Logistics API",
        "docs": "/docs",
        "version": "1.0.0",
    }


@app.get("/driver.html")
async def serve_driver():
    path = os.path.join(frontend_dir, "driver.html")
    if os.path.exists(path):
        return FileResponse(path)
    raise HTTPException(status_code=404, detail="Not Found")


@app.get("/manager.html")
async def serve_manager():
    path = os.path.join(frontend_dir, "manager.html")
    if os.path.exists(path):
        return FileResponse(path)
    raise HTTPException(status_code=404, detail="Not Found")


@app.get("/index.html")
async def serve_index():
    path = os.path.join(frontend_dir, "index.html")
    if os.path.exists(path):
        return FileResponse(path)
    raise HTTPException(status_code=404, detail="Not Found")


# --- Health Check ---
@app.get("/health")
async def health_check():
    """API health check endpoint."""
    return {"status": "healthy", "service": "Smart Route Logistics"}
