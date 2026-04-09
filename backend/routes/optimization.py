"""
🧮 Optimization Routes — Route optimization endpoints.
Connects Planner Agent, Data Agent, and Decision Agent.
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime, timedelta

from backend.database.database import get_db
from backend.database.models import (
    DeliveryLocation, Vehicle, Warehouse, DeliveryJob, RouteStop
)
from backend.agents.planner_agent import PlannerAgent
from backend.agents.data_agent import DataAgent
from backend.agents.decision_agent import DecisionAgent
from backend.utils.graph_builder import (
    build_distance_matrix, build_graph, get_osrm_route_geometry
)
from backend.utils.cost_calculator import estimate_delivery_cost
from backend.utils.helpers import format_duration

router = APIRouter(prefix="/api", tags=["Optimization"])

# Shared agent instances
data_agent = DataAgent()
decision_agent = DecisionAgent()


class OptimizeRequest(BaseModel):
    """Request schema for route optimization."""
    vehicle_id: int
    location_ids: List[int] = Field(default=[], description="Specific location IDs to include. Empty = all locations.")
    target_location_id: Optional[int] = Field(default=None, description="Primary destination for dynamic backhaul routing")
    algorithm: str = Field(default="dijkstra", description="Algorithm: dijkstra, astar, vrp, or dynamic_backhaul")


class CompareRequest(BaseModel):
    """Request schema for comparing all algorithms."""
    vehicle_id: int
    location_ids: List[int] = Field(default=[])


@router.post("/optimize")
async def optimize_route(request: OptimizeRequest, db: Session = Depends(get_db)):
    """
    Optimize delivery route using the specified algorithm.
    
    Pipeline:
    1. Fetch warehouse + delivery locations from DB
    2. Build distance matrix (via OSRM)
    3. Run Planner Agent with chosen algorithm
    4. Fetch weather data via Data Agent
    5. Calculate costs and ETA
    6. Save job to database
    7. Return optimized route with map geometry
    """
    # Validate vehicle
    vehicle = db.query(Vehicle).filter(Vehicle.id == request.vehicle_id).first()
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found")

    # Get warehouse
    warehouse = db.query(Warehouse).first()
    if not warehouse:
        raise HTTPException(status_code=404, detail="No warehouse configured")

    # Get delivery locations
    if request.location_ids:
        locations_db = (
            db.query(DeliveryLocation)
            .filter(DeliveryLocation.id.in_(request.location_ids))
            .all()
        )
    else:
        locations_db = db.query(DeliveryLocation).all()

    if not locations_db:
        raise HTTPException(status_code=400, detail="No delivery locations found")

    # Build locations list (warehouse at index 0)
    locations = [
        {"name": warehouse.name, "latitude": warehouse.latitude, "longitude": warehouse.longitude}
    ]
    for loc in locations_db:
        locations.append(loc.to_dict())

    # Build distance matrix using OSRM real road distances
    dist_matrix, time_matrix = await build_distance_matrix(locations)

    # Build graph
    graph = build_graph(locations, dist_matrix, time_matrix)

    # Run Planner Agent
    planner = PlannerAgent(graph, depot_index=0)

    if request.algorithm == "astar":
        route_result = planner.solve_astar()
    elif request.algorithm == "vrp":
        demands = [0] + [loc.demand_kg for loc in locations_db]
        route_result = planner.solve_vrp(
            demands=demands,
            vehicle_capacity=vehicle.capacity_kg,
        )
    elif request.algorithm == "dynamic_backhaul" and request.target_location_id:
        # Find index of target
        target_idx = 1 # Fallback
        for idx, loc in enumerate(locations_db):
            if loc.id == request.target_location_id:
                target_idx = idx + 1 # +1 because warehouse is at index 0
                break
        route_result = planner.solve_dynamic_backhaul(target_idx=target_idx)
    else:
        route_result = planner.solve_dijkstra()

    # Fetch weather data
    weather_data = await data_agent.get_weather_for_locations(locations)

    # Calculate costs
    cost_details = estimate_delivery_cost(
        distance_km=route_result["total_distance_km"],
        time_min=route_result["total_time_min"],
        fuel_consumption_per_km=vehicle.fuel_consumption,
        weather_condition=weather_data[0]["condition"] if weather_data else "Clear",
    )

    # Get route geometry from OSRM for map visualization
    route_coords = [
        (locations[idx]["latitude"], locations[idx]["longitude"])
        for idx in route_result["route_order"]
    ]
    geometry = await get_osrm_route_geometry(route_coords)

    # Save job to database
    job = DeliveryJob(
        vehicle_id=vehicle.id,
        algorithm_used=request.algorithm,
        status="pending",
        total_distance_km=route_result["total_distance_km"],
        total_time_min=cost_details["adjusted_time_min"],
        fuel_cost_inr=cost_details["fuel_cost_inr"],
        weather_condition=cost_details["weather_condition"],
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    # Save route stops
    now = datetime.now()
    cumulative_time = 0.0
    for stop in route_result["stops"]:
        cumulative_time += stop.get("time_from_prev", 0)
        eta_time = now + timedelta(minutes=cumulative_time * cost_details["weather_penalty_factor"])

        loc_id = None
        if stop["node_index"] > 0 and stop["node_index"] <= len(locations_db):
            loc_id = locations_db[stop["node_index"] - 1].id

        route_stop = RouteStop(
            job_id=job.id,
            location_id=loc_id,
            location_name=stop["name"],
            latitude=stop["latitude"],
            longitude=stop["longitude"],
            sequence=stop["sequence"],
            distance_from_prev_km=stop["distance_from_prev"],
            time_from_prev_min=stop["time_from_prev"],
            arrival_eta=eta_time.strftime("%H:%M"),
        )
        db.add(route_stop)

    db.commit()

    return {
        "job_id": job.id,
        "algorithm": request.algorithm,
        "vehicle": vehicle.to_dict(),
        "route": route_result,
        "cost": cost_details,
        "weather": weather_data,
        "geometry": geometry,
        "eta_formatted": format_duration(cost_details["adjusted_time_min"]),
        "summary": {
            "total_stops": route_result["num_stops"],
            "total_distance_km": route_result["total_distance_km"],
            "total_time": format_duration(cost_details["adjusted_time_min"]),
            "fuel_cost_inr": cost_details["fuel_cost_inr"],
            "weather": cost_details["weather_condition"],
        },
    }


@router.post("/optimize/compare")
async def compare_algorithms(request: CompareRequest, db: Session = Depends(get_db)):
    """
    Compare all 3 algorithms (Dijkstra, A*, VRP) side-by-side.
    Returns ranked results using the Decision Agent.
    """
    vehicle = db.query(Vehicle).filter(Vehicle.id == request.vehicle_id).first()
    if not vehicle:
        raise HTTPException(status_code=404, detail="Vehicle not found")

    warehouse = db.query(Warehouse).first()
    if not warehouse:
        raise HTTPException(status_code=404, detail="No warehouse configured")

    if request.location_ids:
        locations_db = (
            db.query(DeliveryLocation)
            .filter(DeliveryLocation.id.in_(request.location_ids))
            .all()
        )
    else:
        locations_db = db.query(DeliveryLocation).all()

    if not locations_db:
        raise HTTPException(status_code=400, detail="No delivery locations found")

    # Build locations list
    locations = [
        {"name": warehouse.name, "latitude": warehouse.latitude, "longitude": warehouse.longitude}
    ]
    for loc in locations_db:
        locations.append(loc.to_dict())

    # Build distance matrix
    dist_matrix, time_matrix = await build_distance_matrix(locations)
    graph = build_graph(locations, dist_matrix, time_matrix)

    # Run all 3 algorithms
    planner = PlannerAgent(graph, depot_index=0)
    demands = [0] + [loc.demand_kg for loc in locations_db]

    routes = [
        planner.solve_dijkstra(),
        planner.solve_astar(),
        planner.solve_vrp(demands=demands, vehicle_capacity=vehicle.capacity_kg),
    ]

    # Fetch weather
    weather_data = await data_agent.get_weather_for_locations(locations)

    # Decision Agent evaluates and ranks
    decision = decision_agent.evaluate_routes(
        routes=routes,
        weather_data=weather_data,
        fuel_consumption=vehicle.fuel_consumption,
    )

    # Get geometries for each route
    for ranked in decision["rankings"]:
        route = ranked["route"]
        coords = [
            (locations[idx]["latitude"], locations[idx]["longitude"])
            for idx in route["route_order"]
        ]
        geometry = await get_osrm_route_geometry(coords)
        ranked["geometry"] = geometry

    return {
        "comparison": decision,
        "vehicle": vehicle.to_dict(),
        "weather": weather_data,
        "num_locations": len(locations) - 1,
    }


@router.get("/jobs")
def list_jobs(db: Session = Depends(get_db)):
    """List all delivery jobs."""
    jobs = db.query(DeliveryJob).order_by(DeliveryJob.created_at.desc()).limit(20).all()
    return {
        "count": len(jobs),
        "jobs": [job.to_dict() for job in jobs],
    }


@router.get("/jobs/{job_id}")
def get_job(job_id: int, db: Session = Depends(get_db)):
    """Get details of a specific delivery job."""
    job = db.query(DeliveryJob).filter(DeliveryJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return job.to_dict()
