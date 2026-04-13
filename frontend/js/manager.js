document.addEventListener("DOMContentLoaded", () => {
    window.showSmartAlert = (title, msg, type="warning") => {
        const toast = document.createElement("div");
        toast.style.background = type === "warning" ? "#fffbeb" : (type === "danger" ? "#fef2f2" : "#eff6ff");
        toast.style.color = type === "warning" ? "#b45309" : (type === "danger" ? "#991b1b" : "#1d4ed8");
        toast.style.borderLeft = `4px solid ${type === "warning" ? "#f59e0b" : (type === "danger" ? "#ef4444" : "#3b82f6")}`;
        toast.style.padding = "15px 20px";
        toast.style.borderRadius = "8px";
        toast.style.boxShadow = "0 4px 15px rgba(0,0,0,0.1)";
        toast.style.fontWeight = "bold";
        toast.style.fontSize = "0.9rem";
        toast.style.opacity = "0";
        toast.style.transform = "translateX(50px)";
        toast.style.transition = "all 0.3s ease";
        toast.innerHTML = `<div>${title}</div><div style="font-size:0.8rem; font-weight:400; margin-top:4px;">${msg}</div>`;
        const container = document.getElementById("toast-container");
        if(container) {
            container.appendChild(toast);
            setTimeout(() => { toast.style.opacity = "1"; toast.style.transform = "translateX(0)"; }, 10);
            setTimeout(() => { 
                toast.style.opacity = "0"; toast.style.transform = "translateX(50px)"; 
                setTimeout(() => toast.remove(), 300);
            }, 6000); 
        }
    };

    // Listen for filter changes natively
    const filterSelect = document.getElementById("driver-filter");
    if(filterSelect) {
        filterSelect.addEventListener('change', (e) => {
            renderDrivers(e.target.value);
        });
    }

    // ======== Global Theme Controller ========
    const isDark = localStorage.getItem("theme") === "dark";
    if (isDark) document.body.classList.add("dark-mode");
    
    const themeBtn = document.getElementById("theme-toggle");
    if(themeBtn) {
        themeBtn.addEventListener("click", () => {
            document.body.classList.toggle("dark-mode");
            const currentDark = document.body.classList.contains("dark-mode");
            localStorage.setItem("theme", currentDark ? "dark" : "light");
            window.showSmartAlert("Aesthetic Toggled", currentDark ? "Switched to Midnight Mode" : "Switched to Daylight Mode", "blue");
        });
    }

    // User Session
    const user = JSON.parse(localStorage.getItem("user") || "{}");
    if (!user.name) {
        window.location.href = "/";
        return;
    }
    document.getElementById("manager-name").textContent = user.name;

    document.getElementById("logout-btn").addEventListener("click", () => {
        localStorage.clear();
        window.location.href = "/";
    });

    // ======== Map Initialization (Global view) ========
    const map = L.map('map').setView([18.5204, 73.8567], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);

    // ======== Live Fleet Movement Logic ========
    const r1 = [ [18.5204, 73.8567], [18.5304, 73.8580], [18.5404, 73.8600], [18.5500, 73.8680], [18.5600, 73.8750] ];
    const r2 = [ [18.5404, 73.8600], [18.5304, 73.8400], [18.5204, 73.8300], [18.5100, 73.8200] ];
    const r3 = [ [18.5300, 73.8800], [18.5400, 73.8900], [18.5500, 73.9000] ];
    const r4 = [ [18.5100, 73.8500], [18.5000, 73.8400], [18.4900, 73.8300] ];
    
    // Smooth interpolator natively generating map frames
    window.interpolateMap = function(nodes) {
        let path = [];
        for (let i = 0; i < nodes.length - 1; i++) {
            const steps = 40; 
            for (let j = 0; j <= steps; j++) {
                path.push([ nodes[i][0] + (nodes[i + 1][0] - nodes[i][0]) * (j / steps), nodes[i][1] + (nodes[i + 1][1] - nodes[i][1]) * (j / steps) ]);
            }
        }
        return path;
    };
    
    const smoothR1 = window.interpolateMap(r1);
    const smoothR2 = window.interpolateMap(r2);
    const smoothR3 = window.interpolateMap(r3);
    const smoothR4 = window.interpolateMap(r4);

    let globalDrivers = [
        { id: 1, name: "Driver 1", status: "Moving", speed: 45, route: "Pune Expy Sector A", truck: "TN-01-AB-1234", returnLoad: "Not accepted", lat: smoothR1[0][0], lng: smoothR1[0][1], path: smoothR1, idx: 0 },
        { id: 2, name: "Driver 2", status: "Idle", speed: 0, route: "Logistics Hub Alpha", truck: "MH-12-CD-5678", returnLoad: "N/A", lat: smoothR3[0][0], lng: smoothR3[0][1], path: smoothR3, idx: 0 },
        { id: 3, name: "Driver 3", status: "Moving", speed: 52, route: "South District B", truck: "KA-05-EF-9012", returnLoad: "Pending", lat: smoothR2[0][0], lng: smoothR2[0][1], path: smoothR2, idx: 0 },
        { id: 4, name: "Driver 4", status: "Idle", speed: 0, route: "Warehouse Zone Omega", truck: "DL-01-GH-3456", returnLoad: "N/A", lat: smoothR4[0][0], lng: smoothR4[0][1], path: smoothR4, idx: 0 }
    ];

    let dynamicMarkers = {};

    function updateOverviewMetrics() {
        const total = globalDrivers.length;
        const active = globalDrivers.filter(d => d.status === 'Moving').length;
        const idle = globalDrivers.filter(d => d.status === 'Idle').length;
        
        if(document.getElementById("overview-total")) document.getElementById("overview-total").innerText = total;
        if(document.getElementById("overview-active")) document.getElementById("overview-active").innerText = active;
        if(document.getElementById("overview-idle")) document.getElementById("overview-idle").innerText = idle;
    }

    window.focusDriver = function(driverId) {
        const d = globalDrivers.find(drv => drv.id === driverId);
        if(d && map) {
            map.flyTo([d.lat, d.lng], 16, { animate: true, duration: 1.5 });
            if(dynamicMarkers[d.id]) {
                setTimeout(() => dynamicMarkers[d.id].openPopup(), 1500);
            }
        }
    };

    function renderDrivers(filter = 'All') {
        updateOverviewMetrics();
        const driverListDiv = document.getElementById("driver-list");
        if(driverListDiv) {
            const filteredDrivers = globalDrivers.filter(d => {
                if(filter === 'Moving') return d.status === 'Moving';
                if(filter === 'Idle') return d.status === 'Idle';
                return true;
            });
            
            driverListDiv.innerHTML = filteredDrivers.map(d => {
                const isMoving = d.status === 'Moving';
                return `
                <div class="driver-list-item" onclick="window.focusDriver(${d.id})" style="flex-direction:row; align-items:center; gap:12px; padding:12px 15px; cursor:pointer; background:var(--bg-card); border:1px solid var(--panel-border); border-radius:8px; transition:transform 0.1s ease, box-shadow 0.1s ease;">
                    <div style="flex:1;">
                        <strong style="color:var(--text-main); font-size:1.1rem; display:block; margin-bottom:4px;">${d.name}</strong>
                        <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.85rem;">
                            <span style="color:var(--text-muted); font-weight:600;">Speed: <span style="color:${isMoving ? 'var(--primary)' : 'var(--orange)'};">${d.speed} km/h</span></span>
                        </div>
                    </div>
                    <div style="text-align:right;">
                        <span style="display:inline-block; background: ${isMoving ? '#dbeafe' : '#fef3c7'}; border:1px solid ${isMoving ? '#bfdbfe' : '#fde68a'}; color:${isMoving ? '#1d4ed8' : '#d97706'}; padding: 4px 10px; border-radius: 12px; font-size: 0.75rem; font-weight:700;">
                            ${isMoving ? '🟢 Moving' : '🔴 Idle'}
                        </span>
                    </div>
                </div>
                `;
            }).join("");
        }

        // Wipe old markers gracefully
        Object.values(dynamicMarkers).forEach(m => map.removeLayer(m));
        dynamicMarkers = {};

        // Draw explicitly styled Custom DivIcon Markers for 4 vehicles
        globalDrivers.forEach(d => {
            const iconColor = d.status === 'Idle' ? '#f59e0b' : '#3b82f6';
            const htmlLabel = `<div style="background:${iconColor}; color:white; padding:4px 8px; border-radius:12px; font-weight:bold; font-size:0.8rem; white-space:nowrap; border:2px solid white; box-shadow:0 2px 4px rgba(0,0,0,0.3); text-align:center;">${d.name}</div>`;
            
            const customIcon = L.divIcon({
                className: 'custom-driver-marker',
                html: htmlLabel,
                iconSize: [80, 30],
                iconAnchor: [40, 15]
            });

            const marker = L.marker([d.lat, d.lng], { icon: customIcon }).addTo(map);
            
            const speedColor = d.speed > 60 ? 'red' : 'green';
            const popupHTML = `
                <div style="font-size:0.9rem; min-width:140px;">
                    <strong style="color:var(--primary); font-size:1.1rem;">${d.name}</strong><br>
                    <small style="color:var(--text-muted);">${d.truck}</small>
                    <hr style="margin:5px 0; border:0; border-top:1px solid #ccc;">
                    <div style="margin-top:5px;"><strong>Status:</strong> <span style="background:${iconColor}; color:white; padding:2px 5px; border-radius:4px; font-size:0.75rem;">${d.status}</span></div>
                    <div style="margin-top:5px;"><strong>Speed:</strong> <span style="color:${d.status === 'Idle' ? 'var(--orange)' : speedColor}; font-weight:600;">${d.status === 'Idle' ? '0 km/h' : d.speed + ' km/h'}</span></div>
                    <div style="margin-top:5px;"><strong>Route:</strong> <span style="color:var(--text-main); font-weight:500;">${d.route}</span></div>
                </div>
            `;
            marker.bindPopup(popupHTML);
            dynamicMarkers[d.id] = marker;
        });
    }
    renderDrivers();

    // Independent Vehicle Locomotion Tick System!
    setInterval(() => {
        globalDrivers.forEach(d => {
            if(d.status === 'Moving' && d.path) {
                if(d.idx < d.path.length - 1) {
                    d.idx++;
                    d.lat = d.path[d.idx][0];
                    d.lng = d.path[d.idx][1];
                    // Securely slide the Leaflet map bounds for individual drivers
                    if(dynamicMarkers[d.id]) {
                        dynamicMarkers[d.id].setLatLng([d.lat, d.lng]);
                        
                        // Organic live speed fluctuation
                        if(Math.random() > 0.6) d.speed = Math.floor(Math.random()*(65-45)+45);
                        
                        // Live refresh bounds of actively opened popups exactly like LocoNav!
                        if(dynamicMarkers[d.id].isPopupOpen()){
                            const speedColor = d.speed > 60 ? 'red' : 'green';
                            const iconColor = '#3b82f6';
                            dynamicMarkers[d.id].getPopup().setContent(`
                                <div style="font-size:0.9rem; min-width:140px;">
                                    <strong style="color:var(--primary); font-size:1.1rem;">${d.name}</strong><br>
                                    <small style="color:var(--text-muted);">${d.truck}</small>
                                    <hr style="margin:5px 0; border:0; border-top:1px solid #ccc;">
                                    <div style="margin-top:5px;"><strong>Status:</strong> <span style="background:${iconColor}; color:white; padding:2px 5px; border-radius:4px; font-size:0.75rem;">${d.status}</span></div>
                                    <div style="margin-top:5px;"><strong>Speed:</strong> <span style="color:${speedColor}; font-weight:600;">${d.speed} km/h</span></div>
                                    <div style="margin-top:5px;"><strong>Route:</strong> <span style="color:var(--text-main); font-weight:500;">${d.route}</span></div>
                                </div>
                            `);
                        }
                    }
                }
            }
        });
    }, 400);

    // AI Auto Assign Return Loads
    const btnAssign = document.getElementById("btn-assign-load");
    if(btnAssign){
        btnAssign.addEventListener("click", (e) => {
            const btn = e.target;
            btn.innerHTML = "⏳ AI Analyzing global cargo matrix...";
            
            setTimeout(() => {
                btn.innerHTML = "✅ Return Loads Assigned Optimally!";
                btn.classList.replace("btn-primary", "btn-success");
                
                globalDrivers[1].status = "Moving"; // Switches driver 2 off idle
                globalDrivers[1].returnLoad = "Assigned via AI";
                renderDrivers();
                
                setTimeout(() => {
                    btn.innerHTML = "🎯 Auto-Assign Return Loads via AI";
                    btn.classList.replace("btn-success", "btn-primary");
                }, 3000);
                
            }, 1500);
        });
    }

    // ======== Live GPS Database Polling ========
    setInterval(async () => {
        
        // Intercept Global SOS Emergency Protocols natively across localhost
        const sosData = localStorage.getItem("SOS_ALERT");
        if (sosData) {
            const sos = JSON.parse(sosData);
            window.showSmartAlert("🆘 EMERGENCY DECLARED", `CRITICAL: <strong>${sos.driver}</strong> triggered SOS protocol at lat/lng [${sos.lat.toFixed(4)}, ${sos.lng.toFixed(4)}]!`, "danger");
            localStorage.removeItem("SOS_ALERT");
            
            // Aggressively pan the Manager map to the emergency site
            map.flyTo([sos.lat, sos.lng], 16, {animate: true, duration: 2});
        }

        try {
            const resp = await fetch("/api/tracking/live");
            if (!resp.ok) return;
            const liveDrivers = await resp.json();
            
            liveDrivers.forEach((latest) => {
                const markerId = "live-" + latest.driver;
                
                if(!dynamicMarkers[markerId]) {
                    // Custom icon for truck
                    dynamicMarkers[markerId] = L.circleMarker([latest.lat, latest.lng], {
                        color: '#0ea5e9', fillColor: '#0ea5e9', fillOpacity: 0.8, radius: 8
                    }).addTo(map);
                } else {
                    dynamicMarkers[markerId].setLatLng([latest.lat, latest.lng]);
                }
                
                const popupContent = `
                    <div style="font-size:0.9rem;">
                        <strong style="font-size:1.1rem; color:var(--primary);">${latest.driver}</strong><br>
                        <hr style="margin:8px 0; border:0; border-top:1px solid #ccc;">
                        <strong>Delivery Status:</strong> <span style="color:var(--green)">${latest.status}</span><br>
                        <strong>Live Speed:</strong> <span style="color:var(--orange); font-weight:700;">${latest.speed} km/h</span><br>
                        <strong>Last Sync:</strong> ${latest.time}
                    </div>
                `;
                
                dynamicMarkers[markerId].bindPopup(popupContent);

                // Prevent DB backend polling from overwriting our explicit 4-driver map simulation completely.
                // Smart Alerts and emergency protocols continue to work natively!
                
                // ======== Manager Smart Alerts ========
                if(latest.speed > 60 && Math.random() < 0.2) {
                    window.showSmartAlert("🚨 Overspeed Alert", `${latest.driver} is driving dangerously fast at ${latest.speed} km/h!`, "danger");
                }
                if(latest.status.includes('Idle') && Math.random() < 0.05) {
                    window.showSmartAlert("⏱️ Delay Alert", `${latest.driver} has encountered an unexpected stop/delay.`, "warning");
                }
            });
            renderDrivers();
            
        } catch (err) {
            console.error("Failed fetching live fleet DB:", err);
        }
    }, 2000);

    // ======== Analytics Charts Initialization ========
    const initCharts = () => {
        if(typeof Chart === 'undefined') return;

        // Chart 1: Fuel Usage
        new Chart(document.getElementById('chart-fuel'), {
            type: 'bar',
            data: {
                labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
                datasets: [{
                    label: 'Fuel Usage (Liters)',
                    data: [320, 450, 310, 570, 430, 290, 180],
                    backgroundColor: '#3b82f6',
                    borderRadius: 4
                }]
            },
            options: { responsive: true, maintainAspectRatio: false, plugins: { title: { display:true, text:'Weekly Fuel Consumption' } } }
        });

        // Chart 2: Profit Tracker
        new Chart(document.getElementById('chart-profit'), {
            type: 'line',
            data: {
                labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
                datasets: [{
                    label: 'Net Profit (₹)',
                    data: [25000, 32000, 28000, 41000, 31000, 15000, 12000],
                    borderColor: '#10b981',
                    borderWidth: 3,
                    tension: 0.4
                }]
            },
            options: { responsive: true, maintainAspectRatio: false, plugins: { title: { display:true, text:'Gross Profit Margins' } } }
        });

        // Chart 3: Trip Completion
        new Chart(document.getElementById('chart-trips'), {
            type: 'doughnut',
            data: {
                labels: ['Completed', 'In Transit', 'Delayed'],
                datasets: [{
                    data: [142, 14, 2],
                    backgroundColor: ['#10b981', '#3b82f6', '#f59e0b'],
                    borderWidth: 0
                }]
            },
            options: { responsive: true, maintainAspectRatio: false, plugins: { title: { display:true, text:'Global Fleet Status' } } }
        });
    };
    // Let HTML DOM settle then load charts
    setTimeout(initCharts, 200);

});
