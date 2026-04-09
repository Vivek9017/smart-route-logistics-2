/**
 * 🚀 Smart Route Logistics — Main Application Logic
 * Handles API communication, UI interactions, and data management.
 */

// --- API Base URL ---
const API_BASE = '';

// --- State ---
let locations = [];
let vehicles = [];
let currentJobId = null;
let currentOptResult = null;

// ================================
// API HELPER
// ================================
async function api(endpoint, options = {}) {
    try {
        const url = `${API_BASE}${endpoint}`;
        const config = {
            headers: { 'Content-Type': 'application/json' },
            ...options,
        };
        if (config.body && typeof config.body === 'object') {
            config.body = JSON.stringify(config.body);
        }
        const response = await fetch(url, config);
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.detail || 'API request failed');
        }
        return data;
    } catch (error) {
        console.error('API Error:', error);
        showToast(error.message, 'error');
        throw error;
    }
}

// ================================
// TOAST NOTIFICATIONS
// ================================
function showToast(message, type = 'info', duration = 4000) {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;

    const icons = { success: '✅', error: '❌', info: 'ℹ️', warning: '⚠️' };
    toast.innerHTML = `<span>${icons[type] || 'ℹ️'}</span><span>${message}</span>`;

    container.appendChild(toast);

    setTimeout(() => {
        toast.classList.add('toast-exit');
        setTimeout(() => toast.remove(), 300);
    }, duration);
}

// ================================
// TAB NAVIGATION
// ================================
document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        // Deactivate all tabs
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

        // Activate selected tab
        btn.classList.add('active');
        const tabId = btn.getAttribute('data-tab');
        document.getElementById(tabId).classList.add('active');
    });
});

// ================================
// LOAD INITIAL DATA
// ================================
async function loadLocations() {
    try {
        const data = await api('/api/deliveries');
        locations = data.deliveries;
        renderLocationsList();
        updateMapMarkers();
        document.querySelector('#stat-locations .stat-value').textContent = locations.length;
        
        // Populate target dropdown and checklist
        const targetSelect = document.getElementById('opt-target');
        const checklist = document.getElementById('opt-locations-checklist');
        
        let targetHtml = '<option value="">Select Target Location...</option>';
        let checklistHtml = '';
        
        locations.forEach(loc => {
            targetHtml += `<option value="${loc.id}">📦 ${loc.name}</option>`;
            checklistHtml += `
                <label style="display: flex; gap: 8px; align-items: center; margin-bottom: 5px; cursor: pointer;">
                    <input type="checkbox" name="opt-location-item" value="${loc.id}" checked>
                    ${loc.name}
                </label>
            `;
        });
        
        if (targetSelect) targetSelect.innerHTML = targetHtml;
        if (checklist) checklist.innerHTML = checklistHtml;
    } catch (e) {
        console.error('Failed to load locations:', e);
    }
}

async function loadVehicles() {
    try {
        const data = await api('/api/vehicles');
        vehicles = data.vehicles;
        const select = document.getElementById('opt-vehicle');
        select.innerHTML = vehicles.map(v =>
            `<option value="${v.id}">🚛 ${v.name} (${v.capacity_kg}kg)</option>`
        ).join('');
    } catch (e) {
        console.error('Failed to load vehicles:', e);
    }
}

async function loadWeather() {
    try {
        const data = await api('/api/weather/route-check');
        if (data.locations && data.locations.length > 0) {
            const w = data.locations[0]; // Warehouse weather
            const badge = document.getElementById('weather-badge');
            const weatherIcons = {
                'Clear': '☀️', 'Clouds': '☁️', 'Rain': '🌧️',
                'Drizzle': '🌦️', 'Thunderstorm': '⛈️', 'Snow': '❄️',
                'Mist': '🌫️', 'Fog': '🌫️', 'Haze': '🌫️',
            };
            badge.querySelector('.weather-icon').textContent = weatherIcons[w.condition] || '☀️';
            document.getElementById('weather-text').textContent =
                `${w.temperature_c}°C ${w.condition}`;
        }
    } catch (e) {
        document.getElementById('weather-text').textContent = 'Pune, India';
    }
}

