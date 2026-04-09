/**
 * 📍 Tracking Module — WebSocket Live Tracking
 * Handles real-time vehicle tracking via WebSocket connection.
 */

let trackingWs = null;
let isTracking = false;

// ================================
// START TRACKING
// ================================
async function startTracking() {
    const jobId = document.getElementById('track-job-id').value;
    if (!jobId) {
        showToast('Please enter a Job ID', 'warning');
        return;
    }

    const btn = document.getElementById('btn-start-tracking');
    btn.classList.add('loading');

    try {
        // Start tracking on the backend
        const result = await api(`/api/tracking/start/${jobId}`, { method: 'POST' });

        showToast(`Tracking started for Job #${jobId}`, 'success');

        // Show tracking status panel
        document.getElementById('tracking-status').style.display = 'block';
        document.getElementById('btn-stop-tracking').disabled = false;
        document.getElementById('btn-start-tracking').disabled = true;
        isTracking = true;

        // Clear previous tracking log
        document.getElementById('tracking-log-entries').innerHTML = '';
        addLogEntry('🚀 Delivery tracking started', 'info');

        // Connect WebSocket
        connectTrackingWebSocket(parseInt(jobId));

    } catch (e) {
        // Error shown by api()
    } finally {
        btn.classList.remove('loading');
    }
}

// ================================
// STOP TRACKING
// ================================
async function stopTracking() {
    const jobId = document.getElementById('track-job-id').value;

    if (trackingWs) {
        trackingWs.close();
        trackingWs = null;
    }

    if (jobId) {
        try {
            await api(`/api/tracking/stop/${jobId}`, { method: 'POST' });
        } catch (e) {
            // Ignore
        }
    }

    isTracking = false;
    document.getElementById('btn-stop-tracking').disabled = true;
    document.getElementById('btn-start-tracking').disabled = false;
    removeVehicleMarker();
    addLogEntry('⏹️ Tracking stopped', 'info');
    showToast('Tracking stopped', 'info');
}

// ================================
// WEBSOCKET CONNECTION
// ================================
function connectTrackingWebSocket(jobId) {
    // Close existing connection
    if (trackingWs) {
        trackingWs.close();
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/tracking/${jobId}`;

    console.log('🔌 Connecting WebSocket:', wsUrl);
    trackingWs = new WebSocket(wsUrl);

    trackingWs.onopen = () => {
        console.log('✅ WebSocket connected');
        addLogEntry('🔌 Connected to tracking server', 'success');

        // Send periodic pings to keep alive
        const pingInterval = setInterval(() => {
            if (trackingWs && trackingWs.readyState === WebSocket.OPEN) {
                trackingWs.send('ping');
            } else {
                clearInterval(pingInterval);
            }
        }, 30000);
    };

    trackingWs.onmessage = (event) => {
        try {
            const data = JSON.parse(event.data);
            handleTrackingUpdate(data);
        } catch (e) {
            console.error('Failed to parse tracking message:', e);
        }
    };

    trackingWs.onclose = () => {
        console.log('🔌 WebSocket disconnected');
        if (isTracking) {
            addLogEntry('🔌 Connection lost. Reconnecting...', 'alert');
            // Auto-reconnect after 3 seconds
            setTimeout(() => {
                if (isTracking) {
                    connectTrackingWebSocket(jobId);
                }
            }, 3000);
        }
    };

    trackingWs.onerror = (error) => {
        console.error('WebSocket error:', error);
        addLogEntry('❌ Connection error', 'alert');
    };
}

// ================================
// HANDLE TRACKING UPDATES
// ================================
function handleTrackingUpdate(data) {
    switch (data.type) {
        case 'position_update':
            handlePositionUpdate(data);
            break;

        case 'stop_arrival':
            handleStopArrival(data);
            break;

        case 'delay_alert':
            handleDelayAlert(data);
            break;

        case 'return_trip_opportunistic':
            handleReturnTripOpportunistic(data);
            break;

        case 'route_updated':
            if (typeof drawStraightRoute === 'function' && typeof addStopSequenceMarkers === 'function') {
                routeLayer.clearLayers();
                drawStraightRoute({ stops: data.stops }, '#ff4757'); 
                addStopSequenceMarkers({ stops: data.stops }, '#ff4757');
            }
            break;

        case 'delivery_complete':
            handleDeliveryComplete(data);
            break;

        case 'pong':
            // Keep-alive response, ignore
            break;

        default:
            console.log('Unknown tracking event:', data.type);
    }
}

// ================================
// POSITION UPDATE
// ================================
function handlePositionUpdate(data) {
    // Update vehicle marker on map
    updateVehiclePosition(data.latitude, data.longitude);

    // Update progress bar
    const progressFill = document.getElementById('tracking-progress-fill');
    const progressText = document.getElementById('tracking-progress-text');
    progressFill.style.width = `${data.progress_pct}%`;
    progressText.textContent = `${data.progress_pct}%`;

    // Update status
    document.getElementById('tracking-status-text').textContent = '🚛 Moving...';
    document.getElementById('tracking-next-stop').textContent = data.next_stop || '—';
}

// ================================
// STOP ARRIVAL
// ================================
function handleStopArrival(data) {
    document.getElementById('tracking-status-text').textContent = '📦 Delivering...';
    document.getElementById('tracking-current-stop').textContent =
        data.location_name || `Stop #${data.stop_index}`;

    addLogEntry(
        `📦 Arrived at: ${data.location_name || 'Stop #' + data.stop_index}`,
        'success'
    );

    showToast(`Delivered to ${data.location_name}`, 'success', 2000);
}

// ================================
// DELAY ALERT
// ================================
function handleDelayAlert(data) {
    document.getElementById('tracking-status-text').textContent = '⚠️ Delay Detected';

    addLogEntry(`⚠️ ${data.message}`, 'alert');
    showToast(data.message, 'warning', 5000);
}

// ================================
// OPPORTUNISTIC ROUTE PROMPT
// ================================
function handleReturnTripOpportunistic(data) {
    document.getElementById('tracking-status-text').textContent = '⚠️ Action Required';
    addLogEntry('👉 ' + data.message, 'alert');
    
    const container = document.getElementById('tracking-status');
    if (document.getElementById('opportunistic-prompt')) return;
    
    const promptDiv = document.createElement('div');
    promptDiv.id = 'opportunistic-prompt';
    promptDiv.style.backgroundColor = 'rgba(255, 165, 0, 0.15)';
    promptDiv.style.border = '1px solid orange';
    promptDiv.style.padding = '15px';
    promptDiv.style.marginTop = '15px';
    promptDiv.style.borderRadius = '8px';
    
    let html = `<h4 style="margin-top:0; margin-bottom:10px;">${data.message}</h4>`;
    html += `<form id="opportunistic-form">`;
    html += `<ul style="margin: 0; padding-left: 20px; margin-bottom: 10px;">`;
    data.available_locations.forEach(loc => {
        html += `
            <li style="margin-bottom: 5px;">
                <strong>${loc.name}</strong> 
                <input type="hidden" name="new-loc" value="${loc.id}">
            </li>
        `;
    });
    html += `</ul>`;
    html += `
        <div style="margin-top: 15px; display: flex; gap: 10px;">
            <button type="submit" class="btn btn-success" style="flex:1">Accept Route Change</button>
            <button type="button" class="btn btn-danger" style="flex:1" onclick="rejectOpportunistic(${data.job_id})">Reject & Return</button>
        </div>
    </form>`;
    
    promptDiv.innerHTML = html;
    container.insertBefore(promptDiv, document.getElementById('tracking-log'));
    
    document.getElementById('opportunistic-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const hiddenInputs = document.querySelectorAll('input[name="new-loc"]');
        const ids = Array.from(hiddenInputs).map(i => parseInt(i.value));
        await sendPromptResponse(data.job_id, true, ids);
    });
}

