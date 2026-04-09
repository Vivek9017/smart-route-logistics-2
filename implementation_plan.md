# Smart Route Logistics using Agentic AI — Implementation Plan

## Overview

Build an intelligent logistics system with **5 AI agents** that optimizes delivery routes from a warehouse to multiple locations, uses real-time weather data, supports dynamic re-routing, and minimizes delivery time and fuel cost.

## Architecture Diagram

```mermaid
graph TB
    subgraph Frontend["🖥️ Frontend (HTML/CSS/JS + Leaflet.js)"]
        UI[Dashboard UI]
        MAP[Interactive Map]
        TRACK[Live Tracking Panel]
    end

    subgraph API["⚡ FastAPI Backend"]
        EP[API Endpoints]
        WS[WebSocket Server]
    end

    subgraph Agents["🧠 Agentic AI Layer"]
        PA[Planner Agent<br/>Dijkstra / A* / VRP]
        DA[Data Agent<br/>Traffic & Weather]
        DEA[Decision Agent<br/>Route Scorer]
        MA[Monitoring Agent<br/>Delivery Tracker]
        RA[Re-routing Agent<br/>Dynamic Updates]
    end

    subgraph Data["💾 Data Layer"]
        DB[(SQLite Database)]
        CACHE[In-Memory Cache]
    end

    subgraph External["🌐 External APIs"]
        OW[OpenWeatherMap API]
        OSRM[OSRM API<br/>Open Source Routing]
    end

    UI --> EP
    MAP --> EP
    TRACK --> WS
    EP --> PA
    EP --> DA
    EP --> DEA
    EP --> MA
    EP --> RA
    DA --> OW
    DA --> OSRM
    PA --> DB
    MA --> WS
    RA --> PA
    DEA --> CACHE
```

## User Review Required

> [!IMPORTANT]
> **API Keys:** The project uses **OpenWeatherMap** (free tier, 60 calls/min) for weather data and **OSRM** (free, no key required) for real-world road routing. No Google Maps API key is needed — this avoids billing setup while providing the same functionality.

> [!IMPORTANT]
> **Database Choice:** Using **SQLite** instead of MongoDB/MySQL for zero-setup simplicity. The schema is relational and lightweight — perfect for a college project. Can be swapped to PostgreSQL/MySQL later with minimal changes.

> [!IMPORTANT]
> **Map Visualization:** Using **Leaflet.js** with OpenStreetMap tiles (100% free) instead of Google Maps. Provides the same interactive map experience with route drawing, markers, and animations — no API key needed.

---

## Proposed Changes

### Project Folder Structure

```
Smart Route Logistics/
├── backend/
│   ├── main.py                    # FastAPI app entry point
│   ├── config.py                  # Configuration & environment vars
│   ├── requirements.txt           # Python dependencies
│   ├── database/
│   │   ├── __init__.py
│   │   ├── models.py              # SQLAlchemy ORM models
│   │   ├── database.py            # DB connection & session
│   │   └── seed_data.py           # Sample data seeder
│   ├── agents/
│   │   ├── __init__.py
│   │   ├── planner_agent.py       # Dijkstra, A*, VRP algorithms
│   │   ├── data_agent.py          # Real-time traffic & weather
│   │   ├── decision_agent.py      # Route scoring & selection
│   │   ├── monitoring_agent.py    # Delivery tracking via WebSocket
│   │   └── rerouting_agent.py     # Dynamic re-routing logic
│   ├── routes/
│   │   ├── __init__.py
│   │   ├── delivery.py            # Delivery CRUD endpoints
│   │   ├── optimization.py        # Route optimization endpoints
│   │   ├── tracking.py            # Live tracking endpoints
│   │   └── weather.py             # Weather data endpoints
│   └── utils/
│       ├── __init__.py
│       ├── graph_builder.py       # Build NetworkX graph from locations
│       ├── cost_calculator.py     # Fuel & time cost estimation
│       └── helpers.py             # Shared utility functions
├── frontend/
│   ├── index.html                 # Main dashboard page
│   ├── css/
│   │   └── styles.css             # Complete styling
│   ├── js/
│   │   ├── app.js                 # Main app logic & API calls
│   │   ├── map.js                 # Leaflet map initialization & routes
│   │   ├── tracking.js            # WebSocket live tracking
│   │   └── charts.js              # Analytics & charts
│   └── assets/
│       └── (generated images)
├── .env                           # API keys (gitignored)
├── .gitignore
└── README.md
```

