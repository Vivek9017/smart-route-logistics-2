# 🚀 Smart Route Logistics using Agentic AI

An intelligent logistics system that optimizes delivery routes from a warehouse to multiple locations using **AI-powered agents**. Built with FastAPI, NetworkX, and Leaflet.js.

## ✨ Features

- **🧠 5 AI Agents**: Planner, Data, Decision, Monitoring, Re-routing
- **🧮 3 Algorithms**: Dijkstra, A*, Vehicle Routing Problem (VRP)
- **🌤️ Real-time Weather**: OpenWeatherMap integration with fallback
- **🗺️ Interactive Map**: Leaflet.js with dark theme and route visualization
- **📍 Live Tracking**: WebSocket-based vehicle tracking simulation
- **🔄 Dynamic Re-routing**: Automatic re-routing on delays
- **📊 Algorithm Comparison**: Side-by-side performance analysis

## 🏗️ Architecture

```
                    ┌─────────────────┐
                    │   Frontend UI   │
                    │ (Leaflet + JS)  │
                    └────────┬────────┘
                             │
                    ┌────────▼────────┐
                    │   FastAPI API   │
                    │   + WebSocket   │
                    └────────┬────────┘
                             │
              ┌──────────────┼──────────────┐
              │              │              │
     ┌────────▼──┐  ┌───────▼───┐  ┌──────▼──────┐
     │  Planner  │  │   Data    │  │  Decision   │
     │  Agent    │  │   Agent   │  │   Agent     │
     └───────────┘  └───────────┘  └─────────────┘
              │              │              │
     ┌────────▼──┐  ┌───────▼───┐
     │ Monitoring│  │ Re-routing│
     │  Agent    │  │   Agent   │
     └───────────┘  └───────────┘
```

## 🚀 Quick Start

### 1. Install Dependencies
```bash
cd "Smart Route Logistics"
pip install -r backend/requirements.txt
```

### 2. Configure (Optional)
Edit `.env` to add your OpenWeatherMap API key:
```
OPENWEATHER_API_KEY=your_key_here
```

### 3. Run the Server
```bash
python -m uvicorn backend.main:app --reload --port 8000
```

### 4. Open the Dashboard
Visit: **http://localhost:8000**

## 🔧 Tech Stack

| Component | Technology |
|-----------|-----------|
| Backend | Python, FastAPI |
| AI/Logic | NetworkX, NumPy |
| Frontend | HTML, CSS, JavaScript |
| Map | Leaflet.js + CartoDB Dark |
| Database | SQLite (SQLAlchemy) |
| Real-time | WebSockets |
| Weather API | OpenWeatherMap |
| Routing API | OSRM (Open Source) |

## 📖 API Documentation

Once the server is running, visit: **http://localhost:8000/docs**

## 👤 Author

Built as a college project demonstrating Agentic AI in logistics.