async function rejectOpportunistic(jobId) {
    await sendPromptResponse(jobId, false, []);
}

async function sendPromptResponse(jobId, accepted, locationIds) {
    const promptDiv = document.getElementById('opportunistic-prompt');
    if (promptDiv) promptDiv.remove();
    
    addLogEntry(accepted ? `✅ Accepted ${locationIds.length} new deliveries!` : `⏭️ Rejected opportunistic deliveries, returning to base.`, 'success');
    document.getElementById('tracking-status-text').textContent = '🚛 Rerouting...';
    
    try {
        await api(`/api/tracking/response/${jobId}`, {
            method: 'POST',
            body: { accepted: accepted, location_ids: locationIds }
        });
    } catch (e) {
        console.error('Failed to send prompt response:', e);
    }
}

// ================================
// DELIVERY COMPLETE
// ================================
function handleDeliveryComplete(data) {
    document.getElementById('tracking-status-text').textContent = '✅ Completed!';
    document.getElementById('tracking-progress-fill').style.width = '100%';
    document.getElementById('tracking-progress-text').textContent = '100%';

    addLogEntry(`🎉 ${data.message}`, 'success');
    showToast(data.message, 'success', 6000);

    // Clean up
    isTracking = false;
    document.getElementById('btn-stop-tracking').disabled = true;
    document.getElementById('btn-start-tracking').disabled = false;

    if (trackingWs) {
        trackingWs.close();
        trackingWs = null;
    }
}

// ================================
// LOG ENTRIES
// ================================
function addLogEntry(message, type = 'info') {
    const container = document.getElementById('tracking-log-entries');
    const entry = document.createElement('div');
    entry.className = `log-entry ${type}`;

    const time = new Date().toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    });

    entry.innerHTML = `<span style="opacity:0.6">[${time}]</span> ${message}`;
    container.insertBefore(entry, container.firstChild);

    // Keep max 50 entries
    while (container.children.length > 50) {
        container.removeChild(container.lastChild);
    }
}
