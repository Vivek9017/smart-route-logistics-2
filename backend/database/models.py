"""
SQLAlchemy ORM Models for Smart Route Logistics.
Defines all database tables and their relationships.
"""
from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey, Enum
from sqlalchemy.orm import relationship
from datetime import datetime
import enum

from backend.database.database import Base


class PriorityLevel(str, enum.Enum):
    """Delivery priority levels"""
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class JobStatus(str, enum.Enum):
    """Delivery job status"""
    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    REROUTED = "rerouted"
    CANCELLED = "cancelled"


class StopStatus(str, enum.Enum):
    """Individual stop status"""
    PENDING = "pending"
    EN_ROUTE = "en_route"
    DELIVERED = "delivered"
    SKIPPED = "skipped"


class Warehouse(Base):
    """Warehouse / depot location - starting point for all deliveries"""
    __tablename__ = "warehouses"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(200), nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "latitude": self.latitude,
            "longitude": self.longitude,
        }


class DeliveryLocation(Base):
    """Individual delivery destination with priority and time window"""
    __tablename__ = "delivery_locations"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(200), nullable=False)
    address = Column(String(500), default="")
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    priority = Column(String(20), default=PriorityLevel.MEDIUM.value)
    time_window_start = Column(String(10), default="08:00")  # HH:MM format
    time_window_end = Column(String(10), default="18:00")
    demand_kg = Column(Float, default=10.0)  # Package weight in kg
    created_at = Column(DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "address": self.address,
            "latitude": self.latitude,
            "longitude": self.longitude,
            "priority": self.priority,
            "time_window_start": self.time_window_start,
            "time_window_end": self.time_window_end,
            "demand_kg": self.demand_kg,
        }


class Vehicle(Base):
    """Delivery vehicle with capacity and fuel specifications"""
    __tablename__ = "vehicles"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(200), nullable=False)
    capacity_kg = Column(Float, nullable=False)  # Max load in kg
    fuel_consumption = Column(Float, nullable=False)  # Liters per km
    max_speed_kmh = Column(Float, default=60.0)
    created_at = Column(DateTime, default=datetime.utcnow)

    # Relationship to delivery jobs
    jobs = relationship("DeliveryJob", back_populates="vehicle")

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "capacity_kg": self.capacity_kg,
            "fuel_consumption": self.fuel_consumption,
            "max_speed_kmh": self.max_speed_kmh,
        }


class DeliveryJob(Base):
    """A delivery run - one vehicle, one route, multiple stops"""
    __tablename__ = "delivery_jobs"

    id = Column(Integer, primary_key=True, index=True)
    vehicle_id = Column(Integer, ForeignKey("vehicles.id"), nullable=False)
    algorithm_used = Column(String(50), default="dijkstra")
    status = Column(String(20), default=JobStatus.PENDING.value)
    total_distance_km = Column(Float, default=0.0)
    total_time_min = Column(Float, default=0.0)
    fuel_cost_inr = Column(Float, default=0.0)
    weather_condition = Column(String(100), default="Clear")
    created_at = Column(DateTime, default=datetime.utcnow)
    completed_at = Column(DateTime, nullable=True)

    # Relationships
    vehicle = relationship("Vehicle", back_populates="jobs")
    stops = relationship("RouteStop", back_populates="job", order_by="RouteStop.sequence")

    def to_dict(self):
        return {
            "id": self.id,
            "vehicle_id": self.vehicle_id,
            "vehicle_name": self.vehicle.name if self.vehicle else None,
            "algorithm_used": self.algorithm_used,
            "status": self.status,
            "total_distance_km": round(self.total_distance_km, 2),
            "total_time_min": round(self.total_time_min, 2),
            "fuel_cost_inr": round(self.fuel_cost_inr, 2),
            "weather_condition": self.weather_condition,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "stops": [stop.to_dict() for stop in self.stops],
        }


