"""
Cost Calculator Utility.
Estimates fuel cost, time, and applies weather penalties.
"""
from backend.config import FUEL_PRICE_PER_LITER, WEATHER_PENALTIES


def calculate_fuel_cost(
    distance_km: float,
    fuel_consumption_per_km: float,
    fuel_price: float = FUEL_PRICE_PER_LITER,
) -> float:
    """
    Calculate fuel cost for a given distance.
    
    Args:
        distance_km: Total distance in kilometers
        fuel_consumption_per_km: Vehicle's fuel consumption (liters/km)
        fuel_price: Price per liter in INR
    
    Returns:
        Fuel cost in INR
    """
    fuel_liters = distance_km * fuel_consumption_per_km
    return round(fuel_liters * fuel_price, 2)


def calculate_time_with_weather(
    base_time_min: float,
    weather_condition: str = "Clear",
) -> float:
    """
    Adjust travel time based on weather conditions.
    Bad weather increases travel time due to slower speeds.
    
    Args:
        base_time_min: Base travel time in minutes (clear conditions)
        weather_condition: Weather condition string (e.g., "Rain", "Clear")
    
    Returns:
        Adjusted travel time in minutes
    """
    penalty = WEATHER_PENALTIES.get(weather_condition, 1.0)
    return round(base_time_min * penalty, 2)


def estimate_delivery_cost(
    distance_km: float,
    time_min: float,
    fuel_consumption_per_km: float,
    weather_condition: str = "Clear",
) -> dict:
    """
    Full cost estimation for a delivery route.
    
    Args:
        distance_km: Total route distance
        time_min: Base travel time
        fuel_consumption_per_km: Vehicle fuel consumption
        weather_condition: Current weather
    
    Returns:
        Dict with all cost components
    """
    fuel_cost = calculate_fuel_cost(distance_km, fuel_consumption_per_km)
    adjusted_time = calculate_time_with_weather(time_min, weather_condition)
    weather_penalty = WEATHER_PENALTIES.get(weather_condition, 1.0)

    return {
        "distance_km": round(distance_km, 2),
        "base_time_min": round(time_min, 2),
        "adjusted_time_min": adjusted_time,
        "fuel_liters": round(distance_km * fuel_consumption_per_km, 2),
        "fuel_cost_inr": fuel_cost,
        "weather_condition": weather_condition,
        "weather_penalty_factor": weather_penalty,
    }