---

### Component 1: Backend Foundation

#### [NEW] backend/requirements.txt
Python dependencies: FastAPI, Uvicorn, SQLAlchemy, NetworkX, NumPy, httpx, python-dotenv, websockets, pydantic

#### [NEW] backend/config.py
Environment configuration loading (.env), API URLs, default constants (fuel price, vehicle speed).

#### [NEW] backend/main.py
FastAPI application initialization with CORS middleware, router mounting, startup/shutdown events, WebSocket endpoint.

---

### Component 2: Database Layer

#### [NEW] backend/database/database.py
SQLAlchemy engine setup with SQLite, session management, Base declaration.

#### [NEW] backend/database/models.py
ORM models:
- **Warehouse**: id, name, latitude, longitude
- **DeliveryLocation**: id, name, latitude, longitude, priority (high/medium/low), time_window_start, time_window_end, demand_kg
- **Vehicle**: id, name, capacity_kg, fuel_consumption_per_km, max_speed
- **DeliveryJob**: id, vehicle_id, status, created_at, total_distance, total_time, fuel_cost
- **RouteStop**: id, job_id, location_id, sequence, arrival_eta, status

#### [NEW] backend/database/seed_data.py
Pre-populate with sample data: 1 warehouse (Mumbai), 8 delivery locations across Mumbai, 3 vehicles with different capacities.

---

### Component 3: AI Agents

#### [NEW] backend/agents/planner_agent.py
- **Dijkstra's Algorithm**: Shortest path using NetworkX's built-in implementation
- **A\* Algorithm**: Heuristic-based pathfinding using haversine distance as heuristic
- **VRP Solver**: Basic Vehicle Routing Problem using nearest-neighbor heuristic + 2-opt improvement
- Input: list of locations with coordinates / Output: ordered route with distances

#### [NEW] backend/agents/data_agent.py
- Fetches real-time weather from OpenWeatherMap API for each delivery location
- Fetches road distance/duration from OSRM public API
- Returns structured data with weather conditions, temperature, road conditions
- Caches results for 10 minutes to avoid API rate limits

#### [NEW] backend/agents/decision_agent.py
- Receives candidate routes from Planner Agent
- Receives weather/traffic data from Data Agent
- Scores each route using weighted formula: `score = w1*time + w2*distance + w3*fuel_cost + w4*weather_penalty`
- Considers delivery priorities and time windows
- Returns the best route with explanation

#### [NEW] backend/agents/monitoring_agent.py
- Simulates real-time vehicle movement along the chosen route
- Broadcasts position updates via WebSocket every 2 seconds
- Tracks progress percentage, current location, next stop ETA
- Detects delays and triggers re-routing agent

#### [NEW] backend/agents/rerouting_agent.py
- Monitors for delay conditions (weather alerts, simulated traffic)
- When triggered, gets remaining stops from monitoring agent
- Asks planner agent for new optimized route from current position
- Notifies frontend via WebSocket of route change

---

### Component 4: API Routes

#### [NEW] backend/routes/delivery.py
- `GET /api/deliveries` — List all delivery locations
- `POST /api/deliveries` — Create new delivery location
- `GET /api/vehicles` — List vehicles
- `GET /api/warehouse` — Get warehouse info

#### [NEW] backend/routes/optimization.py
- `POST /api/optimize` — Run route optimization (accepts algorithm choice, vehicle, locations)
- `GET /api/optimize/compare` — Compare all 3 algorithms side-by-side
- Returns: ordered stops, total distance, ETA, fuel cost, route polyline

#### [NEW] backend/routes/tracking.py
- `POST /api/tracking/start/{job_id}` — Start delivery simulation
- `GET /api/tracking/status/{job_id}` — Get current tracking status
- `WebSocket /ws/tracking/{job_id}` — Real-time position stream

