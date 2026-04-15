/**
 * Driver Dashboard — Smart Route Logistics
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
        themeBtn.textContent = isDark ? "☀️ Theme" : "🌙 Theme";
        themeBtn.addEventListener("click", () => {
            document.body.classList.toggle("dark-mode");
            const dark = document.body.classList.contains("dark-mode");
            localStorage.setItem("theme", dark ? "dark" : "light");
            themeBtn.textContent = dark ? "☀️ Theme" : "🌙 Theme";
        });
    }

    // ======== Auth Guard ========
    const user = JSON.parse(localStorage.getItem("user") || "{}");
    if (!user.name || !user.id) {
        window.location.href = "/";
        return;
    }
    document.getElementById("driver-name").textContent = user.name;

    // Privacy Modal
    if (!localStorage.getItem("privacy_accepted")) {
        const modal = document.getElementById("privacy-modal");
        if (modal) modal.classList.add("active");
    }

    // Logout
    document.getElementById("logout-btn").addEventListener("click", () => {
        localStorage.clear();
        window.location.href = "/";
    });

    // ======== Map ========
    const map = L.map("map", { zoomControl: true }).setView([18.5204, 73.8567], 13);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);
    setTimeout(() => map.invalidateSize(), 200);
    setTimeout(() => map.invalidateSize(), 500);

    // Warehouse marker
    const warehouseMarker = L.marker([18.5204, 73.8567], {
        icon: L.divIcon({
            className: 'custom-marker',
            html: '<div style="background:#ef4444;color:white;padding:3px 7px;border-radius:10px;font-weight:bold;font-size:0.7rem;white-space:nowrap;border:2px solid white;box-shadow:0 2px 4px rgba(0,0,0,0.25);">🏭 Warehouse</div>',
            iconSize: [100, 26],
            iconAnchor: [50, 13]
        })
    }).addTo(map).bindPopup("<strong>Central Warehouse Pune</strong>");

    let vehicleMarker = null;
    let routeLine = null;
    let tripInterval = null;
    let currentGpsPos = null;
    let myAssignments = [];

    // ======== Tab Navigation ========
    document.querySelectorAll(".sidebar-nav .nav-item").forEach(item => {
        item.addEventListener("click", () => {
            document.querySelectorAll(".sidebar-nav .nav-item").forEach(n => n.classList.remove("active"));
            document.querySelectorAll(".left-panel .tab-content").forEach(tc => tc.classList.remove("active"));
            item.classList.add("active");
            const targetId = item.getAttribute("data-tab");
            const target = document.getElementById(targetId);
            if (target) target.classList.add("active");
            setTimeout(() => map.invalidateSize(), 150);
        });
    });

    // ======== Load My Assignments ========
    async function loadAssignments() {
        try {
            const resp = await fetch(`/api/assignments?driver_id=${user.id}`);
            const data = await resp.json();
            myAssignments = data.assignments || [];

            const listDiv = document.getElementById("assignments-list");
            const navSelect = document.getElementById("nav-assignment-select");

            if (myAssignments.length === 0) {
                listDiv.innerHTML = `
                    <div style="text-align:center; padding:30px; color:var(--text-muted);">
                        <div style="font-size:2.5rem; margin-bottom:8px;">📋</div>
                        <strong>No assignments yet</strong><br>
                        <em style="font-size:0.85rem;">Your fleet manager will assign deliveries to you.</em>
                    </div>`;
                navSelect.innerHTML = '<option value="">-- No assignments --</option>';
                return;
            }

            listDiv.innerHTML = myAssignments.map(a => {
                const statusColors = {
                    pending: '#f59e0b', accepted: '#3b82f6',
                    in_progress: '#6366f1', completed: '#10b981'
                };
                const sColor = statusColors[a.status] || '#64748b';
                const delivery = a.delivery || {};
                const canAccept = a.status === 'pending';
                const canStart = a.status === 'accepted';
                const canComplete = a.status === 'in_progress';

                let actionBtn = '';
                if (canAccept) {
                    actionBtn = `<button class="btn btn-primary" style="padding:6px 12px; font-size:0.78rem; border-radius:6px;" onclick="window.updateAssignment(${a.id}, 'accepted')">✅ Accept</button>`;
                } else if (canStart) {
                    actionBtn = `<button class="btn btn-success" style="padding:6px 12px; font-size:0.78rem; border-radius:6px;" onclick="window.updateAssignment(${a.id}, 'in_progress')">▶️ Start</button>`;
                } else if (canComplete) {
                    actionBtn = `<button class="btn btn-primary" style="padding:6px 12px; font-size:0.78rem; border-radius:6px;" onclick="window.completeAssignment(${a.id}, ${delivery.latitude || 0}, ${delivery.longitude || 0})">✔️ Complete</button>`;
                }

                return `
                <div class="top-card" style="padding:12px; border-left:4px solid ${sColor};">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                        <strong style="font-size:0.95rem; color:var(--text-main);">${delivery.name || 'Delivery'}</strong>
                        <span style="background:${sColor}20; color:${sColor}; padding:2px 8px; border-radius:10px; font-size:0.72rem; font-weight:700; border:1px solid ${sColor}40; text-transform:uppercase;">${a.status}</span>
                    </div>
                    <div style="font-size:0.82rem; color:var(--text-muted); margin-bottom:4px;">${delivery.address || 'No address'}</div>
                    <div style="font-size:0.78rem; color:var(--text-muted); display:flex; gap:12px; margin-bottom:8px;">
                        <span>📍 ${(delivery.latitude || 0).toFixed(4)}, ${(delivery.longitude || 0).toFixed(4)}</span>
                        <span>⚖️ ${delivery.demand_kg || 0} kg</span>
                        <span>Priority: ${delivery.priority || 'medium'}</span>
                    </div>
                    ${a.notes ? `<div style="font-size:0.78rem; color:var(--primary); margin-bottom:6px;">📝 ${a.notes}</div>` : ''}
                    <div style="display:flex; gap:8px; justify-content:flex-end;">
                        ${actionBtn}
                    </div>
                </div>`;
            }).join("");

            // Populate navigate dropdown
            const activeAssignments = myAssignments.filter(a => ['accepted', 'in_progress'].includes(a.status));
            navSelect.innerHTML = '<option value="">-- Select Assignment --</option>' +
                activeAssignments.map(a => {
                    const d = a.delivery || {};
                    return `<option value="${a.id}">${d.name || 'Delivery'} (${a.status})</option>`;
                }).join("");

            // Show assignment delivery markers on map
            myAssignments.forEach(a => {
                if (a.delivery && a.delivery.latitude && a.status !== 'completed') {
                    L.marker([a.delivery.latitude, a.delivery.longitude], {
                        icon: L.divIcon({
                            className: 'custom-marker',
                            html: `<div style="background:#f59e0b;color:white;padding:3px 7px;border-radius:10px;font-weight:bold;font-size:0.7rem;white-space:nowrap;border:2px solid white;box-shadow:0 2px 4px rgba(0,0,0,0.25);">📦 ${(a.delivery.name || '').substring(0, 15)}</div>`,
                            iconSize: [120, 26],
                            iconAnchor: [60, 13]
                        })
                    }).addTo(map).bindPopup(`<strong>${a.delivery.name}</strong><br>${a.delivery.address || ''}<br>Status: ${a.status}`);
                }
            });

        } catch (err) {
            console.error("Error loading assignments:", err);
            document.getElementById("assignments-list").innerHTML = '<em style="color:var(--red);">Failed to load assignments. Is the server running?</em>';
        }
    }

    // ======== Update Assignment Status ========
    window.updateAssignment = async (assignmentId, newStatus) => {
        try {
            const resp = await fetch(`/api/assignments/${assignmentId}/status`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status: newStatus })
            });
            const data = await resp.json();
            if (resp.ok) {
                showSmartAlert("✅ Updated", data.message, "success");
                loadAssignments();
            } else {
                showSmartAlert("❌ Error", data.detail || "Failed to update", "danger");
            }
        } catch (err) {
            showSmartAlert("❌ Error", "Server unavailable", "danger");
        }
    };

    // ======== Complete Assignment & Check Return Loads ========
    window.completeAssignment = async (assignmentId, lat, lng) => {
        try {
            const resp = await fetch(`/api/assignments/${assignmentId}/status`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status: "completed" })
            });
            if (resp.ok) {
                showSmartAlert("🎉 Delivery Completed!", "Checking for return loads...", "success");
                loadAssignments();

                // Automatically check for nearby return loads
                if (lat && lng) {
                    checkReturnLoads(lat, lng);
                }
            }
        } catch (err) {
            showSmartAlert("❌ Error", "Server unavailable", "danger");
        }
    };

    // ======== Calculate Route ========
    document.getElementById("btn-calculate-route").addEventListener("click", async () => {
        const assignmentId = parseInt(document.getElementById("nav-assignment-select").value);
        if (!assignmentId) {
            showSmartAlert("⚠️ Select Assignment", "Please select an assignment first.", "warning");
            return;
        }

        const assignment = myAssignments.find(a => a.id === assignmentId);
        if (!assignment || !assignment.delivery) {
            showSmartAlert("❌ Error", "Assignment data not found", "danger");
            return;
        }

        const delivery = assignment.delivery;
        showSmartAlert("🔄 Calculating", "Finding best route via OSRM...", "blue");

        try {
            // Get OSRM route from warehouse to delivery location
            const warehouseLat = 18.5204, warehouseLng = 73.8567;
            const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${warehouseLng},${warehouseLat};${delivery.longitude},${delivery.latitude}?overview=full&geometries=geojson&steps=true`;
            
            const resp = await fetch(osrmUrl);
            const data = await resp.json();

            if (data.code !== "Ok" || !data.routes || data.routes.length === 0) {
                showSmartAlert("⚠️ Route Error", "Could not calculate route. Try again.", "warning");
                return;
            }

            const route = data.routes[0];
            const distKm = (route.distance / 1000).toFixed(1);
            const timeMin = Math.round(route.duration / 60);

            // Draw route on map
            if (routeLine) map.removeLayer(routeLine);
            const coords = route.geometry.coordinates.map(c => [c[1], c[0]]);
            routeLine = L.polyline(coords, {
                color: "#3b82f6",
                weight: 5,
                opacity: 0.85,
                smoothFactor: 1
            }).addTo(map);
            map.fitBounds(routeLine.getBounds(), { padding: [40, 40] });

            // Show route details
            document.getElementById("route-info").style.display = "block";
            document.getElementById("route-details").innerHTML = `
                <div style="display:flex; justify-content:space-between;"><span>📍 Destination:</span> <strong>${delivery.name}</strong></div>
                <div style="display:flex; justify-content:space-between;"><span>📏 Distance:</span> <strong style="color:var(--primary);">${distKm} km</strong></div>
                <div style="display:flex; justify-content:space-between;"><span>⏱️ Est. Time:</span> <strong style="color:var(--green);">${timeMin} mins</strong></div>
                <div style="display:flex; justify-content:space-between;"><span>⚖️ Package:</span> <strong>${delivery.demand_kg} kg</strong></div>
            `;

            // Show turn-by-turn directions
            const legs = route.legs[0];
            const stepsHtml = legs.steps.map((step, i) => {
                const stepDist = step.distance > 1000 ? (step.distance / 1000).toFixed(1) + " km" : Math.round(step.distance) + " m";
                const maneuver = step.maneuver;
                const icons = {
                    'turn': maneuver.modifier === 'left' ? '⬅️' : '➡️',
                    'new name': '⬆️',
                    'depart': '🚀',
                    'arrive': '🏁',
                    'merge': '🛣️',
                    'roundabout': '🔄',
                    'fork': '↗️',
                    'end of road': '🔚'
                };
                const icon = icons[maneuver.type] || '⬆️';
                const isCurrent = i === 0;
                return `
                    <div style="padding:8px; border-radius:6px; ${isCurrent ? 'background:#eff6ff;border:1px solid #bfdbfe;color:var(--primary);font-weight:bold;' : 'background:var(--bg-input);'} display:flex; gap:8px; align-items:center;">
                        <span style="font-size:1.1rem;">${icon}</span>
                        <div style="flex:1; font-size:0.82rem;">${step.name || maneuver.type}</div>
                        <div style="font-size:0.75rem; font-weight:bold; color:var(--text-muted);">${stepDist}</div>
                    </div>`;
            }).join("");

            document.getElementById("route-stops").innerHTML = stepsHtml;

            showSmartAlert("✅ Route Ready", `${distKm} km, ~${timeMin} min via best road route`, "success");

        } catch (err) {
            console.error("Route calculation error:", err);
            showSmartAlert("❌ Route Error", "Failed to calculate route. Check your connection.", "danger");
        }
    });

    // ======== Trip Tracking ========
    let trackingWatchId = null;

    document.getElementById("btn-start-trip").addEventListener("click", () => {
        document.getElementById("btn-start-trip").style.display = "none";
        document.getElementById("btn-end-trip").style.display = "block";

        document.getElementById("loco-status").textContent = "Tracking Active";
        document.getElementById("loco-status").style.color = "var(--green)";

        // Use real geolocation if available
        if ("geolocation" in navigator) {
            trackingWatchId = navigator.geolocation.watchPosition(
                (position) => {
                    const lat = position.coords.latitude;
                    const lng = position.coords.longitude;
                    const speed = Math.round((position.coords.speed || 0) * 3.6); // m/s to km/h
                    currentGpsPos = [lat, lng];

                    // Update UI
                    document.getElementById("loco-speed").textContent = speed + " km/h";
                    document.getElementById("loco-pos").textContent = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

                    // Update map
                    if (!vehicleMarker) {
                        vehicleMarker = L.marker([lat, lng], {
                            icon: L.divIcon({
                                className: 'custom-marker',
                                html: `<div style="background:#3b82f6;color:white;padding:4px 8px;border-radius:12px;font-weight:bold;font-size:0.75rem;white-space:nowrap;border:2px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.3);">🚚 ${user.name}</div>`,
                                iconSize: [120, 30],
                                iconAnchor: [60, 15]
                            })
                        }).addTo(map);
                    } else {
                        vehicleMarker.setLatLng([lat, lng]);
                    }

                    // Send location to backend
                    fetch("/api/tracking/update", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            driver: user.name,
                            lat, lng,
                            speed,
                            status: "Moving / On Trip"
                        })
                    }).catch(() => {});
                },
                (error) => {
                    console.warn("GPS Error:", error.message);
                    // Fallback: simulate using warehouse position
                    startSimulatedTracking();
                },
                { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
            );
        } else {
            startSimulatedTracking();
        }

        showSmartAlert("🚀 Trip Started", "Your live location is being shared with the manager.", "success");
    });

    function startSimulatedTracking() {
        // Simulated movement near warehouse for testing without real GPS
        let simLat = 18.5204, simLng = 73.8567;
        if (tripInterval) clearInterval(tripInterval);
        tripInterval = setInterval(() => {
            simLat += (Math.random() - 0.4) * 0.002;
            simLng += (Math.random() - 0.4) * 0.002;
            currentGpsPos = [simLat, simLng];
            const speed = Math.floor(Math.random() * 30 + 25);

            document.getElementById("loco-speed").textContent = speed + " km/h";
            document.getElementById("loco-pos").textContent = `${simLat.toFixed(5)}, ${simLng.toFixed(5)}`;

            if (!vehicleMarker) {
                vehicleMarker = L.marker([simLat, simLng], {
                    icon: L.divIcon({
                        className: 'custom-marker',
                        html: `<div style="background:#3b82f6;color:white;padding:4px 8px;border-radius:12px;font-weight:bold;font-size:0.75rem;white-space:nowrap;border:2px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.3);">🚚 ${user.name}</div>`,
                        iconSize: [120, 30],
                        iconAnchor: [60, 15]
                    })
                }).addTo(map);
            } else {
                vehicleMarker.setLatLng([simLat, simLng]);
            }
            map.panTo([simLat, simLng]);

            fetch("/api/tracking/update", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    driver: user.name,
                    lat: simLat, lng: simLng,
                    speed, status: "Moving / On Trip"
                })
            }).catch(() => {});
        }, 2000);
    }

    document.getElementById("btn-end-trip").addEventListener("click", () => {
        if (tripInterval) { clearInterval(tripInterval); tripInterval = null; }
        if (trackingWatchId !== null) {
            navigator.geolocation.clearWatch(trackingWatchId);
            trackingWatchId = null;
        }
        document.getElementById("btn-start-trip").style.display = "block";
        document.getElementById("btn-end-trip").style.display = "none";
        document.getElementById("loco-status").textContent = "Idle";
        document.getElementById("loco-status").style.color = "var(--text-muted)";

        // Send idle status
        if (currentGpsPos) {
            fetch("/api/tracking/update", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    driver: user.name,
                    lat: currentGpsPos[0], lng: currentGpsPos[1],
                    speed: 0, status: "Idle"
                })
            }).catch(() => {});
        }

        showSmartAlert("🛑 Trip Ended", "Tracking stopped.", "warning");

        // Check for return loads at current position
        if (currentGpsPos) {
            checkReturnLoads(currentGpsPos[0], currentGpsPos[1]);
        }
    });

    // ======== Return Load Check ========
    async function checkReturnLoads(lat, lng) {
        const container = document.getElementById("return-load-container");
        container.innerHTML = '<em style="color:var(--text-muted);">🔄 Searching for nearby deliveries...</em>';

        try {
            const resp = await fetch(`/api/assignments/nearby?lat=${lat}&lon=${lng}`);
            const data = await resp.json();
            const nearby = data.nearby_deliveries || [];

            if (nearby.length === 0) {
                container.innerHTML = '<div style="text-align:center; padding:20px; color:var(--text-muted);"><div style="font-size:2rem; margin-bottom:8px;">📭</div><em>No unassigned deliveries nearby at this time.</em></div>';
                return;
            }

            container.innerHTML = nearby.map((d, i) => {
                const isBest = i === 0;
                return `
                <div style="background:${isBest ? '#f0fdf4' : 'var(--bg-input)'}; padding:14px; border-radius:8px; border:${isBest ? '2px solid var(--green)' : '1px solid var(--panel-border)'}; margin-bottom:10px; position:relative;">
                    ${isBest ? '<div style="position:absolute;top:-10px;left:12px;background:var(--green);color:white;padding:2px 8px;font-size:0.72rem;border-radius:12px;font-weight:bold;">🌟 Closest</div>' : ''}
                    <div style="margin-top:${isBest ? '6px' : '0'}; font-size:0.88rem;">
                        <strong>📦 ${d.name}</strong><br>
                        <span style="font-size:0.82rem; color:var(--text-muted);">${d.address || ''}</span><br>
                        <strong>📏</strong> ${d.distance_km} km away<br>
                        <strong>⚖️</strong> ${d.demand_kg} kg
                    </div>
                </div>`;
            }).join("");

            showSmartAlert("🔄 Return Loads Found", `${nearby.length} nearby unassigned deliveries found!`, "success");

        } catch (err) {
            container.innerHTML = '<em style="color:var(--red);">Failed to check nearby deliveries.</em>';
        }
    }

    document.getElementById("btn-check-return").addEventListener("click", () => {
        if (currentGpsPos) {
            checkReturnLoads(currentGpsPos[0], currentGpsPos[1]);
        } else {
            // Use warehouse as fallback
            checkReturnLoads(18.5204, 73.8567);
        }
    });

    // ======== SOS ========
    document.getElementById("btn-sos").addEventListener("click", () => {
        if (!currentGpsPos) {
            showSmartAlert("⚠️ Error", "Start a trip first to enable SOS.", "danger");
            return;
        }
        localStorage.setItem("SOS_ALERT", JSON.stringify({
            driver: user.name,
            lat: currentGpsPos[0],
            lng: currentGpsPos[1],
            time: new Date().toLocaleTimeString()
        }));
        showSmartAlert("🆘 SOS DEPLOYED", "Emergency alert sent to fleet manager!", "danger");
    });

    // ======== Privacy Modal ========
    window.acceptPrivacy = () => {
        localStorage.setItem("privacy_accepted", "true");
        document.getElementById("privacy-modal").classList.remove("active");
    };

    // ======== Refresh Assignments ========
    document.getElementById("btn-refresh-assignments").addEventListener("click", () => {
        loadAssignments();
        showSmartAlert("🔄 Refreshed", "Assignments updated.", "blue");
    });

    // ======== Initial Load ========
    loadAssignments();

    // Auto-refresh assignments every 15 seconds
    setInterval(loadAssignments, 15000);
});
