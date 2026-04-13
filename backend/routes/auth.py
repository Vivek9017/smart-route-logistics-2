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

class LoginRequest(BaseModel):
    phone: str
    password: str
    role: str

class LoginResponse(BaseModel):
    success: bool
    message: str
    user: Optional[dict] = None
    redirect_url: Optional[str] = None

@router.post("/login", response_model=LoginResponse)
def login(req: LoginRequest, db: Session = Depends(get_db)):
    """Simple prototype login comparing plaintext passwords."""
    user = db.query(User).filter(User.phone == req.phone, User.role == req.role).first()
    
    if not user:
        raise HTTPException(status_code=401, detail="User not found with this phone and role.")
        
    if user.password != req.password:
        raise HTTPException(status_code=401, detail="Invalid password.")
        
    redirect = "/driver.html" if user.role == "driver" else "/manager.html"
        
    return LoginResponse(
        success=True,
        message=f"Welcome {user.name}",
        user=user.to_dict(),
        redirect_url=redirect
    )