// ================================
// RENDER LOCATIONS LIST
// ================================
function renderLocationsList() {
    const container = document.getElementById('locations-list');
    if (locations.length === 0) {
        container.innerHTML = '<div class="loading-shimmer">No locations yet. Add one below!</div>';
        return;
    }

    container.innerHTML = locations.map(loc => `
        <div class="location-card" onclick="panToLocation(${loc.latitude}, ${loc.longitude})" title="${loc.address || ''}">
            <div class="priority-badge priority-${loc.priority}"></div>
            <div class="location-info">
                <div class="name">${loc.name}</div>
                <div class="coords">${loc.latitude.toFixed(4)}, ${loc.longitude.toFixed(4)}</div>
            </div>
            <span class="demand-tag">${loc.demand_kg}kg</span>
            <button class="delete-btn" onclick="event.stopPropagation(); deleteLocation(${loc.id})" title="Delete">✕</button>
        </div>
    `).join('');
}

// ================================
// ADD LOCATION
// ================================
document.getElementById('add-location-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const name = document.getElementById('loc-name').value.trim();
    const lat = parseFloat(document.getElementById('loc-lat').value);
    const lng = parseFloat(document.getElementById('loc-lng').value);
    const priority = document.getElementById('loc-priority').value;
    const demand = parseFloat(document.getElementById('loc-demand').value);

    if (!name || isNaN(lat) || isNaN(lng)) {
        showToast('Please fill in all required fields', 'warning');
        return;
    }

    const btn = document.getElementById('btn-add-location');
    btn.classList.add('loading');

    try {
        await api('/api/deliveries', {
            method: 'POST',
            body: {
                name,
                latitude: lat,
                longitude: lng,
                priority,
                demand_kg: demand,
            },
        });
        showToast(`Location "${name}" added successfully!`, 'success');
        e.target.reset();
        await loadLocations();
    } catch (err) {
        // Error already shown by api()
    } finally {
        btn.classList.remove('loading');
    }
});

// ================================
// AUTO-FETCH COORDINATES (Geocoding)
// ================================
document.getElementById('loc-name').addEventListener('blur', async (e) => {
    const name = e.target.value.trim();
    if (!name) return;
    
    // Check if coords are already filled manually
    const currentLat = document.getElementById('loc-lat').value;
    const currentLng = document.getElementById('loc-lng').value;
    if (currentLat && currentLng) return;

    try {
        showToast(`Looking up coordinates for "${name}"...`, 'info', 2000);
        // Using OpenStreetMap Nominatim for free geocoding
        // We append ', Pune' to bias results to the correct city as requested
        const query = encodeURIComponent(name + ', Pune, India');
        const response = await fetch(`https://nominatim.openstreetmap.org/search?q=${query}&format=json&limit=1`, {
            headers: { 'Accept-Language': 'en' }
        });
        const data = await response.json();
        
        if (data && data.length > 0) {
            document.getElementById('loc-lat').value = parseFloat(data[0].lat).toFixed(4);
            document.getElementById('loc-lng').value = parseFloat(data[0].lon).toFixed(4);
            showToast(`Found coordinates for "${name}"`, 'success');
            
            // Pan map to preview location
            if (window.map) {
                window.map.flyTo([data[0].lat, data[0].lon], 13);
            }
        } else {
            showToast(`Could not automatically find coordinates for "${name}"`, 'warning');
        }
    } catch (err) {
        console.error('Geocoding error:', err);
    }
});

// ================================
// DELETE LOCATION
// ================================
async function deleteLocation(id) {
    try {
        await api(`/api/deliveries/${id}`, { method: 'DELETE' });
        showToast('Location deleted', 'success');
        await loadLocations();
    } catch (e) {
        // Error shown by api()
    }
}

