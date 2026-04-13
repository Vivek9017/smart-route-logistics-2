"""
📍 Tracking Routes — Live delivery tracking endpoints.
Connects the Monitoring Agent with WebSocket support.
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.database.database import get_db
from backend.database.models import DeliveryJob

router = APIRouter(prefix="/api", tags=["Tracking"])

# The monitoring agent instance will be set from main.py
monitoring_agent = None


def set_monitoring_agent(agent):
    """Set the shared monitoring agent instance."""
    global monitoring_agent
    monitoring_agent = agent


# Temporary memory for dynamic backhaul locations
TEMP_LOCATIONS = {}

@router.post("/tracking/start/{job_id}")
async def start_tracking(job_id: int, db: Session = Depends(get_db)):
    """
    Start live tracking simulation for a delivery job.
    The vehicle will begin moving along the optimized route.
    Connect to WebSocket at /ws/tracking/{job_id} for real-time updates.
    """
    if not monitoring_agent:
        raise HTTPException(status_code=500, detail="Monitoring agent not initialized")

    # Get job with stops
    job = db.query(DeliveryJob).filter(DeliveryJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    if not job.stops:
        raise HTTPException(status_code=400, detail="Job has no route stops")

    # Update job status
    job.status = "in_progress"
    db.commit()

    # Prepare stops for monitoring
    stops = []
    for stop in job.stops:
        stops.append({
            "location_name": stop.location_name,
            "latitude": stop.latitude,
            "longitude": stop.longitude,
            "sequence": stop.sequence,
            "time_from_prev": stop.time_from_prev_min,
            "distance_from_prev": stop.distance_from_prev_km,
        })

    pending_locations = []
    
    # Always generate a dynamic route offer in Pune for testing
    import random
    
    pune_places = [
            {"name": "Viman Nagar Commercial", "lat": 18.5665, "lon": 73.9122},
            {"name": "Koregaon Park Residential", "lat": 18.5362, "lon": 73.8939},
            {"name": "Hinjewadi IT Park", "lat": 18.5913, "lon": 73.7389},
            {"name": "Kothrud Depot", "lat": 18.5074, "lon": 73.8077},
            {"name": "Magarpatta City", "lat": 18.5124, "lon": 73.9260},
            {"name": "Shivajinagar Station Area", "lat": 18.5314, "lon": 73.8446},
            {"name": "Baner Tech Hub", "lat": 18.5590, "lon": 73.7868}
        ]
    place = random.choice(pune_places)
    dyn_id = -random.randint(1000, 9999)
    
    surprise_loc = {
        "id": dyn_id,
        "name": place["name"],
        "latitude": place["lat"],
        "longitude": place["lon"],
        "demand_kg": round(random.uniform(5, 15), 1),
        "address": "Pune, Maharashtra"
    }
    TEMP_LOCATIONS[dyn_id] = surprise_loc
    pending_locations.append(surprise_loc)

    # Start tracking in background (non-blocking)
    import asyncio
    asyncio.create_task(
        monitoring_agent.start_tracking(
            job_id=job.id,
            stops=stops,
            total_time_min=job.total_time_min,
            pending_locations=pending_locations,
        )
    )

    return {
        "message": f"Tracking started for Job #{job_id}",
        "job_id": job_id,
        "websocket_url": f"/ws/tracking/{job_id}",
        "total_stops": len(stops),
        "estimated_time": job.total_time_min,
    }


@router.get("/tracking/status/{job_id}")
async def get_tracking_status(job_id: int):
    """Get current tracking status for a delivery job."""
    if not monitoring_agent:
        raise HTTPException(status_code=500, detail="Monitoring agent not initialized")

    status = monitoring_agent.get_status(job_id)
    if not status:
        raise HTTPException(status_code=404, detail="No active tracking for this job")

    return status


@router.post("/tracking/stop/{job_id}")
async def stop_tracking(job_id: int, db: Session = Depends(get_db)):
    """Stop tracking simulation for a delivery job."""
    if not monitoring_agent:
        raise HTTPException(status_code=500, detail="Monitoring agent not initialized")

    monitoring_agent.stop_tracking(job_id)

    # Update job status
    job = db.query(DeliveryJob).filter(DeliveryJob.id == job_id).first()
    if job:
        job.status = "cancelled"
        db.commit()

    return {"message": f"Tracking stopped for Job #{job_id}"}


from pydantic import BaseModel
from typing import List

class PromptResponse(BaseModel):
    accepted: bool
    location_ids: List[int] = []

@router.post("/tracking/response/{job_id}")
async def handle_prompt_response(job_id: int, response: PromptResponse, db: Session = Depends(get_db)):
    """Handle the user's response to an opportunistic delivery prompt."""
    if not monitoring_agent:
        raise HTTPException(status_code=500, detail="Monitoring agent not initialized")
        
    status = monitoring_agent.get_status(job_id)
    if not status or not status.get("awaiting_prompt_response"):
        return {"message": "Job is not waiting for a response"}

    if not response.accepted or not response.location_ids:
        # User rejected, just resume normal routing back to warehouse
        monitoring_agent.resume(job_id)
        return {"message": "Rejected, resuming original route"}
        
    # User accepted new deliveries! We need to route from current location -> new locs -> warehouse
    from backend.database.models import DeliveryLocation, Warehouse
    
    warehouse = db.query(Warehouse).first()
    
    new_locs = []
    db_ids = [lid for lid in response.location_ids if lid > 0]
    mem_ids = [lid for lid in response.location_ids if lid < 0]
    
    if db_ids:
        db_items = db.query(DeliveryLocation).filter(DeliveryLocation.id.in_(db_ids)).all()
        for item in db_items:
            new_locs.append(item.to_dict())
            
    for mid in mem_ids:
        if mid in TEMP_LOCATIONS:
            new_locs.append(TEMP_LOCATIONS[mid])
            
    if not new_locs:
        # Failsafe
        monitoring_agent.resume(job_id)
        return {"message": "Locations not found"}
    
    # We build a mini-graph
    current_lat = status["current_lat"]
    current_lon = status["current_lon"]
    
    # Build list of points: Current -> New Locs -> Warehouse
    points = [
        {"name": "Current Location", "latitude": current_lat, "longitude": current_lon}
    ]
    for loc in new_locs:
        points.append(loc)
        
    points.append({"name": warehouse.name, "latitude": warehouse.latitude, "longitude": warehouse.longitude})
    
    from backend.utils.graph_builder import build_distance_matrix, build_graph
    dist_matrix, time_matrix = await build_distance_matrix(points)
    graph = build_graph(points, dist_matrix, time_matrix)
    
    # Run Greedy Nearest-Neighbor, ending securely at the warehouse
    from backend.agents.planner_agent import PlannerAgent
    planner = PlannerAgent(graph, depot_index=0)
    
    nearest_route = [0]
    visited = {0}
    current = 0
    warehouse_idx = len(points) - 1
    
    while len(visited) < len(points) - 1:
        nearest = None
        nearest_d = float("inf")
        for i in range(1, len(points) - 1):
            if i not in visited:
                if graph.has_edge(current, i):
                    d = graph[current][i].get("distance", float("inf"))
                    if d < nearest_d:
                        nearest_d = d
                        nearest = i
        if nearest is None:
            # Add remaining nodes safely (shouldnt happen in fully connected graph)
            for i in range(1, len(points) - 1):
                if i not in visited:
                    nearest_route.append(i)
                    visited.add(i)
            break
        visited.add(nearest)
        nearest_route.append(nearest)
        current = nearest
        
    nearest_route.append(warehouse_idx)
    route_result = planner._build_result(nearest_route, "dynamic_append")
    
    # Build new stops (excluding index 0, which is "Current Location" and already in the main agent)
    new_stops = []
    
    # We skip [1:] because [0] is the current location which is already covered by slice in update_route
    for stop_data in route_result["stops"][1:]:
        new_stops.append({
            "location_name": stop_data["name"],
            "latitude": stop_data["latitude"],
            "longitude": stop_data["longitude"],
            "sequence": 0, 
            "time_from_prev": stop_data["time_from_prev"],
            "distance_from_prev": stop_data["distance_from_prev"],
        })
        
    monitoring_agent.update_route(job_id, new_stops)
    monitoring_agent.resume(job_id)
    
    return {"message": "Accepted, dynamic backhaul route updated & resumed"}


