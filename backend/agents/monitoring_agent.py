"""
📍 Monitoring Agent — Real-Time Delivery Tracking

This agent simulates real-time vehicle movement along the delivery route.
It broadcasts position updates via WebSocket and detects delays.
"""
import asyncio
import json
import time
from typing import Dict, List, Optional, Callable
from backend.utils.helpers import interpolate_position, haversine_distance


class MonitoringAgent:
    """
    Tracks delivery progress in real-time.
    Simulates vehicle movement and broadcasts updates via WebSocket.
    """

    def __init__(self):
        """Initialize Monitoring Agent."""
        # Active tracking sessions: job_id -> tracking state
        self.active_sessions: Dict[int, Dict] = {}
        # WebSocket connections per job
        self.websocket_connections: Dict[int, List] = {}
        # Callback for re-routing trigger
        self.reroute_callback: Optional[Callable] = None

    def register_reroute_callback(self, callback: Callable):
        """Register callback function for re-routing triggers."""
        self.reroute_callback = callback

    async def start_tracking(
        self,
        job_id: int,
        stops: List[Dict],
        total_time_min: float,
        pending_locations: List[Dict] = None,
    ):
        """
        Start tracking a delivery job.
        Simulates vehicle movement along the route stops.
        
        Args:
            job_id: Unique delivery job ID
            stops: List of route stops with coordinates
            total_time_min: Expected total delivery time
            pending_locations: Other locations available for dynamic return pickup
        """
        if len(stops) < 2:
            return

        # Initialize tracking session
        self.active_sessions[job_id] = {
            "status": "in_progress",
            "current_stop_index": 0,
            "total_stops": len(stops),
            "stops": stops,
            "start_time": time.time(),
            "total_time_min": total_time_min,
            "progress_pct": 0.0,
            "current_lat": stops[0]["latitude"],
            "current_lon": stops[0]["longitude"],
            "delay_detected": False,
            "rerouted": False,
            "pending_locations": pending_locations or [],
            "awaiting_prompt_response": False,
        }

        # Simulate movement - each segment takes proportional time
        # Speed up simulation: 1 real second = 1 simulated minute
        simulation_speed = 1.0  # seconds per simulated minute

        while True:
            session = self.active_sessions.get(job_id)
            if not session or session["status"] == "cancelled":
                break
                
            i = session["current_stop_index"]
            if i >= len(session["stops"]) - 1:
                break # Reached the end
                
            # Check if this is the return journey (going to the final stop, warehouse)
            if i == len(session["stops"]) - 2 and not session.get("prompt_shown"):
                if session["pending_locations"]:
                    # Pause simulation and ask user
                    session["awaiting_prompt_response"] = True
                    session["prompt_shown"] = True
                    prompt_msg = {
                        "type": "return_trip_opportunistic",
                        "job_id": job_id,
                        "message": "👉 Delivery available on your current return route. Do you want to accept?",
                        "available_locations": session["pending_locations"]
                    }
                    await self._broadcast(job_id, prompt_msg)
                    
                    # Wait until user responds
                    while session.get("awaiting_prompt_response") and session.get("status") != "cancelled":
                        await asyncio.sleep(1)
                    
                    # If route was updated by user, our len(stops) changed, continue from current i
                    continue

            start_stop = session["stops"][i]
            end_stop = session["stops"][i + 1]
            segment_time = end_stop.get("time_from_prev", 5.0)  # minutes

            # Number of position updates for this segment
            num_updates = max(int(segment_time / 0.5), 5)  # Update every 0.5 sim-minutes
            update_interval = (segment_time * simulation_speed) / num_updates

            session["current_stop_index"] = i

            for step in range(num_updates):
                if self.active_sessions.get(job_id, {}).get("status") == "cancelled":
                    break

                fraction = step / num_updates
                lat, lon = interpolate_position(
                    (start_stop["latitude"], start_stop["longitude"]),
                    (end_stop["latitude"], end_stop["longitude"]),
                    fraction,
                )

                # Update session state
                session["current_lat"] = lat
                session["current_lon"] = lon
                elapsed_stops = i + fraction
                session["progress_pct"] = round(
                    (elapsed_stops / (len(stops) - 1)) * 100, 1
                )

                # Check for simulated delays (random - ~10% chance at each major update)
                if step == num_updates // 2 and not session["delay_detected"]:
                    import random
                    if random.random() < 0.1:  # 10% chance of delay
                        session["delay_detected"] = True
                        delay_msg = {
                            "type": "delay_alert",
                            "job_id": job_id,
                            "message": "⚠️ Traffic congestion detected! Considering re-route...",
                            "current_stop": start_stop.get("location_name", ""),
                            "next_stop": end_stop.get("location_name", ""),
                        }
                        await self._broadcast(job_id, delay_msg)

                        # Trigger re-routing callback if registered
                        if self.reroute_callback:
                            await self.reroute_callback(job_id, i, stops[i:])

                # Broadcast position update
                update = {
                    "type": "position_update",
                    "job_id": job_id,
                    "latitude": lat,
                    "longitude": lon,
                    "progress_pct": session["progress_pct"],
                    "current_stop_index": i,
                    "next_stop": end_stop.get("location_name", f"Stop {i+1}"),
                    "status": "moving",
                }
                await self._broadcast(job_id, update)
                await asyncio.sleep(update_interval)

            # Arrived at stop
            arrival_update = {
                "type": "stop_arrival",
                "job_id": job_id,
                "stop_index": i + 1,
                "location_name": end_stop.get("location_name", f"Stop {i+1}"),
                "latitude": end_stop["latitude"],
                "longitude": end_stop["longitude"],
                "status": "delivered",
            }
            await self._broadcast(job_id, arrival_update)
            await asyncio.sleep(1.0)  # Brief pause at each stop
            
            # Increment stop index
            session["current_stop_index"] += 1

        if self.active_sessions.get(job_id, {}).get("status") == "cancelled":
            return

        # Delivery complete
        session = self.active_sessions.get(job_id, {})
        session["status"] = "completed"
        session["progress_pct"] = 100.0

        completion = {
            "type": "delivery_complete",
            "job_id": job_id,
            "message": "🎉 All deliveries completed successfully!",
            "total_stops": len(session["stops"]),
            "was_rerouted": session.get("rerouted", False),
        }
        await self._broadcast(job_id, completion)

    def get_status(self, job_id: int) -> Optional[Dict]:
        """Get current tracking status for a job."""
        session = self.active_sessions.get(job_id)
        if not session:
            return None

        return {
            "job_id": job_id,
            "status": session["status"],
            "progress_pct": session["progress_pct"],
            "current_lat": session["current_lat"],
            "current_lon": session["current_lon"],
            "current_stop_index": session["current_stop_index"],
            "total_stops": session["total_stops"],
            "delay_detected": session["delay_detected"],
            "rerouted": session.get("rerouted", False),
            "awaiting_prompt_response": session.get("awaiting_prompt_response", False),
        }

    def stop_tracking(self, job_id: int):
        """Cancel tracking for a job."""
        if job_id in self.active_sessions:
            self.active_sessions[job_id]["status"] = "cancelled"
            self.active_sessions[job_id]["awaiting_prompt_response"] = False

    def resume(self, job_id: int):
        """Resume tracking after prompt."""
        if job_id in self.active_sessions:
            self.active_sessions[job_id]["awaiting_prompt_response"] = False
            
    def update_route(self, job_id: int, new_stops: List[Dict]):
        """Dynamically replace remaining route stops."""
        if job_id in self.active_sessions:
            session = self.active_sessions[job_id]
            curr_i = session["current_stop_index"]
            
            # Keep stops UP TO and INCLUDING the current stop
            # Append new stops which are the forthcoming destinations
            session["stops"] = session["stops"][:curr_i + 1] + new_stops
            session["total_stops"] = len(session["stops"])
            session["rerouted"] = True
            
            # Broadcast the updated route geometry to clients
            asyncio.create_task(self._broadcast(job_id, {
                "type": "route_updated",
                "stops": session["stops"]
            }))
            
            # Recalculate progress percentage base
            session["progress_pct"] = round((curr_i / (session["total_stops"] - 1)) * 100, 1)

    def add_websocket(self, job_id: int, websocket):
        """Register a WebSocket connection for a job."""
        if job_id not in self.websocket_connections:
            self.websocket_connections[job_id] = []
        self.websocket_connections[job_id].append(websocket)

    def remove_websocket(self, job_id: int, websocket):
        """Remove a WebSocket connection."""
        if job_id in self.websocket_connections:
            self.websocket_connections[job_id] = [
                ws for ws in self.websocket_connections[job_id] if ws != websocket
            ]

    async def _broadcast(self, job_id: int, message: Dict):
        """Broadcast message to all WebSocket connections for a job."""
        if job_id not in self.websocket_connections:
            return

        dead_connections = []
        for ws in self.websocket_connections[job_id]:
            try:
                await ws.send_json(message)
            except Exception:
                dead_connections.append(ws)

        # Clean up dead connections
        for ws in dead_connections:
            self.remove_websocket(job_id, ws)
