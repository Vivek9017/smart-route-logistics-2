"""
📋 Assignment Routes — Manager assigns deliveries to drivers.
Drivers see, accept, and complete their assignments.
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime

from backend.database.database import get_db
from backend.database.models import DeliveryAssignment, DeliveryLocation, User

router = APIRouter(prefix="/api", tags=["Assignments"])


class AssignmentCreate(BaseModel):
    delivery_id: int
    driver_id: int
    manager_id: int
    notes: str = ""


class StatusUpdate(BaseModel):
    status: str  # pending, accepted, in_progress, completed


@router.post("/assignments", status_code=201)
def create_assignment(req: AssignmentCreate, db: Session = Depends(get_db)):
    """Manager assigns a delivery to a driver."""
    delivery = db.query(DeliveryLocation).filter(DeliveryLocation.id == req.delivery_id).first()
    if not delivery:
        raise HTTPException(status_code=404, detail="Delivery location not found")

    driver = db.query(User).filter(User.id == req.driver_id, User.role == "driver").first()
    if not driver:
        raise HTTPException(status_code=404, detail="Driver not found")

    manager = db.query(User).filter(User.id == req.manager_id, User.role == "manager").first()
    if not manager:
        raise HTTPException(status_code=404, detail="Manager not found")

    # Check for duplicate assignment
    existing = db.query(DeliveryAssignment).filter(
        DeliveryAssignment.delivery_id == req.delivery_id,
        DeliveryAssignment.driver_id == req.driver_id,
        DeliveryAssignment.status.in_(["pending", "accepted", "in_progress"])
    ).first()
    if existing:
        raise HTTPException(status_code=409, detail="This delivery is already assigned to this driver")

    assignment = DeliveryAssignment(
        delivery_id=req.delivery_id,
        driver_id=req.driver_id,
        manager_id=req.manager_id,
        notes=req.notes,
    )
    db.add(assignment)
    db.commit()
    db.refresh(assignment)

    return {
        "message": f"Delivery '{delivery.name}' assigned to driver '{driver.name}'",
        "assignment": assignment.to_dict(),
    }


@router.get("/assignments")
def list_assignments(
    driver_id: Optional[int] = None,
    manager_id: Optional[int] = None,
    status: Optional[str] = None,
    db: Session = Depends(get_db),
):
    """List assignments, filterable by driver_id, manager_id, and status."""
    query = db.query(DeliveryAssignment)

    if driver_id:
        query = query.filter(DeliveryAssignment.driver_id == driver_id)
    if manager_id:
        query = query.filter(DeliveryAssignment.manager_id == manager_id)
    if status:
        query = query.filter(DeliveryAssignment.status == status)

    assignments = query.order_by(DeliveryAssignment.created_at.desc()).all()
    return {
        "count": len(assignments),
        "assignments": [a.to_dict() for a in assignments],
    }


@router.put("/assignments/{assignment_id}/status")
def update_assignment_status(assignment_id: int, req: StatusUpdate, db: Session = Depends(get_db)):
    """Update assignment status (accept, start, complete)."""
    assignment = db.query(DeliveryAssignment).filter(DeliveryAssignment.id == assignment_id).first()
    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found")

    valid_statuses = ["pending", "accepted", "in_progress", "completed"]
    if req.status not in valid_statuses:
        raise HTTPException(status_code=400, detail=f"Status must be one of: {valid_statuses}")

    assignment.status = req.status
    if req.status == "completed":
        assignment.completed_at = datetime.utcnow()

    db.commit()
    db.refresh(assignment)

    return {
        "message": f"Assignment #{assignment_id} status updated to '{req.status}'",
        "assignment": assignment.to_dict(),
    }


@router.delete("/assignments/{assignment_id}")
def delete_assignment(assignment_id: int, db: Session = Depends(get_db)):
    """Delete an assignment."""
    assignment = db.query(DeliveryAssignment).filter(DeliveryAssignment.id == assignment_id).first()
    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found")

    db.delete(assignment)
    db.commit()
    return {"message": f"Assignment #{assignment_id} deleted"}


@router.get("/assignments/nearby")
async def get_nearby_deliveries(lat: float, lon: float, db: Session = Depends(get_db)):
    """Find unassigned deliveries near a location (for return load suggestions)."""
    from backend.utils.helpers import haversine_distance

    # Get all delivery locations
    all_deliveries = db.query(DeliveryLocation).all()

    # Get IDs of deliveries that have active assignments
    assigned_ids = set()
    active_assignments = db.query(DeliveryAssignment).filter(
        DeliveryAssignment.status.in_(["pending", "accepted", "in_progress"])
    ).all()
    for a in active_assignments:
        assigned_ids.add(a.delivery_id)

    # Find unassigned deliveries within 30km
    nearby = []
    for d in all_deliveries:
        if d.id in assigned_ids:
            continue
        dist = haversine_distance(lat, lon, d.latitude, d.longitude)
        if dist <= 30:  # 30km radius
            item = d.to_dict()
            item["distance_km"] = round(dist, 2)
            nearby.append(item)

    nearby.sort(key=lambda x: x["distance_km"])
    return {
        "count": len(nearby),
        "nearby_deliveries": nearby,
    }
