"""
Helper utilities for Smart Route Logistics.
Includes haversine distance, coordinate validation, and formatting.
"""
import math
from typing import Tuple


def haversine_distance(
    lat1: float, lon1: float, lat2: float, lon2: float
) -> float:
    """
    Calculate the great-circle distance between two points on Earth
    using the Haversine formula.
    
    Args:
        lat1, lon1: Coordinates of point 1 (in degrees)
        lat2, lon2: Coordinates of point 2 (in degrees)
    
    Returns:
        Distance in kilometers
    """
    R = 6371.0  # Earth's radius in kilometers

    # Convert degrees to radians
    lat1_rad = math.radians(lat1)
    lat2_rad = math.radians(lat2)
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)

    # Haversine formula
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(lat1_rad) * math.cos(lat2_rad) * math.sin(dlon / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))

    return R * c


def validate_coordinates(lat: float, lon: float) -> bool:
    """
    Validate that latitude and longitude are within valid ranges.
    
    Args:
        lat: Latitude (-90 to 90)
        lon: Longitude (-180 to 180)
    
    Returns:
        True if valid, False otherwise
    """
    return -90 <= lat <= 90 and -180 <= lon <= 180


def format_duration(minutes: float) -> str:
    """
    Convert minutes to a human-readable duration string.
    
    Args:
        minutes: Duration in minutes
    
    Returns:
        Formatted string like "1h 23m" or "45m"
    """
    if minutes < 1:
        return "< 1m"
    hours = int(minutes // 60)
    mins = int(minutes % 60)
    if hours > 0:
        return f"{hours}h {mins}m"
    return f"{mins}m"


def format_distance(km: float) -> str:
    """
    Format distance with appropriate units.
    
    Args:
        km: Distance in kilometers
    
    Returns:
        Formatted string like "12.5 km" or "800 m"
    """
    if km < 1:
        return f"{int(km * 1000)} m"
    return f"{km:.1f} km"


def interpolate_position(
    start: Tuple[float, float],
    end: Tuple[float, float],
    fraction: float,
) -> Tuple[float, float]:
    """
    Linearly interpolate between two coordinate points.
    Used for simulating vehicle movement along a route segment.
    
    Args:
        start: (lat, lon) of start point
        end: (lat, lon) of end point
        fraction: 0.0 (at start) to 1.0 (at end)
    
    Returns:
        (lat, lon) of interpolated position
    """
    fraction = max(0.0, min(1.0, fraction))
    lat = start[0] + (end[0] - start[0]) * fraction
    lon = start[1] + (end[1] - start[1]) * fraction
    return (round(lat, 6), round(lon, 6))
