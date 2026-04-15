"""
Database connection and session management using SQLAlchemy.
Uses SQLite for zero-setup simplicity.
"""
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

# SQLite database file will be created in the project root
DATABASE_URL = "sqlite:///./logistics.db"

# Create engine with SQLite-specific settings
engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},  # Required for SQLite with FastAPI
    echo=False,  # Set to True for SQL query debugging
)

# Session factory - each request gets its own session
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Base class for all ORM models
Base = declarative_base()


def get_db():
    """
    Dependency function for FastAPI.
    Yields a database session and ensures it's closed after use.
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    """
    Create all database tables.
    Called once at application startup.
    """
    from backend.database.models import (
        Warehouse, DeliveryLocation, Vehicle, DeliveryJob, RouteStop,
        User, Trip, TrackingLog, DeliveryAssignment
    )
    Base.metadata.create_all(bind=engine)
    print("Database tables created successfully!")