class RouteStop(Base):
    """Individual stop within a delivery job's route"""
    __tablename__ = "route_stops"

    id = Column(Integer, primary_key=True, index=True)
    job_id = Column(Integer, ForeignKey("delivery_jobs.id"), nullable=False)
    location_id = Column(Integer, ForeignKey("delivery_locations.id"), nullable=True)
    location_name = Column(String(200), nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    sequence = Column(Integer, nullable=False)  # Order in route (0 = warehouse start)
    distance_from_prev_km = Column(Float, default=0.0)
    time_from_prev_min = Column(Float, default=0.0)
    arrival_eta = Column(String(20), default="")
    status = Column(String(20), default=StopStatus.PENDING.value)

    # Relationship
    job = relationship("DeliveryJob", back_populates="stops")

    def to_dict(self):
        return {
            "id": self.id,
            "location_id": self.location_id,
            "location_name": self.location_name,
            "latitude": self.latitude,
            "longitude": self.longitude,
            "sequence": self.sequence,
            "distance_from_prev_km": round(self.distance_from_prev_km, 2),
            "time_from_prev_min": round(self.time_from_prev_min, 2),
            "arrival_eta": self.arrival_eta,
            "status": self.status,
        }


class User(Base):
    """User for the Smart Route Logistics System (Driver or Manager)"""
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    role = Column(String(20), nullable=False)  # 'driver' or 'manager'
    phone = Column(String(20), unique=True, nullable=False)
    password = Column(String(100), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    
    # Relationship to trips if driver
    trips = relationship("Trip", back_populates="driver")

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "role": self.role,
            "phone": self.phone
        }


class Trip(Base):
    """A trip record associated with a driver for the Agentic AI Prototype"""
    __tablename__ = "trips"

    trip_id = Column(Integer, primary_key=True, index=True)
    driver_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    route = Column(String(500), nullable=False)
    earnings = Column(Float, default=0.0)
    fuel_cost = Column(Float, default=0.0)
    created_at = Column(DateTime, default=datetime.utcnow)

    # Relationship to user
    driver = relationship("User", back_populates="trips")

    def to_dict(self):
        return {
            "trip_id": self.trip_id,
            "driver_id": self.driver_id,
            "route": self.route,
            "earnings": self.earnings,
            "fuel_cost": self.fuel_cost
        }


class TrackingLog(Base):
    """Stores LIVE GPS tracking points for the dashboard live map"""
    __tablename__ = "tracking_logs"
    
    id = Column(Integer, primary_key=True, index=True)
    driver_name = Column(String(100), nullable=False) # Simple reference
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    speed = Column(Float, default=0.0)
    status = Column(String(50), default="Idle")
    timestamp = Column(DateTime, default=datetime.utcnow)

    def to_dict(self):
        return {
            "driver": self.driver_name,
            "lat": self.latitude,
            "lng": self.longitude,
            "speed": self.speed,
            "status": self.status,
            "time": self.timestamp.strftime("%I:%M:%S %p") if self.timestamp else None
        }


class DeliveryAssignment(Base):
    """Assignment of a delivery location to a driver by a manager"""
    __tablename__ = "delivery_assignments"

    id = Column(Integer, primary_key=True, index=True)
    delivery_id = Column(Integer, ForeignKey("delivery_locations.id"), nullable=False)
    driver_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    manager_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    status = Column(String(30), default="pending")  # pending, accepted, in_progress, completed
    notes = Column(String(500), default="")
    created_at = Column(DateTime, default=datetime.utcnow)
    completed_at = Column(DateTime, nullable=True)

    delivery = relationship("DeliveryLocation")
    driver = relationship("User", foreign_keys=[driver_id])
    manager = relationship("User", foreign_keys=[manager_id])

    def to_dict(self):
        return {
            "id": self.id,
            "delivery_id": self.delivery_id,
            "driver_id": self.driver_id,
            "manager_id": self.manager_id,
            "status": self.status,
            "notes": self.notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "completed_at": self.completed_at.isoformat() if self.completed_at else None,
            "delivery": self.delivery.to_dict() if self.delivery else None,
            "driver_name": self.driver.name if self.driver else None,
            "manager_name": self.manager.name if self.manager else None,
        }
