"""
🌤️ Weather Routes — Weather data endpoints.
Uses the Data Agent to fetch weather conditions.
"""
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from typing import List

from backend.database.database import get_db
from backend.database.models import DeliveryLocation, Warehouse
from backend.agents.data_agent import DataAgent
from backend.config import WEATHER_PENALTIES

router = APIRouter(prefix="/api", tags=["Weather"])

# Shared data agent instance
data_agent = DataAgent()


@router.get("/weather/{lat}/{lon}")
async def get_weather(lat: float, lon: float):
    """
    Get current weather for specific coordinates.
    
    Args:
        lat: Latitude (-90 to 90)
        lon: Longitude (-180 to 180)
    """
    weather = await data_agent.get_weather(lat, lon)
    penalty = WEATHER_PENALTIES.get(weather["condition"], 1.0)

    return {
        **weather,
        "time_penalty_factor": penalty,
        "time_penalty_pct": int((penalty - 1.0) * 100),
    }


@router.get("/weather/route-check")
async def check_route_weather(db: Session = Depends(get_db)):
    """
    Check weather conditions for the warehouse and all delivery locations.
    Useful for pre-route planning.
    """
    # Get all locations
    warehouse = db.query(Warehouse).first()
    locations = db.query(DeliveryLocation).all()

    all_locations = []
    if warehouse:
        all_locations.append({
            "name": warehouse.name,
            "latitude": warehouse.latitude,
            "longitude": warehouse.longitude,
            "type": "warehouse",
        })

    for loc in locations:
        all_locations.append({
            "name": loc.name,
            "latitude": loc.latitude,
            "longitude": loc.longitude,
            "type": "delivery",
        })

    # Fetch weather for all
    weather_results = await data_agent.get_weather_for_locations(all_locations)

    # Add type info and penalty
    for i, wr in enumerate(weather_results):
        wr["location_type"] = all_locations[i]["type"]
        penalty = WEATHER_PENALTIES.get(wr["condition"], 1.0)
        wr["time_penalty_factor"] = penalty

    # Overall route assessment
    has_adverse = any(w.get("is_adverse", False) for w in weather_results)
    worst_condition = max(
        weather_results,
        key=lambda w: WEATHER_PENALTIES.get(w["condition"], 1.0),
    )

    return {
        "locations": weather_results,
        "route_assessment": {
            "has_adverse_weather": has_adverse,
            "worst_condition": worst_condition["condition"],
            "recommendation": (
                "⚠️ Adverse weather detected. Routes will include weather delay penalties."
                if has_adverse
                else "✅ Weather conditions are favorable for deliveries."
            ),
        },
    }
