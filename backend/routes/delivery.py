"""
📦 Delivery Routes — CRUD endpoints for deliveries, vehicles, and warehouse.
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field
from typing import Optional
from backend.database.database import get_db
from backend.database.models import DeliveryLocation, Vehicle, Warehouse

router = APIRouter(prefix="/api", tags=["Deliveries"])


# --- Pydantic Schemas ---

class DeliveryCreate(BaseModel):
    """Schema for creating a new delivery location."""
    name: str = Field(..., min_length=1, max_length=200)
    address: str = ""
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    priority: str = "medium"  # high, medium, low
    time_window_start: str = "08:00"
    time_window_end: str = "18:00"
    demand_kg: float = Field(default=10.0, ge=0)


class VehicleCreate(BaseModel):
    """Schema for creating a new vehicle."""
    name: str = Field(..., min_length=1, max_length=200)
    capacity_kg: float = Field(..., gt=0)
    fuel_consumption: float = Field(..., gt=0)  # Liters per km
    max_speed_kmh: float = Field(default=60.0, gt=0)


class DeliveryUpdate(BaseModel):
    """Schema for updating a delivery location."""
    name: Optional[str] = None
    address: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    priority: Optional[str] = None
    time_window_start: Optional[str] = None
    time_window_end: Optional[str] = None
    demand_kg: Optional[float] = None


# --- Endpoints ---

@router.get("/deliveries")
def list_deliveries(db: Session = Depends(get_db)):
    """Get all delivery locations."""
    locations = db.query(DeliveryLocation).all()
    return {
        "count": len(locations),
        "deliveries": [loc.to_dict() for loc in locations],
    }


@router.get("/deliveries/{delivery_id}")
def get_delivery(delivery_id: int, db: Session = Depends(get_db)):
    """Get a specific delivery location by ID."""
    location = db.query(DeliveryLocation).filter(DeliveryLocation.id == delivery_id).first()
    if not location:
        raise HTTPException(status_code=404, detail="Delivery location not found")
    return location.to_dict()


@router.post("/deliveries", status_code=201)
def create_delivery(delivery: DeliveryCreate, db: Session = Depends(get_db)):
    """Create a new delivery location."""
    new_location = DeliveryLocation(
        name=delivery.name,
        address=delivery.address,
        latitude=delivery.latitude,
        longitude=delivery.longitude,
        priority=delivery.priority,
        time_window_start=delivery.time_window_start,
        time_window_end=delivery.time_window_end,
        demand_kg=delivery.demand_kg,
    )
    db.add(new_location)
    db.commit()
    db.refresh(new_location)
    return {
        "message": "Delivery location created successfully",
        "delivery": new_location.to_dict(),
    }


@router.put("/deliveries/{delivery_id}")
def update_delivery(
    delivery_id: int,
    delivery: DeliveryUpdate,
    db: Session = Depends(get_db),
):
    """Update an existing delivery location."""
    location = db.query(DeliveryLocation).filter(DeliveryLocation.id == delivery_id).first()
    if not location:
        raise HTTPException(status_code=404, detail="Delivery location not found")

    update_data = delivery.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(location, key, value)

    db.commit()
    db.refresh(location)
    return {
        "message": "Delivery location updated",
        "delivery": location.to_dict(),
    }


@router.delete("/deliveries/{delivery_id}")
def delete_delivery(delivery_id: int, db: Session = Depends(get_db)):
    """Delete a delivery location."""
    location = db.query(DeliveryLocation).filter(DeliveryLocation.id == delivery_id).first()
    if not location:
        raise HTTPException(status_code=404, detail="Delivery location not found")

    db.delete(location)
    db.commit()
    return {"message": f"Delivery location '{location.name}' deleted"}


# --- Vehicles ---

@router.get("/vehicles")
def list_vehicles(db: Session = Depends(get_db)):
    """Get all available vehicles."""
    vehicles = db.query(Vehicle).all()
    return {
        "count": len(vehicles),
        "vehicles": [v.to_dict() for v in vehicles],
    }


@router.post("/vehicles", status_code=201)
def create_vehicle(vehicle: VehicleCreate, db: Session = Depends(get_db)):
    """Add a new vehicle to the fleet."""
    new_vehicle = Vehicle(
        name=vehicle.name,
        capacity_kg=vehicle.capacity_kg,
        fuel_consumption=vehicle.fuel_consumption,
        max_speed_kmh=vehicle.max_speed_kmh,
    )
    db.add(new_vehicle)
    db.commit()
    db.refresh(new_vehicle)
    return {
        "message": "Vehicle added successfully",
        "vehicle": new_vehicle.to_dict(),
    }


# --- Warehouse ---

@router.get("/warehouse")
def get_warehouse(db: Session = Depends(get_db)):
    """Get the warehouse/depot location."""
    warehouse = db.query(Warehouse).first()
    if not warehouse:
        raise HTTPException(status_code=404, detail="No warehouse configured")
    return warehouse.to_dict()
