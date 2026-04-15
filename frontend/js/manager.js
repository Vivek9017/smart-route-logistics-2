/**
 * Manager Dashboard — Smart Route Logistics
 * All data is fetched from real backend APIs. No dummy/hardcoded data.
 */
document.addEventListener("DOMContentLoaded", () => {

    // ======== Toast System ========
    window.showSmartAlert = (title, msg, type = "warning") => {
        const toast = document.createElement("div");
        const colors = {
            warning: { bg: "#fffbeb", text: "#b45309", border: "#f59e0b" },
            danger: { bg: "#fef2f2", text: "#991b1b", border: "#ef4444" },
            blue: { bg: "#eff6ff", text: "#1d4ed8", border: "#3b82f6" },
            success: { bg: "#f0fdf4", text: "#166534", border: "#10b981" }
        };
        const c = colors[type] || colors.warning;
        toast.style.cssText = `background:${c.bg}; color:${c.text}; border-left:4px solid ${c.border}; padding:14px 18px; border-radius:8px; box-shadow:0 4px 15px rgba(0,0,0,0.1); font-weight:bold; font-size:0.88rem; opacity:0; transform:translateX(50px); transition:all 0.3s ease; pointer-events:auto;`;
        toast.innerHTML = `<div>${title}</div><div style="font-size:0.78rem; font-weight:400; margin-top:3px;">${msg}</div>`;
        const container = document.getElementById("toast-container");
        if (container) {
            container.appendChild(toast);
            setTimeout(() => { toast.style.opacity = "1"; toast.style.transform = "translateX(0)"; }, 10);
            setTimeout(() => {
                toast.style.opacity = "0"; toast.style.transform = "translateX(50px)";
                setTimeout(() => toast.remove(), 300);
            }, 5000);
        }
    };

    // ======== Theme ========
    const isDark = localStorage.getItem("theme") === "dark";
    if (isDark) document.body.classList.add("dark-mode");
    const themeBtn = document.getElementById("theme-toggle");
    if (themeBtn) {
        themeBtn.textContent = isDark ? "☀️" : "🌙";
        themeBtn.addEventListener("click", () => {
            document.body.classList.toggle("dark-mode");
            const dark = document.body.classList.contains("dark-mode");
            localStorage.setItem("theme", dark ? "dark" : "light");
            themeBtn.textContent = dark ? "☀️" : "🌙";
        });
    }

    // ======== Auth Guard ========
    const user = JSON.parse(localStorage.getItem("user") || "{}");
    if (!user.name || !user.id) {
        window.location.href = "/";
        return;
    }
    document.getElementById("manager-name").textContent = user.name;

    document.getElementById("logout-btn").addEventListener("click", () => {
        localStorage.clear();
        window.location.href = "/";
    });

    // ======== Tab Navigation ========
    document.querySelectorAll(".mgr-tab").forEach(tab => {
        tab.addEventListener("click", () => {
            document.querySelectorAll(".mgr-tab").forEach(t => {
                t.style.background = "var(--bg-card)";
                t.style.color = "var(--text-main)";
                t.classList.remove("active");
            });
            document.querySelectorAll(".mgr-tab-content").forEach(c => {
                c.style.display = "none";
                c.classList.remove("active");
            });
            tab.style.background = "var(--primary)";
            tab.style.color = "white";
            tab.classList.add("active");
            const targetId = tab.getAttribute("data-tab");
            const target = document.getElementById(targetId);
            if (target) {
                target.style.display = "flex";
                target.classList.add("active");
            }
        });
    });

    // ======== Map ========
    const map = L.map('map').setView([18.5204, 73.8567], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);
    setTimeout(() => map.invalidateSize(), 200);

    // Warehouse marker
    L.marker([18.5204, 73.8567], {
        icon: L.divIcon({
            className: 'custom-marker',
            html: '<div style="background:#ef4444;color:white;padding:4px 8px;border-radius:12px;font-weight:bold;font-size:0.75rem;white-space:nowrap;border:2px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.3);text-align:center;">🏭 Warehouse</div>',
            iconSize: [100, 30],
            iconAnchor: [50, 15]
        })
    }).addTo(map).bindPopup("<strong>Central Warehouse Pune</strong><br>Starting point for all deliveries");

    let deliveryMarkers = {};
    let driverMarkers = {};

    // ======== Fetch & Render Deliveries ========
    let allDeliveries = [];
    async function loadDeliveries() {
        try {
            const resp = await fetch("/api/deliveries");
            const data = await resp.json();
            allDeliveries = data.deliveries || [];
            document.getElementById("stat-deliveries").textContent = allDeliveries.length;

            const listDiv = document.getElementById("delivery-list");
            const assignSelect = document.getElementById("assign-delivery");

            // Clear old markers
            Object.values(deliveryMarkers).forEach(m => map.removeLayer(m));
            deliveryMarkers = {};

            if (allDeliveries.length === 0) {
                listDiv.innerHTML = '<div style="text-align:center; padding:30px; color:var(--text-muted);"><div style="font-size:2rem; margin-bottom:8px;">📦</div><em>No deliveries yet. Click "+ Add Delivery" to create one.</em></div>';
                assignSelect.innerHTML = '<option value="">-- No deliveries available --</option>';
                return;
            }

            // Populate delivery list
            listDiv.innerHTML = allDeliveries.map(d => {
                const priorityColors = { high: '#ef4444', medium: '#f59e0b', low: '#10b981' };
                const priorityLabels = { high: '🔴 High', medium: '🟡 Medium', low: '🟢 Low' };
                const pColor = priorityColors[d.priority] || '#f59e0b';
                const pLabel = priorityLabels[d.priority] || d.priority;
                return `
                <div class="driver-list-item" onclick="window.focusDelivery(${d.id})" style="flex-direction:column; align-items:stretch; gap:6px; padding:12px;">
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                        <strong style="color:var(--text-main); font-size:0.95rem;">${d.name}</strong>
                        <span style="background:${pColor}20; color:${pColor}; padding:2px 8px; border-radius:10px; font-size:0.72rem; font-weight:700; border:1px solid ${pColor}40;">${pLabel}</span>
                    </div>
                    <div style="font-size:0.8rem; color:var(--text-muted);">${d.address || 'No address'}</div>
                    <div style="font-size:0.78rem; color:var(--text-muted); display:flex; gap:12px;">
                        <span>📍 ${d.latitude.toFixed(4)}, ${d.longitude.toFixed(4)}</span>
                        <span>⚖️ ${d.demand_kg} kg</span>
                    </div>
                </div>`;
            }).join("");

            // Populate assign dropdown
            assignSelect.innerHTML = '<option value="">-- Choose Delivery --</option>' +
                allDeliveries.map(d => `<option value="${d.id}">${d.name} (${d.priority})</option>`).join("");

            // Add delivery markers to map
            allDeliveries.forEach(d => {
                const marker = L.marker([d.latitude, d.longitude], {
                    icon: L.divIcon({
                        className: 'custom-marker',
                        html: `<div style="background:#f59e0b;color:white;padding:3px 7px;border-radius:10px;font-weight:bold;font-size:0.7rem;white-space:nowrap;border:2px solid white;box-shadow:0 2px 4px rgba(0,0,0,0.25);text-align:center;">📦 ${d.name.substring(0, 15)}</div>`,
                        iconSize: [120, 26],
                        iconAnchor: [60, 13]
                    })
                }).addTo(map);
                marker.bindPopup(`
                    <div style="font-size:0.9rem; min-width:160px;">
                        <strong style="font-size:1.05rem; color:#3b82f6;">${d.name}</strong><br>
                        <small style="color:#64748b;">${d.address || ''}</small>
                        <hr style="margin:6px 0; border:0; border-top:1px solid #ccc;">
                        <div><strong>Priority:</strong> ${d.priority}</div>
                        <div><strong>Weight:</strong> ${d.demand_kg} kg</div>
                        <div><strong>Time Window:</strong> ${d.time_window_start} - ${d.time_window_end}</div>
                    </div>
                `);
                deliveryMarkers[d.id] = marker;
            });

        } catch (err) {
            console.error("Error loading deliveries:", err);
        }
    }

    window.focusDelivery = (id) => {
        const d = allDeliveries.find(x => x.id === id);
        if (d && map) {
            map.flyTo([d.latitude, d.longitude], 15, { animate: true, duration: 1 });
            if (deliveryMarkers[d.id]) {
                setTimeout(() => deliveryMarkers[d.id].openPopup(), 1000);
            }
        }
    };

    // ======== Fetch & Render Drivers ========
    let allDrivers = [];
    async function loadDrivers() {
        try {
            const resp = await fetch("/api/auth/drivers");
            const data = await resp.json();
            allDrivers = data.drivers || [];
            document.getElementById("stat-drivers").textContent = allDrivers.length;

            const listDiv = document.getElementById("driver-list");
            const assignSelect = document.getElementById("assign-driver");

            if (allDrivers.length === 0) {
                listDiv.innerHTML = '<div style="text-align:center; padding:30px; color:var(--text-muted);"><div style="font-size:2rem; margin-bottom:8px;">🚚</div><em>No drivers registered yet. Drivers must register via the login page.</em></div>';
                assignSelect.innerHTML = '<option value="">-- No drivers available --</option>';
                return;
            }

            listDiv.innerHTML = allDrivers.map(d => `
                <div class="driver-list-item" onclick="window.focusDriverOnMap('${d.name}')" style="flex-direction:row; align-items:center; gap:12px; padding:12px 15px;">
                    <div style="width:36px; height:36px; border-radius:50%; background:linear-gradient(135deg, #3b82f6, #6366f1); display:flex; align-items:center; justify-content:center; color:white; font-weight:800; font-size:0.9rem; flex-shrink:0;">${d.name.charAt(0).toUpperCase()}</div>
                    <div style="flex:1;">
                        <strong style="color:var(--text-main); font-size:0.95rem;">${d.name}</strong>
                        <div style="font-size:0.78rem; color:var(--text-muted);">ID: ${d.id}</div>
                    </div>
                    <span id="driver-status-${d.id}" style="display:inline-block; background:#fef3c7; border:1px solid #fde68a; color:#d97706; padding:3px 10px; border-radius:12px; font-size:0.72rem; font-weight:700;">⚪ Offline</span>
                </div>
            `).join("");

            assignSelect.innerHTML = '<option value="">-- Choose Driver --</option>' +
                allDrivers.map(d => `<option value="${d.id}">${d.name}</option>`).join("");

        } catch (err) {
            console.error("Error loading drivers:", err);
        }
    }

    window.focusDriverOnMap = (driverName) => {
        const markerId = "live-" + driverName;
        if (driverMarkers[markerId]) {
            const latLng = driverMarkers[markerId].getLatLng();
            map.flyTo(latLng, 16, { animate: true, duration: 1.2 });
            setTimeout(() => driverMarkers[markerId].openPopup(), 1200);
        } else {
            showSmartAlert("📍 Driver Offline", `${driverName} has not started tracking yet.`, "warning");
        }
    };

    // ======== Live GPS Tracking ========
    async function pollLiveTracking() {
        // Check SOS alerts 
        const sosData = localStorage.getItem("SOS_ALERT");
        if (sosData) {
            const sos = JSON.parse(sosData);
            showSmartAlert("🆘 EMERGENCY", `${sos.driver} triggered SOS at [${sos.lat.toFixed(4)}, ${sos.lng.toFixed(4)}]!`, "danger");
            localStorage.removeItem("SOS_ALERT");
            map.flyTo([sos.lat, sos.lng], 16, { animate: true, duration: 2 });
        }

        try {
            const resp = await fetch("/api/tracking/live");
            if (!resp.ok) return;
            const liveDrivers = await resp.json();

            let activeCount = 0;

            liveDrivers.forEach(latest => {
                const markerId = "live-" + latest.driver;
                activeCount++;

                // Update driver status badge
                const driver = allDrivers.find(d => d.name === latest.driver);
                if (driver) {
                    const statusEl = document.getElementById(`driver-status-${driver.id}`);
                    if (statusEl) {
                        const isMoving = latest.status && latest.status.includes("Moving");
                        statusEl.style.background = isMoving ? '#dbeafe' : '#dcfce7';
                        statusEl.style.borderColor = isMoving ? '#bfdbfe' : '#bbf7d0';
                        statusEl.style.color = isMoving ? '#1d4ed8' : '#16a34a';
                        statusEl.textContent = isMoving ? '🟢 Moving' : '🟡 Online';
                    }
                }

                if (!driverMarkers[markerId]) {
                    driverMarkers[markerId] = L.marker([latest.lat, latest.lng], {
                        icon: L.divIcon({
                            className: 'custom-marker',
                            html: `<div style="background:#3b82f6;color:white;padding:4px 8px;border-radius:12px;font-weight:bold;font-size:0.75rem;white-space:nowrap;border:2px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.3);text-align:center;">🚚 ${latest.driver}</div>`,
                            iconSize: [120, 30],
                            iconAnchor: [60, 15]
                        })
                    }).addTo(map);
                } else {
                    driverMarkers[markerId].setLatLng([latest.lat, latest.lng]);
                }

                driverMarkers[markerId].bindPopup(`
                    <div style="font-size:0.9rem; min-width:150px;">
                        <strong style="font-size:1.1rem; color:#3b82f6;">${latest.driver}</strong>
                        <hr style="margin:6px 0; border:0; border-top:1px solid #ccc;">
                        <div><strong>Status:</strong> <span style="color:#10b981">${latest.status}</span></div>
                        <div><strong>Speed:</strong> <span style="color:#f59e0b; font-weight:700;">${latest.speed} km/h</span></div>
                        <div><strong>Last Sync:</strong> ${latest.time}</div>
                    </div>
                `);

                // Alerts
                if (latest.speed > 60 && Math.random() < 0.15) {
                    showSmartAlert("🚨 Overspeed", `${latest.driver} at ${latest.speed} km/h!`, "danger");
                }
            });

            document.getElementById("stat-active").textContent = activeCount;

        } catch (err) {
            // Silently fail
        }
    }

    // ======== Add Delivery ========
    document.getElementById("btn-add-delivery").addEventListener("click", () => {
        document.getElementById("add-delivery-modal").classList.add("active");
    });

    document.getElementById("addDeliveryForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const name = document.getElementById("del-name").value.trim();
        const address = document.getElementById("del-address").value.trim();
        const lat = parseFloat(document.getElementById("del-lat").value);
        const lng = parseFloat(document.getElementById("del-lng").value);
        const priority = document.getElementById("del-priority").value;
        const weight = parseFloat(document.getElementById("del-weight").value) || 10;

        try {
            const resp = await fetch("/api/deliveries", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name, address, latitude: lat, longitude: lng,
                    priority, demand_kg: weight
                })
            });
            const data = await resp.json();
            if (resp.ok) {
                showSmartAlert("✅ Delivery Added", data.message, "success");
                document.getElementById("add-delivery-modal").classList.remove("active");
                document.getElementById("addDeliveryForm").reset();
                loadDeliveries();
            } else {
                showSmartAlert("❌ Error", data.detail || "Failed to add delivery", "danger");
            }
        } catch (err) {
            showSmartAlert("❌ Error", "Server unavailable", "danger");
        }
    });

    // ======== Assign Delivery ========
    document.getElementById("btn-assign").addEventListener("click", async () => {
        const deliveryId = parseInt(document.getElementById("assign-delivery").value);
        const driverId = parseInt(document.getElementById("assign-driver").value);
        const notes = document.getElementById("assign-notes").value.trim();
        const msgDiv = document.getElementById("assign-msg");

        if (!deliveryId || !driverId) {
            msgDiv.textContent = "Please select both a delivery and a driver.";
            msgDiv.style.color = "var(--red)";
            return;
        }

        try {
            const resp = await fetch("/api/assignments", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    delivery_id: deliveryId,
                    driver_id: driverId,
                    manager_id: user.id,
                    notes
                })
            });
            const data = await resp.json();
            if (resp.ok) {
                msgDiv.textContent = data.message;
                msgDiv.style.color = "var(--green)";
                showSmartAlert("✅ Assigned", data.message, "success");
                loadAssignments();
            } else {
                msgDiv.textContent = data.detail || "Assignment failed";
                msgDiv.style.color = "var(--red)";
            }
        } catch (err) {
            msgDiv.textContent = "Server error";
            msgDiv.style.color = "var(--red)";
        }
    });

    // ======== Load Assignments ========
    async function loadAssignments() {
        try {
            const resp = await fetch(`/api/assignments?manager_id=${user.id}`);
            const data = await resp.json();
            const assignments = data.assignments || [];

            const listDiv = document.getElementById("assignment-list");
            if (assignments.length === 0) {
                listDiv.innerHTML = '<em style="color:var(--text-muted); font-size:0.85rem; padding:12px;">No assignments yet.</em>';
                return;
            }

            listDiv.innerHTML = assignments.map(a => {
                const statusColors = {
                    pending: '#f59e0b', accepted: '#3b82f6',
                    in_progress: '#6366f1', completed: '#10b981'
                };
                const sColor = statusColors[a.status] || '#64748b';
                return `
                <div class="top-card" style="padding:10px; border-left:3px solid ${sColor};">
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                        <strong style="font-size:0.88rem;">${a.delivery ? a.delivery.name : 'Delivery #' + a.delivery_id}</strong>
                        <span style="background:${sColor}20; color:${sColor}; padding:2px 8px; border-radius:10px; font-size:0.72rem; font-weight:700; border:1px solid ${sColor}40; text-transform:uppercase;">${a.status}</span>
                    </div>
                    <div style="font-size:0.78rem; color:var(--text-muted); margin-top:4px;">
                        Driver: <strong>${a.driver_name || 'Unknown'}</strong> • ${new Date(a.created_at).toLocaleDateString()}
                    </div>
                </div>`;
            }).join("");
        } catch (err) {
            console.error("Error loading assignments:", err);
        }
    }

    // ======== Refresh Drivers ========
    document.getElementById("btn-refresh-drivers").addEventListener("click", () => {
        loadDrivers();
        showSmartAlert("🔄 Refreshed", "Driver list updated.", "blue");
    });

    // ======== Initial Load ========
    loadDeliveries();
    loadDrivers();
    loadAssignments();

    // Poll live tracking every 3 seconds
    setInterval(pollLiveTracking, 3000);
    pollLiveTracking();
});
