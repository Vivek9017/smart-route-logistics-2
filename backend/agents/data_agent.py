"""
📡 Data Agent — Real-Time Traffic & Weather Data

This agent fetches real-time data from external APIs:
1. OpenWeatherMap — Current weather conditions for each location
2. OSRM — Real road distances and travel times

Includes caching to avoid hitting API rate limits.
"""
import httpx
import time
from typing import Dict, List, Optional, Tuple
from backend.config import OPENWEATHER_API_KEY, OPENWEATHER_BASE_URL, OSRM_BASE_URL


class DataAgent:
    """
    Fetches and caches real-time traffic and weather data.
    Provides structured data for the Decision Agent to use.
    """

    def __init__(self):
        """Initialize Data Agent with empty cache."""
        self._weather_cache: Dict[str, Dict] = {}
        self._cache_ttl = 600  # Cache weather data for 10 minutes
        self._cache_timestamps: Dict[str, float] = {}

    def _cache_key(self, lat: float, lon: float) -> str:
        """Generate cache key from coordinates (rounded to 2 decimals)."""
        return f"{round(lat, 2)},{round(lon, 2)}"

    def _is_cache_valid(self, key: str) -> bool:
        """Check if cached data is still fresh."""
        if key not in self._cache_timestamps:
            return False
        return (time.time() - self._cache_timestamps[key]) < self._cache_ttl

    async def get_weather(self, lat: float, lon: float) -> Dict:
        """
        Fetch current weather for a location.
        Uses OpenWeatherMap API with caching.
        
        Args:
            lat: Latitude
            lon: Longitude
        
        Returns:
            Dict with weather condition, temperature, humidity, wind speed
        """
        cache_key = self._cache_key(lat, lon)

        # Check cache first
        if self._is_cache_valid(cache_key):
            return self._weather_cache[cache_key]

        # Try fetching from OpenWeatherMap
        if OPENWEATHER_API_KEY and OPENWEATHER_API_KEY != "your_key_here":
            try:
                params = {
                    "lat": lat,
                    "lon": lon,
                    "appid": OPENWEATHER_API_KEY,
                    "units": "metric",
                }
                async with httpx.AsyncClient(timeout=10.0) as client:
                    response = await client.get(OPENWEATHER_BASE_URL, params=params)
                    if response.status_code == 200:
                        data = response.json()
                        weather = self._parse_weather(data)
                        # Cache the result
                        self._weather_cache[cache_key] = weather
                        self._cache_timestamps[cache_key] = time.time()
                        return weather
            except Exception as e:
                print(f"⚠️  Weather API error: {e}")

        # Fallback: return simulated weather data
        return self._get_mock_weather(lat, lon)

    async def get_weather_for_locations(
        self, locations: List[Dict]
    ) -> List[Dict]:
        """
        Fetch weather for multiple locations.
        
        Args:
            locations: List of dicts with 'latitude' and 'longitude'
        
        Returns:
            List of weather data dicts
        """
        results = []
        for loc in locations:
            weather = await self.get_weather(loc["latitude"], loc["longitude"])
            weather["location_name"] = loc.get("name", "Unknown")
            results.append(weather)
        return results

    async def get_traffic_data(
        self, lat1: float, lon1: float, lat2: float, lon2: float
    ) -> Dict:
        """
        Get traffic/route data between two points from OSRM.
        
        Args:
            lat1, lon1: Origin coordinates
            lat2, lon2: Destination coordinates
        
        Returns:
            Dict with distance, duration, and congestion estimate
        """
        try:
            url = (
                f"{OSRM_BASE_URL}/route/v1/driving/"
                f"{lon1},{lat1};{lon2},{lat2}"
                f"?overview=full&geometries=geojson&annotations=duration,distance"
            )
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.get(url)
                if response.status_code == 200:
                    data = response.json()
                    if data.get("code") == "Ok" and data.get("routes"):
                        route = data["routes"][0]
                        distance_km = round(route["distance"] / 1000, 2)
                        duration_min = round(route["duration"] / 60, 2)

                        # Estimate congestion based on speed vs expected
                        avg_speed = (distance_km / (duration_min / 60)) if duration_min > 0 else 40
                        congestion = self._estimate_congestion(avg_speed)

                        return {
                            "distance_km": distance_km,
                            "duration_min": duration_min,
                            "avg_speed_kmh": round(avg_speed, 1),
                            "congestion_level": congestion,
                            "geometry": route["geometry"],
                        }
        except Exception as e:
            print(f"⚠️  Traffic data error: {e}")

        # Fallback
        from backend.utils.helpers import haversine_distance
        dist = haversine_distance(lat1, lon1, lat2, lon2) * 1.3
        return {
            "distance_km": round(dist, 2),
            "duration_min": round(dist / 0.667, 2),
            "avg_speed_kmh": 40.0,
            "congestion_level": "moderate",
            "geometry": None,
        }

    def _parse_weather(self, data: Dict) -> Dict:
        """Parse OpenWeatherMap API response into clean format."""
        weather_main = data.get("weather", [{}])[0]
        main_data = data.get("main", {})
        wind_data = data.get("wind", {})

        return {
            "condition": weather_main.get("main", "Clear"),
            "description": weather_main.get("description", "clear sky"),
            "icon": weather_main.get("icon", "01d"),
            "temperature_c": round(main_data.get("temp", 25), 1),
            "feels_like_c": round(main_data.get("feels_like", 25), 1),
            "humidity_pct": main_data.get("humidity", 50),
            "wind_speed_kmh": round(wind_data.get("speed", 0) * 3.6, 1),
            "visibility_km": round(data.get("visibility", 10000) / 1000, 1),
            "is_adverse": weather_main.get("main", "") in [
                "Rain", "Thunderstorm", "Snow", "Fog"
            ],
        }

    def _get_mock_weather(self, lat: float, lon: float) -> Dict:
        """
        Generate realistic mock weather data as fallback.
        Uses coordinate hash for some variation.
        """
        import hashlib
        seed = int(hashlib.md5(f"{lat}{lon}{int(time.time() // 3600)}".encode()).hexdigest()[:8], 16)

        conditions = ["Clear", "Clouds", "Clear", "Clouds", "Drizzle", "Rain", "Haze", "Mist"]
        condition = conditions[seed % len(conditions)]

        descriptions = {
            "Clear": "clear sky",
            "Clouds": "scattered clouds",
            "Drizzle": "light drizzle",
            "Rain": "moderate rain",
            "Haze": "haze",
            "Mist": "mist",
        }

        temp = 25 + (seed % 15)  # 25-40°C for Pune

        return {
            "condition": condition,
            "description": descriptions.get(condition, "clear sky"),
            "icon": "01d",
            "temperature_c": temp,
            "feels_like_c": temp + 2,
            "humidity_pct": 40 + (seed % 40),
            "wind_speed_kmh": round(5 + (seed % 20), 1),
            "visibility_km": 8.0 if condition in ["Haze", "Mist"] else 10.0,
            "is_adverse": condition in ["Rain", "Thunderstorm", "Snow", "Fog"],
        }

    def _estimate_congestion(self, avg_speed_kmh: float) -> str:
        """Estimate congestion level based on average speed."""
        if avg_speed_kmh > 40:
            return "low"
        elif avg_speed_kmh > 25:
            return "moderate"
        elif avg_speed_kmh > 15:
            return "high"
        else:
            return "severe"