#### [NEW] backend/routes/weather.py
- `GET /api/weather/{lat}/{lon}` — Get weather for coordinates
- `GET /api/weather/route-check` — Check weather along entire route

---

### Component 5: Utility Modules

#### [NEW] backend/utils/graph_builder.py
- Builds NetworkX weighted graph from delivery locations
- Edge weights calculated using OSRM real road distances (with haversine fallback)
- Supports both directed and undirected graphs

#### [NEW] backend/utils/cost_calculator.py
- Fuel cost = distance × vehicle_fuel_consumption × fuel_price_per_liter
- Time estimation from OSRM duration or distance/average_speed
- Weather penalty: rain → +15% time, storm → +40% time, snow → +50% time

#### [NEW] backend/utils/helpers.py
- Haversine distance formula
- Coordinate validation
- Time formatting utilities

---

### Component 6: Frontend Dashboard

#### [NEW] frontend/index.html
Single-page dashboard with:
- Header with project branding
- Left sidebar: delivery inputs, vehicle selector, algorithm selector
- Center: Full interactive Leaflet.js map
- Right panel: route results, ETA, fuel cost, weather indicators
- Bottom: live tracking status bar

#### [NEW] frontend/css/styles.css
Premium dark-theme design with:
- Glassmorphism cards
- Gradient accents (teal → purple)
- Smooth animations and transitions
- Responsive grid layout
- Custom scrollbars and form inputs

#### [NEW] frontend/js/app.js
- API communication layer (fetch wrapper)
- Form handling for adding delivery locations
- Trigger optimization and display results
- Tab/panel management

#### [NEW] frontend/js/map.js
- Initialize Leaflet map centered on Mumbai
- Render warehouse marker (special icon)
- Render delivery location markers with tooltips
- Draw optimized route polyline with animation
- Color-coded routes for algorithm comparison

#### [NEW] frontend/js/tracking.js
- WebSocket connection to backend
- Animate vehicle marker along route
- Update progress bar and ETA in real-time
- Show re-routing alerts with notifications

#### [NEW] frontend/js/charts.js
- Route comparison bar charts (distance, time, cost)
- Delivery progress donut chart
- Built with Canvas API (no external chart library)

---

### Component 7: Configuration Files

#### [NEW] .env
Template for API keys and configuration:
```
OPENWEATHER_API_KEY=your_key_here
FUEL_PRICE_PER_LITER=100
DEFAULT_VEHICLE_SPEED_KMH=40
```

#### [NEW] .gitignore
Standard Python + Node gitignore patterns, .env file.

#### [NEW] README.md
Project documentation with setup instructions, architecture overview, screenshots, and usage guide.

---

## Open Questions

> [!IMPORTANT]
> **OpenWeatherMap API Key:** Do you already have an OpenWeatherMap API key? If not, you can get a free one at [openweathermap.org](https://openweathermap.org/api). The app will work without it (using mock weather data as fallback), but real weather data makes the demo more impressive.

> [!NOTE]
> **Sample Location:** The default dataset uses **Mumbai, India** as the warehouse location with delivery points across the city. Would you prefer a different city?

---

## Verification Plan

### Automated Tests
1. **Backend startup**: `uvicorn backend.main:app --reload` — verify server starts without errors
2. **API endpoint tests**: Hit each endpoint with sample data via the frontend
3. **Algorithm correctness**: Compare Dijkstra vs A* output on the sample dataset — both should find optimal paths
4. **WebSocket tracking**: Start a delivery simulation and verify real-time updates in browser console

### Manual Verification
1. Open the frontend in browser and verify the map loads with markers
2. Add delivery locations and run optimization — verify route is drawn on map
3. Compare algorithms side-by-side — verify different results with metrics
4. Start live tracking — verify vehicle marker moves along route
5. Trigger a re-routing scenario — verify route updates dynamically

### Browser Demo
- Record a full demo walkthrough: add locations → optimize → compare algorithms → track delivery → re-route
