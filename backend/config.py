"""
Configuration module for Smart Route Logistics.
Loads environment variables and defines application constants.
"""
import os
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()

# --- API Keys ---
OPENWEATHER_API_KEY = os.getenv("OPENWEATHER_API_KEY", "your_key_here")

# --- Database ---
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./logistics.db")

# --- Cost Constants ---
FUEL_PRICE_PER_LITER = float(os.getenv("FUEL_PRICE_PER_LITER", 105))  # INR per liter
DEFAULT_VEHICLE_SPEED_KMH = float(os.getenv("DEFAULT_VEHICLE_SPEED_KMH", 40))

# --- API Endpoints ---
OPENWEATHER_BASE_URL = "https://api.openweathermap.org/data/2.5/weather"
OSRM_BASE_URL = "http://router.project-osrm.org"  # Free public OSRM instance

# --- Weather Penalty Multipliers ---
WEATHER_PENALTIES = {
    "Clear": 1.0,
    "Clouds": 1.0,
    "Drizzle": 1.10,
    "Rain": 1.15,
    "Thunderstorm": 1.40,
    "Snow": 1.50,
    "Mist": 1.10,
    "Fog": 1.20,
    "Haze": 1.05,
}

# --- Decision Agent Weights ---
DECISION_WEIGHTS = {
    "time": 0.35,
    "distance": 0.25,
    "fuel_cost": 0.25,
    "weather_penalty": 0.15,
}

# --- Warehouse Default Location (Pune, India) ---
DEFAULT_WAREHOUSE = {
    "name": "Central Warehouse Pune",
    "latitude": 18.5204,
    "longitude": 73.8567,
}