// ================================
// ADD VEHICLE
// ================================
document.getElementById('add-vehicle-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const name = document.getElementById('veh-name').value.trim();
    const capacity = parseFloat(document.getElementById('veh-capacity').value);
    const fuel = parseFloat(document.getElementById('veh-fuel').value);

    if (!name || isNaN(capacity) || isNaN(fuel)) {
        showToast('Please fill in all required fields', 'warning');
        return;
    }

    const btn = document.getElementById('btn-add-vehicle');
    btn.classList.add('loading');

    try {
        await api('/api/vehicles', {
            method: 'POST',
            body: {
                name,
                capacity_kg: capacity,
                fuel_consumption: fuel,
                max_speed_kmh: 60, // default
            },
        });
        showToast(`Vehicle "${name}" added successfully!`, 'success');
        e.target.reset();
        await loadVehicles();
    } catch (err) {
        // Error shown by api()
    } finally {
        btn.classList.remove('loading');
    }
});

// ================================
// OPTIMIZE UI LOGIC
// ================================
const optAlgorithmSelect = document.getElementById('opt-algorithm');
if (optAlgorithmSelect) {
    optAlgorithmSelect.addEventListener('change', (e) => {
        const targetGroup = document.getElementById('target-loc-group');
        if (e.target.value === 'dynamic_backhaul') {
            targetGroup.style.display = 'block';
            document.getElementById('opt-target').required = true;
        } else {
            targetGroup.style.display = 'none';
            document.getElementById('opt-target').required = false;
        }
    });
}

// ================================
// OPTIMIZE ROUTE
// ================================
async function optimizeRoute() {
    const vehicleId = document.getElementById('opt-vehicle').value;
    const algorithm = document.getElementById('opt-algorithm').value;
    const targetLocationId = document.getElementById('opt-target').value;

    if (!vehicleId) {
        showToast('Please select a vehicle', 'warning');
        return;
    }
    
    if (algorithm === 'dynamic_backhaul' && !targetLocationId) {
        showToast('Please select a Target Location for backhauling', 'warning');
        return;
    }

    const btn = document.getElementById('btn-optimize');
    btn.classList.add('loading');

    // Get selected location IDs
    const checkedBoxes = document.querySelectorAll('input[name="opt-location-item"]:checked');
    const selectedLocationIds = Array.from(checkedBoxes).map(cb => parseInt(cb.value));

    if (selectedLocationIds.length === 0) {
        showToast('Please select at least one delivery location', 'warning');
        btn.classList.remove('loading');
        return;
    }

    try {
        const payload = {
            vehicle_id: parseInt(vehicleId),
            algorithm: algorithm,
            location_ids: selectedLocationIds,
        };
        
        if (algorithm === 'dynamic_backhaul') {
            payload.target_location_id = parseInt(targetLocationId);
        }

        const result = await api('/api/optimize', {
            method: 'POST',
            body: payload,
        });

        currentOptResult = result;
        currentJobId = result.job_id;

        // Update stats overlay
        document.querySelector('#stat-distance .stat-value').textContent =
            `${result.summary.total_distance_km} km`;
        document.querySelector('#stat-time .stat-value').textContent =
            result.summary.total_time;
        document.querySelector('#stat-cost .stat-value').textContent =
            `₹${result.summary.fuel_cost_inr}`;

        // Draw route on map
        drawOptimizedRoute(result);

        // Show results panel
        renderOptimizationResults(result);

        // Auto-fill tracking job ID
        document.getElementById('track-job-id').value = result.job_id;

        showToast(
            `Route optimized! ${result.summary.total_distance_km} km, ${result.summary.total_time}`,
            'success'
        );
    } catch (e) {
        // Error shown by api()
    } finally {
        btn.classList.remove('loading');
    }
}

// ================================
// COMPARE ALGORITHMS
// ================================
async function compareAlgorithms() {
    const vehicleId = document.getElementById('opt-vehicle').value;
    if (!vehicleId) {
        showToast('Please select a vehicle', 'warning');
        return;
    }

    const btn = document.getElementById('btn-compare');
    btn.classList.add('loading');

    try {
        const result = await api('/api/optimize/compare', {
            method: 'POST',
            body: {
                vehicle_id: parseInt(vehicleId),
                location_ids: [],
            },
        });

        renderComparisonResults(result);
        drawComparisonRoutes(result);

        showToast('Algorithm comparison complete!', 'success');
    } catch (e) {
        // Error shown by api()
    } finally {
        btn.classList.remove('loading');
    }
}

