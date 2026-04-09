"""
🔄 Re-routing Agent — Dynamic Route Updates

This agent handles dynamic re-routing when:
1. Traffic congestion is detected
2. Weather conditions worsen
3. A delivery is delayed or skipped

It works with the Planner Agent to calculate a new route from the
vehicle's current position to remaining stops.
"""
from typing import Dict, List, Optional
from backend.agents.planner_agent import PlannerAgent
from backend.utils.graph_builder import build_graph
from backend.utils.helpers import haversine_distance


class ReroutingAgent:
    """
    Dynamically re-routes deliveries when delays or issues are detected.
    Recalculates optimal path from current position to remaining stops.
    """

    def __init__(self):
        """Initialize Re-routing Agent."""
        self.reroute_history: List[Dict] = []

    async def reroute(
        self,
        current_position: Dict,
        remaining_stops: List[Dict],
        dist_matrix: List[List[float]],
        time_matrix: List[List[float]],
        algorithm: str = "dijkstra",
        weather_condition: str = "Clear",
    ) -> Optional[Dict]:
        """
        Calculate a new route from current position to remaining stops.
        
        Args:
            current_position: Dict with 'latitude', 'longitude', 'name'
            remaining_stops: List of stops still to be delivered
            dist_matrix: Distance matrix for remaining locations
            time_matrix: Time matrix for remaining locations
            algorithm: Algorithm to use for re-routing
            weather_condition: Current weather for time adjustment
        
        Returns:
            Dict with new route or None if re-routing not possible
        """
        if not remaining_stops:
            return None

        # Build locations list with current position as new "depot"
        locations = [
            {
                "name": current_position.get("name", "Current Position"),
                "latitude": current_position["latitude"],
                "longitude": current_position["longitude"],
            }
        ]
        locations.extend(remaining_stops)

        # Build a simple distance/time matrix for the new set of locations
        n = len(locations)
        new_dist = [[0.0] * n for _ in range(n)]
        new_time = [[0.0] * n for _ in range(n)]

        for i in range(n):
            for j in range(i + 1, n):
                d = haversine_distance(
                    locations[i]["latitude"], locations[i]["longitude"],
                    locations[j]["latitude"], locations[j]["longitude"],
                ) * 1.3  # Road factor
                t = d / 0.667  # ~40 km/h

                new_dist[i][j] = round(d, 2)
                new_dist[j][i] = round(d, 2)
                new_time[i][j] = round(t, 2)
                new_time[j][i] = round(t, 2)

        # Build graph and run planner
        graph = build_graph(locations, new_dist, new_time)
        planner = PlannerAgent(graph, depot_index=0)

        if algorithm == "astar":
            new_route = planner.solve_astar()
        elif algorithm == "vrp":
            new_route = planner.solve_vrp()
        else:
            new_route = planner.solve_dijkstra()

        # Record re-route event
        reroute_event = {
            "from_position": current_position,
            "remaining_stops": len(remaining_stops),
            "new_route": new_route,
            "reason": weather_condition if weather_condition != "Clear" else "Traffic congestion",
            "algorithm": algorithm,
        }
        self.reroute_history.append(reroute_event)

        # Map the route back to actual stop data
        new_route["rerouted"] = True
        new_route["stops"] = self._map_stops(new_route, locations)

        return new_route

    def check_reroute_needed(
        self,
        current_weather: str,
        current_congestion: str,
        progress_pct: float,
    ) -> Dict:
        """
        Determine if re-routing is needed based on current conditions.
        
        Args:
            current_weather: Current weather condition string
            current_congestion: Traffic congestion level
            progress_pct: Delivery progress percentage
        
        Returns:
            Dict with 'should_reroute' bool and 'reason'
        """
        reasons = []

        # Weather-based re-routing
        severe_weather = ["Thunderstorm", "Snow", "Fog"]
        if current_weather in severe_weather:
            reasons.append(f"Severe weather: {current_weather}")

        # Congestion-based re-routing
        if current_congestion in ["high", "severe"]:
            reasons.append(f"Traffic congestion: {current_congestion}")

        # Only reroute if less than 80% complete (not worth it near end)
        should_reroute = len(reasons) > 0 and progress_pct < 80.0

        return {
            "should_reroute": should_reroute,
            "reasons": reasons,
            "progress_pct": progress_pct,
        }

    def get_reroute_history(self) -> List[Dict]:
        """Get history of all re-routing events."""
        return self.reroute_history

    def _map_stops(self, route: Dict, locations: List[Dict]) -> List[Dict]:
        """Map route indices back to location data."""
        stops = []
        for stop in route.get("stops", []):
            idx = stop.get("node_index", 0)
            if idx < len(locations):
                stop["location_name"] = locations[idx]["name"]
            stops.append(stop)
        return stops
