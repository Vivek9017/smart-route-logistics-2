"""
🧠 Planner Agent — Route Optimization Algorithms

This agent generates possible routes using three algorithms:
1. Dijkstra's Algorithm — Shortest path (globally optimal)
2. A* Algorithm — Heuristic-based shortest path (faster for large graphs)
3. VRP Solver — Vehicle Routing Problem with nearest-neighbor + 2-opt improvement

The agent takes a graph of locations and returns optimized route sequences.
"""
import networkx as nx
import numpy as np
from typing import List, Dict, Tuple
from backend.utils.helpers import haversine_distance


class PlannerAgent:
    """
    Generates optimized delivery routes using graph algorithms.
    Works with NetworkX graphs built from delivery locations.
    """

    def __init__(self, graph: nx.Graph, depot_index: int = 0):
        """
        Initialize the Planner Agent.
        
        Args:
            graph: NetworkX graph with distance/time weights
            depot_index: Index of the warehouse/depot node (default: 0)
        """
        self.graph = graph
        self.depot = depot_index
        self.num_nodes = graph.number_of_nodes()

    def solve_dijkstra(self, weight: str = "distance") -> Dict:
        """
        Dijkstra-based route optimization.
        
        Strategy: Find the shortest path from depot to each delivery location,
        then construct a tour using nearest-unvisited-neighbor with
        Dijkstra shortest paths.
        
        Args:
            weight: Edge weight to optimize ('distance' or 'time')
        
        Returns:
            Dict with route order, total distance, and total time
        """
        if self.num_nodes <= 1:
            return self._empty_result("dijkstra")

        # Get all shortest paths from depot
        shortest_paths = dict(
            nx.single_source_dijkstra_path_length(self.graph, self.depot, weight=weight)
        )
        shortest_path_lengths = dict(
            nx.all_pairs_dijkstra_path_length(self.graph, weight=weight)
        )

        # Nearest-neighbor tour construction using Dijkstra distances
        visited = {self.depot}
        route = [self.depot]
        current = self.depot

        while len(visited) < self.num_nodes:
            # Find nearest unvisited node using Dijkstra distances
            nearest = None
            nearest_dist = float("inf")
            lengths = dict(shortest_path_lengths[current])

            for node in range(self.num_nodes):
                if node not in visited and node in lengths:
                    if lengths[node] < nearest_dist:
                        nearest_dist = lengths[node]
                        nearest = node

            if nearest is None:
                break

            visited.add(nearest)
            route.append(nearest)
            current = nearest

        # Return to depot
        route.append(self.depot)

        return self._build_result(route, "dijkstra")

    def solve_astar(self, weight: str = "distance") -> Dict:
        """
        A* Algorithm-based route optimization.
        
        Uses haversine distance as heuristic for faster pathfinding.
        Constructs a tour using nearest-neighbor with A* shortest paths.
        
        Args:
            weight: Edge weight to optimize ('distance' or 'time')
        
        Returns:
            Dict with route order, total distance, and total time
        """
        if self.num_nodes <= 1:
            return self._empty_result("astar")

        def heuristic(u, v):
            """Haversine-based heuristic for A*"""
            u_data = self.graph.nodes[u]
            v_data = self.graph.nodes[v]
            return haversine_distance(
                u_data["latitude"], u_data["longitude"],
                v_data["latitude"], v_data["longitude"],
            )

        # Nearest-neighbor tour using A* distances
        visited = {self.depot}
        route = [self.depot]
        current = self.depot

        while len(visited) < self.num_nodes:
            nearest = None
            nearest_dist = float("inf")

            for node in range(self.num_nodes):
                if node not in visited:
                    try:
                        # A* finds optimal path with heuristic guidance
                        path_length = nx.astar_path_length(
                            self.graph, current, node,
                            heuristic=heuristic, weight=weight,
                        )
                        if path_length < nearest_dist:
                            nearest_dist = path_length
                            nearest = node
                    except nx.NetworkXNoPath:
                        continue

            if nearest is None:
                break

            visited.add(nearest)
            route.append(nearest)
            current = nearest

        # Return to depot
        route.append(self.depot)

        return self._build_result(route, "astar")

    def solve_vrp(
        self,
        demands: List[float] = None,
        vehicle_capacity: float = float("inf"),
        weight: str = "distance",
    ) -> Dict:
        """
        Vehicle Routing Problem solver.
        
        Uses nearest-neighbor construction + 2-opt local improvement.
        Considers vehicle capacity constraints if provided.
        
        Args:
            demands: List of demand weights per location (index matches nodes)
            vehicle_capacity: Maximum vehicle load capacity
            weight: Edge weight to optimize
        
        Returns:
            Dict with optimized route, total distance, and total time
        """
        if self.num_nodes <= 1:
            return self._empty_result("vrp")

        # Default demands (all equal) if not provided
        if demands is None:
            demands = [0.0] * self.num_nodes  # Depot has 0 demand

        # Step 1: Nearest-neighbor construction with capacity check
        visited = {self.depot}
        route = [self.depot]
        current = self.depot
        current_load = 0.0

        while len(visited) < self.num_nodes:
            nearest = None
            nearest_dist = float("inf")

            for node in range(self.num_nodes):
                if node not in visited:
                    node_demand = demands[node] if node < len(demands) else 0
                    # Check capacity constraint
                    if current_load + node_demand > vehicle_capacity:
                        continue

                    if self.graph.has_edge(current, node):
                        edge_weight = self.graph[current][node].get(weight, float("inf"))
                        if edge_weight < nearest_dist:
                            nearest_dist = edge_weight
                            nearest = node

            if nearest is None:
                # If capacity exceeded for all, go back to depot and restart
                if current != self.depot:
                    route.append(self.depot)
                    current = self.depot
                    current_load = 0.0
                    continue
                else:
                    break

            visited.add(nearest)
            route.append(nearest)
            current_load += demands[nearest] if nearest < len(demands) else 0
            current = nearest

        # Return to depot
        if route[-1] != self.depot:
            route.append(self.depot)

        # Step 2: 2-opt improvement
        route = self._two_opt_improve(route, weight)

        return self._build_result(route, "vrp")

    def solve_dynamic_backhaul(self, target_idx: int, weight: str = "distance") -> Dict:
        """
        Calculates a route to a specific target location first, and then
        opportunistically picks up other deliveries on the way back to the warehouse.
        """
        if self.num_nodes <= 1:
            return self._empty_result("dynamic_backhaul")

        visited = {self.depot, target_idx}
        route = [self.depot, target_idx]
        current = target_idx

        # Opportunistic return trip: pick up deliveries that don't add huge detours
        while len(visited) < self.num_nodes:
            best_next = None
            best_detour = float('inf')
            
            # distance from current directly to depot
            direct_dist = self.graph[current][self.depot].get(weight, float("inf")) if self.graph.has_edge(current, self.depot) else float('inf')

            for node in range(self.num_nodes):
                if node not in visited:
                    if self.graph.has_edge(current, node) and self.graph.has_edge(node, self.depot):
                        to_node = self.graph[current][node].get(weight, float("inf"))
                        to_depot = self.graph[node][self.depot].get(weight, float("inf"))
                        
                        # Calculate detour cost vs going straight home
                        detour = (to_node + to_depot) - direct_dist
                        
                        # If detour is small (e.g. less than 15km or 30% penalty) and it's the best option
                        if detour < best_detour and detour < (direct_dist * 0.5 + 5):
                            best_detour = detour
                            best_next = node

            if best_next is None:
                break # No good opportunistic pickups left

            visited.add(best_next)
            route.append(best_next)
            current = best_next

        route.append(self.depot)
        return self._build_result(route, "dynamic_backhaul")

    def _two_opt_improve(self, route: List[int], weight: str = "distance") -> List[int]:
        """
        Apply 2-opt local search to improve route.
        Swaps pairs of edges to reduce total distance.
        
        Args:
            route: Current route as list of node indices
            weight: Edge weight key
        
        Returns:
            Improved route
        """
        improved = True
        best_route = route[:]
        best_distance = self._calculate_route_distance(best_route, weight)

        while improved:
            improved = False
            for i in range(1, len(best_route) - 2):
                for j in range(i + 1, len(best_route) - 1):
                    # Create new route with 2-opt swap
                    new_route = (
                        best_route[:i]
                        + best_route[i : j + 1][::-1]
                        + best_route[j + 1 :]
                    )
                    new_distance = self._calculate_route_distance(new_route, weight)

                    if new_distance < best_distance:
                        best_route = new_route
                        best_distance = new_distance
                        improved = True

        return best_route

    def _calculate_route_distance(self, route: List[int], weight: str) -> float:
        """Calculate total distance/time of a route."""
        total = 0.0
        for i in range(len(route) - 1):
            if self.graph.has_edge(route[i], route[i + 1]):
                total += self.graph[route[i]][route[i + 1]].get(weight, 0)
        return total

    def _build_result(self, route: List[int], algorithm: str) -> Dict:
        """Build standardized result dict from a route."""
        total_distance = self._calculate_route_distance(route, "distance")
        total_time = self._calculate_route_distance(route, "time")

        # Build stop-by-stop details
        stops = []
        for i, node_idx in enumerate(route):
            node_data = self.graph.nodes[node_idx]
            stop = {
                "sequence": i,
                "node_index": node_idx,
                "name": node_data.get("name", f"Location {node_idx}"),
                "latitude": node_data["latitude"],
                "longitude": node_data["longitude"],
                "distance_from_prev": 0.0,
                "time_from_prev": 0.0,
            }
            if i > 0:
                prev = route[i - 1]
                if self.graph.has_edge(prev, node_idx):
                    stop["distance_from_prev"] = round(
                        self.graph[prev][node_idx].get("distance", 0), 2
                    )
                    stop["time_from_prev"] = round(
                        self.graph[prev][node_idx].get("time", 0), 2
                    )
            stops.append(stop)

        return {
            "algorithm": algorithm,
            "route_order": route,
            "total_distance_km": round(total_distance, 2),
            "total_time_min": round(total_time, 2),
            "num_stops": len(route) - 2,  # Exclude depot start/end
            "stops": stops,
        }

    def _empty_result(self, algorithm: str) -> Dict:
        """Return empty result for edge cases."""
        return {
            "algorithm": algorithm,
            "route_order": [self.depot],
            "total_distance_km": 0.0,
            "total_time_min": 0.0,
            "num_stops": 0,
            "stops": [],
        }