# ======== NEW BACKEND TRACKING SYSTEM ========
from pydantic import BaseModel

class TrackingPayload(BaseModel):
    driver: str
    lat: float
    lng: float
    speed: float = 0.0
    status: str = "Idle"

@router.post("/tracking/update")
async def update_tracking_location(payload: TrackingPayload, db: Session = Depends(get_db)):
    """Receives live GPS updates from Driver Dashboard and persists to SQLite."""
    from backend.database.models import TrackingLog
    
    log = TrackingLog(
        driver_name=payload.driver,
        latitude=payload.lat,
        longitude=payload.lng,
        speed=payload.speed,
        status=payload.status
    )
    db.add(log)
    db.commit()
    return {"status": "success", "message": "Location logged persistently."}

@router.get("/tracking/live")
async def get_live_tracking(db: Session = Depends(get_db)):
    """Returns the most recent GPS ping for every active driver."""
    from backend.database.models import TrackingLog
    from sqlalchemy import func
    
    # We want the latest log for each driver. 
    # To keep it standard SQL compatible (SQLite grouping), we'll do python-side filter for simplicity since data is small
    logs = db.query(TrackingLog).order_by(TrackingLog.timestamp.desc()).limit(1000).all()
    
    latest_by_driver = {}
    for log in logs:
        if log.driver_name not in latest_by_driver:
            latest_by_driver[log.driver_name] = log.to_dict()
            
    return list(latest_by_driver.values())

