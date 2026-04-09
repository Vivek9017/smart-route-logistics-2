"""
Graph Builder Utility.
Builds NetworkX weighted graphs from delivery locations for route optimization.
Uses OSRM for real road distances with haversine fallback.
"""
import networkx as nx
import httpx
from typing import List, Dict, Tuple, Optional
from backend.utils.helpers import haversine_distance
from backend.config import OSRM_BASE_URL


async def get_osrm_distance(
    lat1: float, lon1: float, lat2: float, lon2: float
) -> Optional[Dict]:
    """
    Get real road distance and duration between two points using OSRM API.
    
    Args:
        lat1, lon1: Origin coordinates
        lat2, lon2: Destination coordinates
    
    Returns:
        Dict with 'distance_km' and 'duration_min', or None if API fails
    """
    try:
        url = (
            f"{OSRM_BASE_URL}/route/v1/driving/"
            f"{lon1},{lat1};{lon2},{lat2}"
            f"?overview=full&geometries=geojson"
        )
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(url)
            if response.status_code == 200:
                data = response.json()
                if data.get("code") == "Ok" and data.get("routes"):
                    route = data["routes"][0]
                    return {
                        "distance_km": round(route["distance"] / 1000, 2),
                        "duration_min": round(route["duration"] / 60, 2),
                        "geometry": route["geometry"],
                    }
    except Exception as e:
        print(f"⚠️  OSRM API error: {e}. Falling back to haversine.")
    return None


async def get_osrm_route_geometry(coordinates: List[Tuple[float, float]]) -> Optional[Dict]:
    """
    Get the full route geometry for multiple waypoints from OSRM.
    
    Args:
        coordinates: List of (lat, lon) tuples
    
    Returns:
        Dict with route details and GeoJSON geometry
    """
    try:
        # OSRM expects lon,lat format
        coords_str = ";".join([f"{lon},{lat}" for lat, lon in coordinates])
        url = (
            f"{OSRM_BASE_URL}/route/v1/driving/{coords_str}"
            f"?overview=full&geometries=geojson&steps=true"
        )
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(url)
            if response.status_code == 200:
                data = response.json()
                if data.get("code") == "Ok" and data.get("routes"):
                    route = data["routes"][0]
                    return {
                        "distance_km": round(route["distance"] / 1000, 2),
                        "duration_min": round(route["duration"] / 60, 2),
                        "geometry": route["geometry"],
                    }
    except Exception as e:
        print(f"⚠️  OSRM route geometry error: {e}")
    return None


async def build_distance_matrix(
    locations: List[Dict],
) -> Tuple[List[List[float]], List[List[float]]]:
    """
    Build distance and duration matrices for all location pairs.
    Uses OSRM Table API for real road distances (single request), falls back to haversine.
    
    Args:
        locations: List of dicts with 'latitude' and 'longitude' keys
    
    Returns:
        Tuple of (distance_matrix_km, duration_matrix_min)
    """
    n = len(locations)
    dist_matrix = [[0.0] * n for _ in range(n)]
    time_matrix = [[0.0] * n for _ in range(n)]

    # Attempt to use OSRM Table API for massive speedup
    try:
        coords_str = ";".join([f"{loc['longitude']},{loc['latitude']}" for loc in locations])
        url = f"{OSRM_BASE_URL}/table/v1/driving/{coords_str}?annotations=distance,duration"
        
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(url)
            if response.status_code == 200:
                data = response.json()
                if data.get("code") == "Ok":
                    distances = data.get("distances", [])
                    durations = data.get("durations", [])
                    
                    for i in range(n):
                        for j in range(n):
                            if distances[i][j] is not None:
                                dist_matrix[i][j] = round(distances[i][j] / 1000, 2)
                                time_matrix[i][j] = round(durations[i][j] / 60, 2)
                    
                    print(f"✅ Loaded distance matrix via OSRM Table API ({n}x{n})")
                    return dist_matrix, time_matrix
    except Exception as e:
        print(f"⚠️  OSRM Table API error: {e}. Falling back to haversine.")

    # Fallback: Haversine distance with road network factor
    print("⚠️  Using Haversine distance fallback")
    for i in range(n):
        for j in range(i + 1, n):
            straight_dist = haversine_distance(
                locations[i]["latitude"], locations[i]["longitude"],
                locations[j]["latitude"], locations[j]["longitude"],
            )
            dist = round(straight_dist * 1.3, 2) # 1.3 road factor
            dur = round(dist / 0.667, 2)  # ~40 km/h average
            
            # Symmetric distances
            dist_matrix[i][j] = dist
            dist_matrix[j][i] = dist
            time_matrix[i][j] = dur
            time_matrix[j][i] = dur

    return dist_matrix, time_matrix


def build_graph(
    locations: List[Dict],
    dist_matrix: List[List[float]],
    time_matrix: List[List[float]],
) -> nx.Graph:
    """
    Build a complete weighted NetworkX graph from locations and distances.
    
    Args:
        locations: List of location dicts
        dist_matrix: Pre-computed distance matrix
        time_matrix: Pre-computed duration matrix
    
    Returns:
        NetworkX Graph with distance and time edge weights
    """
    G = nx.Graph()

    # Add nodes with position attributes
    for i, loc in enumerate(locations):
        G.add_node(
            i,
            name=loc.get("name", f"Location {i}"),
            latitude=loc["latitude"],
            longitude=loc["longitude"],
            pos=(loc["longitude"], loc["latitude"]),
        )

    # Add edges with distance and time weights
    n = len(locations)
    for i in range(n):
        for j in range(i + 1, n):
            G.add_edge(
                i, j,
                distance=dist_matrix[i][j],
                time=time_matrix[i][j],
            )

    return G