// ================================
// RENDER OPTIMIZATION RESULTS
// ================================
function renderOptimizationResults(result) {
    const section = document.getElementById('results-section');
    const content = document.getElementById('results-content');
    section.style.display = 'block';
    document.getElementById('comparison-section').style.display = 'none';

    const algoNames = {
        dijkstra: '🔵 Dijkstra',
        astar: '🟢 A*',
        vrp: '🟣 VRP',
        dynamic_backhaul: '🟠 Dynamic Backhaul',
    };

    const stops = result.route.stops || [];

    content.innerHTML = `
        <div class="result-card best">
            <div class="result-header">
                <span class="result-algo-name">${algoNames[result.algorithm] || result.algorithm}</span>
                <span class="result-rank rank-1">✅ Best</span>
            </div>
            <div class="result-metrics">
                <div class="metric">
                    <span class="metric-value">${result.summary.total_distance_km} km</span>
                    <span class="metric-label">Distance</span>
                </div>
                <div class="metric">
                    <span class="metric-value">${result.summary.total_time}</span>
                    <span class="metric-label">ETA</span>
                </div>
                <div class="metric">
                    <span class="metric-value">₹${result.summary.fuel_cost_inr}</span>
                    <span class="metric-label">Fuel Cost</span>
                </div>
                <div class="metric">
                    <span class="metric-value">${result.summary.weather}</span>
                    <span class="metric-label">Weather</span>
                </div>
            </div>
            <div class="route-stops-list">
                ${stops.map((s, i) => `
                    <div class="route-stop-item">
                        <span class="stop-number">${i + 1}</span>
                        <span>${s.name}</span>
                        ${i > 0 ? `<span class="stop-arrow">← ${s.distance_from_prev} km</span>` : ''}
                    </div>
                `).join('')}
            </div>
        </div>
        <button class="btn btn-success" onclick="document.querySelector('[data-tab=tracking-tab]').click(); document.getElementById('track-job-id').value=${result.job_id};" style="width:100%">
            🚛 Track This Delivery (Job #${result.job_id})
        </button>
    `;
}

// ================================
// RENDER COMPARISON RESULTS
// ================================
function renderComparisonResults(result) {
    const section = document.getElementById('comparison-section');
    const content = document.getElementById('comparison-content');
    section.style.display = 'block';
    document.getElementById('results-section').style.display = 'none';

    const rankings = result.comparison.rankings || [];

    const algoNames = {
        dijkstra: '🔵 Dijkstra',
        astar: '🟢 A*',
        vrp: '🟣 VRP',
    };

    content.innerHTML = rankings.map((r, i) => `
        <div class="result-card ${i === 0 ? 'best' : ''}">
            <div class="result-header">
                <span class="result-algo-name">${algoNames[r.route.algorithm] || r.route.algorithm}</span>
                <span class="result-rank rank-${i + 1}">#${i + 1}${i === 0 ? ' Best' : ''}</span>
            </div>
            <div class="result-metrics">
                <div class="metric">
                    <span class="metric-value">${r.route.total_distance_km} km</span>
                    <span class="metric-label">Distance</span>
                </div>
                <div class="metric">
                    <span class="metric-value">${r.adjusted_time_min} min</span>
                    <span class="metric-label">Time</span>
                </div>
                <div class="metric">
                    <span class="metric-value">₹${r.fuel_cost_inr}</span>
                    <span class="metric-label">Fuel Cost</span>
                </div>
                <div class="metric">
                    <span class="metric-value">${r.score}</span>
                    <span class="metric-label">Score</span>
                </div>
            </div>
        </div>
    `).join('');

    // Draw comparison chart
    drawComparisonChart(rankings);
}

// ================================
// INITIALIZATION
// ================================
document.addEventListener('DOMContentLoaded', async () => {
    console.log('🚀 Smart Route Logistics initializing...');

    // Initialize map FIRST so layers are ready for markers
    initMap();

    // Then load data in parallel
    await Promise.all([
        loadLocations(),
        loadVehicles(),
        loadWeather(),
    ]);

    console.log('✅ Application ready!');
});
