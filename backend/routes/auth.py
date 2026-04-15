"""
Authentication routes — Register and Login with name + password.
No dummy data, real database authentication.
"""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from typing import Optional

from backend.database.database import get_db
from backend.database.models import User

router = APIRouter(
    prefix="/api/auth",
    tags=["Authentication"],
)


class RegisterRequest(BaseModel):
    name: str
    password: str
    role: str  # 'driver' or 'manager'


class LoginRequest(BaseModel):
    name: str
    password: str


class AuthResponse(BaseModel):
    success: bool
    message: str
    user: Optional[dict] = None
    redirect_url: Optional[str] = None


@router.post("/register", response_model=AuthResponse)
def register(req: RegisterRequest, db: Session = Depends(get_db)):
    """Register a new user (driver or manager)."""
    if req.role not in ("driver", "manager"):
        raise HTTPException(status_code=400, detail="Role must be 'driver' or 'manager'")

    if len(req.name.strip()) < 2:
        raise HTTPException(status_code=400, detail="Name must be at least 2 characters")

    if len(req.password) < 4:
        raise HTTPException(status_code=400, detail="Password must be at least 4 characters")

    # Check if name already exists
    existing = db.query(User).filter(User.name == req.name.strip()).first()
    if existing:
        raise HTTPException(status_code=409, detail="A user with this name already exists")

    user = User(
        name=req.name.strip(),
        role=req.role,
        phone=req.name.strip(),  # Use name to satisfy unique constraint since phone isn't used
        password=req.password,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    redirect = "/driver.html" if user.role == "driver" else "/manager.html"

    return AuthResponse(
        success=True,
        message=f"Account created! Welcome {user.name}",
        user=user.to_dict(),
        redirect_url=redirect,
    )


@router.post("/login", response_model=AuthResponse)
def login(req: LoginRequest, db: Session = Depends(get_db)):
    """Login with name + password."""
    user = db.query(User).filter(User.name == req.name.strip()).first()

    if not user:
        raise HTTPException(status_code=401, detail="User not found. Please register first.")

    if user.password != req.password:
        raise HTTPException(status_code=401, detail="Invalid password.")

    redirect = "/driver.html" if user.role == "driver" else "/manager.html"

    return AuthResponse(
        success=True,
        message=f"Welcome back, {user.name}!",
        user=user.to_dict(),
        redirect_url=redirect,
    )


@router.get("/drivers")
def list_drivers(db: Session = Depends(get_db)):
    """List all registered drivers."""
    drivers = db.query(User).filter(User.role == "driver").all()
    return {
        "count": len(drivers),
        "drivers": [d.to_dict() for d in drivers],
    }
