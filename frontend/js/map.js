/**
 * 🗺️ Map Module — Leaflet.js Map Initialization & Route Visualization
 * Handles all map interactions: markers, route lines, vehicle tracking.
 */

let map = null;
let markersLayer = null;
let routeLayer = null;
let warehouseMarker = null;
let vehicleMarker = null;

// Route colors for each algorithm
const ROUTE_COLORS = {
    dijkstra: '#667eea',  // Blue
    astar: '#48bb78',     // Green
    vrp: '#9f7aea',       // Purple
};

// ================================
// INITIALIZE MAP
// ================================
function initMap() {
    // Create map centered on Pune, India
    map = L.map('map', {
        center: [18.5204, 73.8567],
        zoom: 12,
        zoomControl: true,
        attributionControl: true,
    });

    // Use CartoDB Dark Matter tiles for premium dark look
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/">CARTO</a>',
        subdomains: 'abcd',
        maxZoom: 19,
    }).addTo(map);

    // Initialize layers
    markersLayer = L.layerGroup().addTo(map);
    routeLayer = L.layerGroup().addTo(map);

    // Load warehouse marker
    loadWarehouseMarker();

    console.log('🗺️ Map initialized');
}

// ================================
// WAREHOUSE MARKER
// ================================
async function loadWarehouseMarker() {
    try {
        const data = await api('/api/warehouse');
        if (data) {
            const warehouseIcon = L.divIcon({
                className: 'warehouse-marker-wrapper',
                html: `<div class="warehouse-marker">🏭</div>`,
                iconSize: [36, 36],
                iconAnchor: [18, 18],
                popupAnchor: [0, -20],
            });

            warehouseMarker = L.marker([data.latitude, data.longitude], {
                icon: warehouseIcon,
                zIndexOffset: 1000,
            })
            .bindPopup(`
                <div class="popup-content">
                    <strong>🏭 ${data.name}</strong>
                    <div class="popup-detail">Warehouse / Depot</div>
                    <div class="popup-detail">${data.latitude.toFixed(4)}, ${data.longitude.toFixed(4)}</div>
                </div>
            `)
            .addTo(map);
        }
    } catch (e) {
        console.error('Failed to load warehouse:', e);
    }
}

// ================================
// UPDATE DELIVERY MARKERS
// ================================
function updateMapMarkers() {
    if (!markersLayer) return;
    markersLayer.clearLayers();

    const priorityColors = {
        high: '#fc5c7d',
        medium: '#f6d365',
        low: '#48bb78',
    };

    locations.forEach((loc, index) => {
        const color = priorityColors[loc.priority] || '#667eea';

        const icon = L.divIcon({
            className: 'custom-marker',
            html: `
                <div style="
                    width: 28px; height: 28px; border-radius: 50%;
                    background: ${color}; border: 3px solid white;
                    display: flex; align-items: center; justify-content: center;
                    font-size: 12px; font-weight: 700; color: white;
                    box-shadow: 0 3px 10px ${color}66;
                ">${index + 1}</div>
            `,
            iconSize: [28, 28],
            iconAnchor: [14, 14],
            popupAnchor: [0, -16],
        });

        L.marker([loc.latitude, loc.longitude], { icon })
            .bindPopup(`
                <div class="popup-content">
                    <strong>📦 ${loc.name}</strong>
                    <div class="popup-detail">Priority: ${loc.priority.toUpperCase()}</div>
                    <div class="popup-detail">Weight: ${loc.demand_kg} kg</div>
                    <div class="popup-detail">Window: ${loc.time_window_start} - ${loc.time_window_end}</div>
                    <div class="popup-detail">${loc.latitude.toFixed(4)}, ${loc.longitude.toFixed(4)}</div>
                </div>
            `)
            .addTo(markersLayer);
    });
}

// ================================
// PAN TO LOCATION
// ================================
function panToLocation(lat, lng) {
    if (map) {
        map.flyTo([lat, lng], 15, { duration: 0.8 });
    }
}

// ================================
// DRAW OPTIMIZED ROUTE
// ================================
function drawOptimizedRoute(result) {
    routeLayer.clearLayers();

    const color = ROUTE_COLORS[result.algorithm] || '#667eea';

    // Draw route from OSRM geometry if available
    if (result.geometry && result.geometry.coordinates) {
        const coords = result.geometry.coordinates.map(c => [c[1], c[0]]);
        const routeLine = L.polyline(coords, {
            color: color,
            weight: 4,
            opacity: 0.9,
            dashArray: null,
            lineCap: 'round',
            lineJoin: 'round',
        }).addTo(routeLayer);

        // Animated dashed overlay
        L.polyline(coords, {
            color: 'white',
            weight: 2,
            opacity: 0.3,
            dashArray: '10, 15',
            lineCap: 'round',
        }).addTo(routeLayer);

        // Fit map to route bounds
        map.fitBounds(routeLine.getBounds(), { padding: [60, 60] });
    } else {
        // Fallback: draw straight lines between stops
        drawStraightRoute(result.route, color);
    }

    // Add stop sequence markers
    addStopSequenceMarkers(result.route, color);
}

