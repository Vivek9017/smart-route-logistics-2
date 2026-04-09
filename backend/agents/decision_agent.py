"""
🎯 Decision Agent — Route Scoring & Selection

This agent evaluates candidate routes from the Planner Agent using:
- Travel time
- Total distance
- Fuel cost
- Weather conditions along the route

Uses a weighted scoring formula to select the best route.
"""
from typing import List, Dict
from backend.config import DECISION_WEIGHTS, WEATHER_PENALTIES
from backend.utils.cost_calculator import calculate_fuel_cost, calculate_time_with_weather


class DecisionAgent:
    """
    Evaluates and ranks routes using multi-criteria scoring.
    Considers time, distance, fuel cost, and weather impact.
    """

    def __init__(self, weights: Dict[str, float] = None):
        """
        Initialize Decision Agent with scoring weights.
        
        Args:
            weights: Custom weight dict overriding defaults.
                     Keys: 'time', 'distance', 'fuel_cost', 'weather_penalty'
        """
        self.weights = weights or DECISION_WEIGHTS

    def evaluate_routes(
        self,
        routes: List[Dict],
        weather_data: List[Dict],
        fuel_consumption: float,
    ) -> Dict:
        """
        Evaluate multiple routes and select the best one.
        
        Args:
            routes: List of route dicts from Planner Agent
            weather_data: Weather data for locations from Data Agent
            fuel_consumption: Vehicle's fuel consumption (liters/km)
        
        Returns:
            Dict with ranked routes and the selected best route
        """
        if not routes:
            return {"best_route": None, "rankings": [], "explanation": "No routes to evaluate."}

        # Get the dominant weather condition along the route
        dominant_weather = self._get_dominant_weather(weather_data)

        scored_routes = []
        for route in routes:
            score_details = self._score_route(route, dominant_weather, fuel_consumption)
            scored_routes.append({
                "route": route,
                "score": score_details["total_score"],
                "score_breakdown": score_details,
                "adjusted_time_min": score_details["adjusted_time"],
                "fuel_cost_inr": score_details["fuel_cost"],
                "weather_condition": dominant_weather,
            })

        # Sort by score (lower is better)
        scored_routes.sort(key=lambda x: x["score"])

        # Assign ranks
        for i, sr in enumerate(scored_routes):
            sr["rank"] = i + 1

        best = scored_routes[0]
        explanation = self._generate_explanation(best, scored_routes, dominant_weather)

        return {
            "best_route": best,
            "rankings": scored_routes,
            "weather_condition": dominant_weather,
            "explanation": explanation,
        }

    def _score_route(
        self,
        route: Dict,
        weather: str,
        fuel_consumption: float,
    ) -> Dict:
        """
        Calculate weighted score for a single route.
        Lower score = better route.
        
        The scoring normalizes each factor and applies weights.
        """
        distance = route.get("total_distance_km", 0)
        base_time = route.get("total_time_min", 0)

        # Calculate adjusted time with weather penalty
        adjusted_time = calculate_time_with_weather(base_time, weather)

        # Calculate fuel cost
        fuel_cost = calculate_fuel_cost(distance, fuel_consumption)

        # Weather penalty factor
        weather_penalty = WEATHER_PENALTIES.get(weather, 1.0)

        # Weighted score (normalize to similar scales)
        time_score = adjusted_time  # minutes
        distance_score = distance * 2  # km × 2 to bring to similar scale
        fuel_score = fuel_cost / 10  # INR / 10 to normalize
        weather_score = (weather_penalty - 1.0) * 100  # Penalty extra percentage

        total_score = (
            self.weights["time"] * time_score
            + self.weights["distance"] * distance_score
            + self.weights["fuel_cost"] * fuel_score
            + self.weights["weather_penalty"] * weather_score
        )

        return {
            "total_score": round(total_score, 2),
            "time_score": round(time_score, 2),
            "distance_score": round(distance_score, 2),
            "fuel_score": round(fuel_score, 2),
            "weather_score": round(weather_score, 2),
            "adjusted_time": round(adjusted_time, 2),
            "fuel_cost": round(fuel_cost, 2),
        }

    def _get_dominant_weather(self, weather_data: List[Dict]) -> str:
        """
        Determine the dominant (worst) weather condition along the route.
        We use the worst condition since it affects the entire journey.
        """
        if not weather_data:
            return "Clear"

        # Priority: worst weather wins
        severity_order = [
            "Snow", "Thunderstorm", "Rain", "Drizzle",
            "Fog", "Mist", "Haze", "Clouds", "Clear"
        ]

        worst = "Clear"
        worst_idx = len(severity_order)

        for wd in weather_data:
            condition = wd.get("condition", "Clear")
            if condition in severity_order:
                idx = severity_order.index(condition)
                if idx < worst_idx:
                    worst_idx = idx
                    worst = condition

        return worst

    def _generate_explanation(
        self,
        best: Dict,
        all_routes: List[Dict],
        weather: str,
    ) -> str:
        """Generate human-readable explanation of the decision."""
        route = best["route"]
        algo = route.get("algorithm", "unknown").upper()

        explanation = (
            f"✅ Selected: {algo} algorithm route\n"
            f"📏 Distance: {route['total_distance_km']} km\n"
            f"⏱️ Estimated Time: {best['adjusted_time_min']} min"
        )

        if weather != "Clear":
            penalty_pct = int((WEATHER_PENALTIES.get(weather, 1.0) - 1.0) * 100)
            explanation += f" (includes +{penalty_pct}% weather delay for {weather})"

        explanation += f"\n⛽ Fuel Cost: ₹{best['fuel_cost_inr']}"

        if len(all_routes) > 1:
            others = [sr for sr in all_routes if sr["rank"] != 1]
            explanation += f"\n\n📊 Compared against {len(others)} other route(s):"
            for other in others:
                o_route = other["route"]
                diff = round(o_route["total_distance_km"] - route["total_distance_km"], 1)
                explanation += (
                    f"\n  #{other['rank']} {o_route['algorithm'].upper()}: "
                    f"{o_route['total_distance_km']} km "
                    f"({'+' if diff > 0 else ''}{diff} km)"
                )

        return explanation