// ================================
// DRAW STRAIGHT ROUTE (FALLBACK)
// ================================
function drawStraightRoute(route, color) {
    if (!route || !route.stops) return;

    const coords = route.stops.map(s => [s.latitude, s.longitude]);

    const routeLine = L.polyline(coords, {
        color: color,
        weight: 4,
        opacity: 0.8,
        dashArray: '8, 12',
        lineCap: 'round',
    }).addTo(routeLayer);

    map.fitBounds(routeLine.getBounds(), { padding: [60, 60] });
}

// ================================
// ADD STOP SEQUENCE MARKERS
// ================================
function addStopSequenceMarkers(route, color) {
    if (!route || !route.stops) return;

    route.stops.forEach((stop, i) => {
        if (i === 0 || i === route.stops.length - 1) return; // Skip depot

        const seqIcon = L.divIcon({
            className: 'seq-marker',
            html: `
                <div style="
                    width: 22px; height: 22px; border-radius: 50%;
                    background: ${color}; border: 2px solid white;
                    display: flex; align-items: center; justify-content: center;
                    font-size: 10px; font-weight: 800; color: white;
                    box-shadow: 0 2px 8px ${color}66;
                    position: relative; z-index: 500;
                ">${i}</div>
            `,
            iconSize: [22, 22],
            iconAnchor: [11, 11],
        });

        L.marker([stop.latitude, stop.longitude], { icon: seqIcon, zIndexOffset: 500 })
            .addTo(routeLayer);
    });
}

// ================================
// DRAW COMPARISON ROUTES (MULTIPLE)
// ================================
function drawComparisonRoutes(result) {
    routeLayer.clearLayers();

    const rankings = result.comparison.rankings || [];
    let allBounds = [];

    rankings.forEach((r, index) => {
        const algo = r.route.algorithm;
        const color = ROUTE_COLORS[algo] || '#667eea';
        const opacity = index === 0 ? 0.9 : 0.5;
        const weight = index === 0 ? 5 : 3;

        if (r.geometry && r.geometry.coordinates) {
            const coords = r.geometry.coordinates.map(c => [c[1], c[0]]);
            const line = L.polyline(coords, {
                color: color,
                weight: weight,
                opacity: opacity,
                dashArray: index === 0 ? null : '8, 12',
            }).addTo(routeLayer);

            allBounds.push(...coords);
        } else if (r.route.stops) {
            const coords = r.route.stops.map(s => [s.latitude, s.longitude]);
            L.polyline(coords, {
                color: color,
                weight: weight,
                opacity: opacity,
                dashArray: '8, 12',
            }).addTo(routeLayer);
            allBounds.push(...coords);
        }
    });

    if (allBounds.length > 0) {
        map.fitBounds(allBounds, { padding: [60, 60] });
    }

    // Add legend
    addRouteLegend(rankings);
}

// ================================
// MAP LEGEND
// ================================
function addRouteLegend(rankings) {
    // Remove existing legend
    const existing = document.querySelector('.map-legend');
    if (existing) existing.remove();

    const legend = document.createElement('div');
    legend.className = 'map-legend';
    legend.style.cssText = `
        position: absolute; bottom: 24px; left: 16px; z-index: 1000;
        background: rgba(30, 33, 48, 0.9); backdrop-filter: blur(12px);
        border: 1px solid rgba(255,255,255,0.08); border-radius: 10px;
        padding: 12px 16px; font-size: 12px;
    `;

    legend.innerHTML = rankings.map((r, i) => {
        const color = ROUTE_COLORS[r.route.algorithm] || '#667eea';
        const label = r.route.algorithm.toUpperCase();
        return `
            <div style="display:flex; align-items:center; gap:8px; margin:4px 0;">
                <div style="width:20px; height:3px; background:${color}; border-radius:2px;${i > 0 ? ' opacity:0.5;' : ''}"></div>
                <span style="color:${i === 0 ? '#38b2ac' : '#8b8fa3'}; font-weight:${i === 0 ? '600' : '400'}">
                    ${label} ${i === 0 ? '(Best)' : `(#${i + 1})`}
                </span>
            </div>
        `;
    }).join('');

    document.getElementById('map-container').appendChild(legend);
}

// ================================
// VEHICLE MARKER FOR TRACKING
// ================================
function updateVehiclePosition(lat, lng) {
    if (!vehicleMarker) {
        const vehicleIcon = L.divIcon({
            className: 'vehicle-marker',
            html: '🚛',
            iconSize: [32, 32],
            iconAnchor: [16, 16],
        });
        vehicleMarker = L.marker([lat, lng], {
            icon: vehicleIcon,
            zIndexOffset: 2000,
        }).addTo(map);
    } else {
        vehicleMarker.setLatLng([lat, lng]);
    }

    // Smooth pan to follow vehicle
    map.panTo([lat, lng], { animate: true, duration: 0.5 });
}

function removeVehicleMarker() {
    if (vehicleMarker) {
        map.removeLayer(vehicleMarker);
        vehicleMarker = null;
    }
}

// ================================
// CLEAR ROUTES
// ================================
function clearRoutes() {
    routeLayer.clearLayers();
    removeVehicleMarker();
    const legend = document.querySelector('.map-legend');
    if (legend) legend.remove();
}
