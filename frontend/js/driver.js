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
            }, 5500); // Wait 5.5s to remove
        }
    };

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

    // User Session Setup
    const user = JSON.parse(localStorage.getItem("user") || "{}");
    if (!user.name) {
        window.location.href = "/";
        return;
    }
    document.getElementById("driver-name").textContent = user.name;

    // ======== Ethical Privacy Modal Check ========
    if (!localStorage.getItem("privacy_accepted")) {
        document.getElementById("privacy-modal").classList.add("active");
    }

    // Logout Handler
    document.getElementById("logout-btn").addEventListener("click", () => {
        localStorage.clear();
        window.location.href = "/";
    });

    // ======== Map Initialization (Light Theme OSM) ========
    const map = L.map('map').setView([18.5204, 73.8567], 14);
    
    // Standard Light OpenStreetMap Tiles for free usage
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);

    // Initial Vehicle Location Marker
    let vehicleMarker = L.marker([18.5204, 73.8567]).addTo(map).bindPopup("Current Logistics Hub");
    let routeLine = null;
    let tripInterval = null;

    // ======== Sidebar Tab Routing Engine ========
    document.querySelectorAll('.sidebar-nav .nav-item').forEach(item => {
        item.addEventListener('click', (e) => {
            if(!item.hasAttribute('data-tab')) return;
            
            // Wipe active states globally
            document.querySelectorAll('.sidebar-nav .nav-item').forEach(n => n.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(tc => tc.classList.remove('active'));
            
            // Assign active state locally
            item.classList.add('active');
            const targetId = item.getAttribute('data-tab');
            const targetContent = document.getElementById(targetId);
            if(targetContent) targetContent.classList.add('active');
        });
    });

    // ======== Smart Alerts Engine & Notification Systems ========
    const vehicleDatabase = {
        "tata_ace": { fuel: "Diesel", load: "750 kg", mileage: 22 },
        "ashok_leyland": { fuel: "Diesel", load: "1,250 kg", mileage: 18 },
        "eicher_pro": { fuel: "CNG", load: "5,000 kg", mileage: 12 },
        "tata_407": { fuel: "Diesel", load: "2,250 kg", mileage: 14 },
        "bharat_benz": { fuel: "Diesel", load: "12,000 kg", mileage: 6 },
        "mahindra_blazo": { fuel: "Diesel", load: "28,000 kg", mileage: 4 }
    };

    document.getElementById("vehicle-select")?.addEventListener("change", (e) => {
        const vehicle = vehicleDatabase[e.target.value];
        if(!vehicle) return;
        
        document.getElementById("veh-fuel").textContent = vehicle.fuel;
        document.getElementById("veh-load").textContent = vehicle.load;
        document.getElementById("fuel-mileage").value = vehicle.mileage;
        if(document.getElementById("veh-mileage-disp")) {
            document.getElementById("veh-mileage-disp").textContent = vehicle.mileage + " km/l";
        }
        calculateFuel(); // Recalculate cost dynamically upon switching truck config!
        
        // ======== Dynamic Vehicle Route Configurator ========
        const maxCap = parseInt(vehicle.load.replace(/,/g, '').replace(' kg', ''));
        const isHeavy = maxCap >= 5000;
        
        const badge = document.getElementById("route-veh-badge");
        const routeBox = document.getElementById("route-suggestion-box");
        
        if(badge && routeBox) {
            if(isHeavy) {
                badge.textContent = "HEAVY RIG DETECTED";
                badge.style.background = "#fee2e2";
                badge.style.color = "#dc2626";
            } else {
                badge.textContent = "LIGHT RIG DETECTED";
                badge.style.background = "#dcfce7";
                badge.style.color = "#16a34a";
            }
            
            // Trigger Multiple Route Comparison
            generateRouteComparison(isHeavy);
        }
    });

    window.generateRouteComparison = (isHeavy) => {
        const routeBox = document.getElementById("route-suggestion-box");
        routeBox.innerHTML = `<em>🔄 Fetching Alternate Routes from API...</em>`;
        
        setTimeout(() => {
            // 1. Generate 2-3 routes (Simulating alternate routes from API)
            const routes = [
                { id: 1, name: isHeavy ? "Primary Expressway" : "Shortest Urban Route", dist: Math.floor(Math.random() * 10) + 40, time: Math.floor(Math.random() * 15) + 35, traffic: "Moderate" },
                { id: 2, name: isHeavy ? "Highway Bypass" : "City Periphery", dist: Math.floor(Math.random() * 15) + 50, time: Math.floor(Math.random() * 20) + 40, traffic: "Light" },
                { id: 3, name: isHeavy ? "Industrial Corridor" : "Narrow City Route", dist: Math.floor(Math.random() * 5) + 35, time: Math.floor(Math.random() * 30) + 50, traffic: "Heavy" }
            ];

            // 2 & 3. Compare and Highlight Best Route (Lowest time = Best)
            let bestRoute = routes[0];
            routes.forEach(r => {
                if(r.time < bestRoute.time) bestRoute = r;
            });

            // 4. Show Panel
            let html = `<div style="display:flex; flex-direction:column; gap:10px;">`;
            routes.forEach(r => {
                const isBest = r.id === bestRoute.id;
                const disabled = (isHeavy && r.traffic === "Heavy") ? "disabled" : "";
                const checked = (isBest && !disabled) ? "checked" : "";
                const border = (isBest && !disabled) ? `border: 2px solid var(--green); background: #f0fdf4;` : `border: 1px solid #e2e8f0; background: var(--bg-input); opacity: ${disabled ? "0.6" : "1"};`;
                const badgeInfo = (isBest && !disabled) ? `<span style="background:var(--green); color:white; padding:2px 8px; border-radius:12px; font-size:0.7rem; font-weight:bold; margin-left:10px;">🌟 BEST (Lowest Time)</span>` : '';
                const avoidText = disabled ? `<span style="color:var(--red); font-size:0.8rem; margin-left:5px;">(Avoid: Restrictions 🛑)</span>` : '';

                html += `
                    <label style="display:flex; align-items:center; gap:10px; cursor:${disabled ? 'not-allowed' : 'pointer'}; padding: 12px; border-radius: 8px; ${border}">
                        <input type="radio" name="route-sel" value="${r.id}" ${checked} ${disabled}>
                        <div style="flex:1;">
                            <div style="font-weight:bold; color:var(--text-main); display:flex; align-items:center; flex-wrap:wrap;">
                                Route ${r.id}: ${r.name} ${badgeInfo} ${avoidText}
                            </div>
                            <div style="margin-top:5px; font-size:0.85rem; color:var(--text-muted); display:flex; gap:15px; flex-wrap:wrap;">
                                <span>📏 ${r.dist} km</span>
                                <span style="color:${(isBest && !disabled) ? 'var(--green)' : 'inherit'}; font-weight:${(isBest && !disabled) ? 'bold' : 'normal'}">⏱️ ${r.time} mins</span>
                                <span>🚦 Traffic: ${r.traffic}</span>
                            </div>
                        </div>
                    </label>
                `;
            });
            html += `</div>`;
            routeBox.innerHTML = html;
        }, 800); // end setTimeout
    }; // end generateRouteComparison

    // ======== Sidebar Financial & Analytics Engine ========
    window.calculateFuel = () => {
        const dist = parseFloat(document.getElementById("fuel-dist").value) || 0;
        const mileage = parseFloat(document.getElementById("fuel-mileage").value) || 1;
        const rawCapString = document.getElementById("veh-load").textContent;
        const maxCap = parseInt(rawCapString.replace(/,/g, '').replace(' kg', '')) || 750;
        const isHeavy = maxCap >= 5000;
        
        // Expense Calculation
        const liters = (dist / mileage).toFixed(1);
        const fuelCost = Math.round(liters * 100); 

        // Earnings Calculation (Distance x Load Modifier)
        // Base rate = ₹40 / km. Heavy vehicle multiplier = 1.8x
        const earningsRate = isHeavy ? 40 * 1.8 : 40;
        const totalEarnings = Math.round(dist * earningsRate);
        const netProfit = totalEarnings - fuelCost;

        // Populate DOM Metrics
        document.getElementById("fuel-req").textContent = `${liters} L`;
        document.getElementById("fuel-cost").textContent = `Est: ₹ ${fuelCost}`;
        
        // Populate specific Trip Financials if the elements exist
        const earnEl = document.getElementById("trip-earn");
        const expEl = document.getElementById("trip-exp");
        const profEl = document.getElementById("profit-val");
        
        if (earnEl && expEl && profEl) {
            earnEl.textContent = `₹ ${totalEarnings.toLocaleString('en-IN')}`;
            expEl.textContent = `₹ ${fuelCost.toLocaleString('en-IN')}`;
            profEl.textContent = `₹ ${netProfit.toLocaleString('en-IN')}`;
        }
    };
    calculateFuel();

    // ======== AI Cargo Payload Safety Filter ========
    window.generateAISuggestion = () => {
        const aiBox = document.getElementById("ai-load-suggestion");
        aiBox.innerHTML = `<em>🔄 Synchronizing payload capacity limits...</em>`;
        
        setTimeout(() => {
            // Dynamically rip the maximum payload generated by the physical vehicle drop down
            const rawCapString = document.getElementById("veh-load").textContent;
            const maxCap = parseInt(rawCapString.replace(/,/g, '').replace(' kg', '')) || 750;
            
            // Randomly simulate impending pickup loads hovering around the vehicle's max stats
            const payloadVariants = [
                { id: "A", weight: Math.floor(Math.random() * (maxCap)) + 200 },
                { id: "B", weight: Math.floor(Math.random() * (maxCap * 1.5)) + 400 },
                { id: "C", weight: Math.floor(Math.random() * (maxCap + 100)) + 50 }
            ];

            let displayHTML = `<div style="font-size:0.85rem; margin-bottom:10px; display:flex; flex-direction:column; gap:6px;">`;
            payloadVariants.forEach(load => {
                if (load.weight <= maxCap) {
                    displayHTML += `<div><strong style="color:var(--text-main);">Load ${load.id} (${load.weight.toLocaleString('en-IN')} kg)</strong>: <span style="color:var(--green); font-weight:800; border:1px solid var(--green); padding: 1px 4px; border-radius:4px; font-size:0.75rem;">✅ SUITABLE</span></div>`;
                } else {
                    displayHTML += `<div><strong style="color:var(--text-main);">Load ${load.id} (${load.weight.toLocaleString('en-IN')} kg)</strong>: <span style="color:var(--red); font-weight:800; border:1px solid var(--red); padding: 1px 4px; border-radius:4px; font-size:0.75rem;">❌ OVERLOAD TRIPPED</span></div>`;
                }
            });
            displayHTML += `</div>`;
            
            const savings = Math.floor(Math.random() * 8) + 4; 
            displayHTML += `💡 <em style="color:var(--text-muted);">Smart Load Enforcement:</em><br><div style="color:var(--primary); font-weight:800; font-size:0.95rem; margin-top:5px;">Selecting suitable payloads saves ${savings}% mechanical wear & tear.</div>`;
            
            aiBox.innerHTML = displayHTML;
        }, 1200);
    };

    // Fire vehicle-select once on load to populate initial routes
    document.getElementById("vehicle-select")?.dispatchEvent(new Event("change"));

    // ======== Top Card Route & GPS Simulated Polling ========
    document.getElementById("btn-start-trip").addEventListener("click", () => {
        document.getElementById("btn-start-trip").style.display = "none";
        document.getElementById("btn-end-trip").style.display = "block";
        const etaBadge = document.getElementById("eta-badge");
        if (etaBadge) etaBadge.textContent = "ETA: Tracking Active...";

        // ======== Multi-Stop Nearest Neighbor Routing ========
        const stops = [
            { id: "Zone A Hub", dist: Math.floor(Math.random() * 20)+5 },
            { id: "Retail Park", dist: Math.floor(Math.random() * 40)+25 },
            { id: "City Center", dist: Math.floor(Math.random() * 60)+45 }
        ];
        
        // Sort using simple nearest-first distance logic algorithm
        stops.sort((a,b) => a.dist - b.dist);
        
        const pathHTML = [
            `<span style="color:var(--text-main);">📦 Start</span>`,
            `<span style="color:var(--text-muted);">→</span>`,
            `<span style="color:var(--blue); border:1px solid var(--blue); padding:3px 8px; border-radius:15px;">① ${stops[0].id}</span>`,
            `<span style="color:var(--text-muted);">→</span>`,
            `<span style="color:var(--blue); border:1px solid var(--blue); padding:3px 8px; border-radius:15px;">② ${stops[1].id}</span>`,
            `<span style="color:var(--text-muted);">→</span>`,
            `<span style="color:var(--blue); border:1px solid var(--blue); padding:3px 8px; border-radius:15px;">③ ${stops[2].id}</span>`,
            `<span style="color:var(--text-muted);">→</span>`,
            `<span style="color:var(--green); background:#dcfce7; padding:3px 8px; border-radius:15px;">🏁 Dropoff</span>`
        ];
        const multiPathDiv = document.getElementById("multi-stop-path");
        if(multiPathDiv) multiPathDiv.innerHTML = pathHTML.join(" ");

        // ======== Display Basic Navigation Steps ========
        const navPanel = document.getElementById("navigation-panel");
        const navContainer = document.getElementById("navigation-steps-container");
        if(navPanel && navContainer) {
            navPanel.style.display = "block";
            
            // Extract route instructions (Mocking routing API)
            const instructions = [
                { text: "Head north on main road", dist: "0 m", icon: "⬆️" },
                { text: "Go straight", dist: "500 m", icon: "⬆️" },
                { text: "Turn left towards Industrial Corridor", dist: "200 m", icon: "⬅️" },
                { text: "Merge onto Highway Bypass", dist: "1.2 km", icon: "🛣️" },
                { text: "Take exit 4A", dist: "8 km", icon: "↗️" },
                { text: "Turn right onto Warehouse Lane", dist: "300 m", icon: "➡️" },
                { text: "Arrive at destination", dist: "50 m", icon: "🏁" }
            ];
            
            navContainer.innerHTML = instructions.map((inst, index) => {
                const isCurrent = index === 0;
                const bg = isCurrent ? "background:#eff6ff; border:1px solid #bfdbfe;" : "background:var(--bg-input);";
                const fw = isCurrent ? "color:var(--primary); font-weight:bold;" : "color:var(--text-main);";
                return \`
                    <div style="padding:10px; border-radius:6px; \${bg} \${fw} display:flex; gap:10px; align-items:center;">
                        <span style="font-size:1.2rem;">\${inst.icon}</span>
                        <div style="flex:1;">\${inst.text}</div>
                        <div style="font-size:0.8rem; font-weight:bold; color:var(--text-muted);">\${inst.dist}</div>
                    </div>
                \`;
            }).join("");
        }

        // Predefined simulated route path
        const routeCoords = [
            [18.5204, 73.8567],
            [18.5304, 73.8580],
            [18.5404, 73.8600],
            [18.5500, 73.8680],
            [18.5600, 73.8750]
        ];

        // Generate dense interpolation for smooth animation!
        const smoothPath = [];
        for (let i = 0; i < routeCoords.length - 1; i++) {
            const startNode = routeCoords[i];
            const endNode = routeCoords[i + 1];
            const steps = 15; // 15 animated frames per point 
            for (let j = 0; j <= steps; j++) {
                const lat = startNode[0] + (endNode[0] - startNode[0]) * (j / steps);
                const lng = startNode[1] + (endNode[1] - startNode[1]) * (j / steps);
                smoothPath.push([lat, lng]);
            }
        }

        // Draw route polyline (Free Leaflet API)
        if (routeLine) map.removeLayer(routeLine);
        routeLine = L.polyline(routeCoords, {color: '#3b82f6', weight: 5, opacity: 0.9}).addTo(map);
        map.fitBounds(routeLine.getBounds());

        // ======== Geofence Setup ========
        const geofenceCenter = L.latLng(18.5550, 73.8700); // Between 3rd and 4th point
        const geofenceRadius = 900; // in meters (a 0.9km zone)
        L.circle(geofenceCenter, {
            color: '#ef4444',
            fillColor: '#ef4444',
            fillOpacity: 0.15,
            weight: 2,
            radius: geofenceRadius
        }).addTo(map).bindPopup("Warehouse Restricted Delivery Zone");
        
        let wasInGeofence = false;


        // Simulate Smooth Movement Polling
        let currentIndex = 0;
        window.currentGpsPos = smoothPath[0];
        window.locoDistTracker = 0.0;
        window.locoTimeTracker = 0;
        
        tripInterval = setInterval(() => {
            window.locoTimeTracker += 15; // Simulate 15 secs
            window.locoDistTracker += (Math.random() * 0.4) + 0.1; // Add distance
            
            // Format time elapsed
            const mins = Math.floor(window.locoTimeTracker / 60);
            const secs = window.locoTimeTracker % 60;
            document.getElementById("loco-time").textContent = `${mins}m ${secs}s`;
            document.getElementById("loco-dist").textContent = `${window.locoDistTracker.toFixed(1)} km`;
            document.getElementById("loco-status").textContent = "On The Move";
            document.getElementById("loco-status").style.color = "var(--green)";

            if (currentIndex < smoothPath.length) {
                const pos = smoothPath[currentIndex];
                window.currentGpsPos = pos;
                vehicleMarker.setLatLng(pos); // Move vehicle marker
                map.panTo(pos); // Keep tracking camera on vehicle
                
                // ======== Geofence Checking ========
                const currentLatLng = L.latLng(pos[0], pos[1]);
                const distanceMeters = currentLatLng.distanceTo(geofenceCenter);
                const isInside = distanceMeters <= geofenceRadius;
                
                const banner = document.getElementById("geofence-alert");
                if (isInside && !wasInGeofence) {
                    banner.style.display = "block";
                    banner.style.background = "#dcfce7";
                    banner.style.color = "#16a34a";
                    banner.style.borderLeftColor = "#16a34a";
                    banner.innerHTML = "🚨 <strong>GEOFENCE:</strong> Vehicle entered warehouse delivery zone!";
                    wasInGeofence = true;
                } else if (!isInside && wasInGeofence) {
                    banner.style.display = "block";
                    banner.style.background = "#fee2e2";
                    banner.style.color = "#dc2626";
                    banner.style.borderLeftColor = "#dc2626";
                    banner.innerHTML = "🚨 <strong>GEOFENCE:</strong> Vehicle exited delivery zone!";
                    wasInGeofence = false;
                }
                
                // ======== Driver Behavior Monitoring ========
                const speedObj = Math.floor(Math.random() * (65 - 35 + 1) + 35);
                const suddenStops = Math.floor(Math.random() * 3);
                const idleMins = speedObj < 40 ? Math.floor(Math.random() * 5) : 0;
                
                // Update new LocoNav tracking DOM tags
                document.getElementById("loco-speed").textContent = `${speedObj} km/h`;
                if(speedObj > 60) document.getElementById("loco-speed").style.color = "var(--red)";
                else document.getElementById("loco-speed").style.color = "var(--primary)";
                
                document.getElementById("loco-stops").textContent = `${suddenStops} detected`;
                document.getElementById("loco-idle").textContent = `${idleMins} mins`;

                // Calculate Prototype Score (100 - penalties)
                let score = 100;
                if(speedObj > 60) score -= 15; // Speeding penalty
                score -= (suddenStops * 5);
                score -= (idleMins * 2);
                score = Math.max(0, score);

                // ======== Smart Contextual Alerts ========
                if(Math.random() < 0.05) window.showSmartAlert("🚦 High Traffic Ahead", "Congestion detected 2km out.", "warning");
                if(Math.random() < 0.03) window.showSmartAlert("🗺️ Route Change Suggestion", "AI alternate highway saves 12 mins.", "blue");
                if(Math.random() < 0.01) window.showSmartAlert("⛽ Fuel Warning", "Fuel dropping below optimal reserve.", "danger");
                
                let statusStr = "Good";
                let statusColor = "var(--green)";
                if(score < 70) { statusStr = "Risky"; statusColor = "var(--red)"; }
                else if(score < 90) { statusStr = "Average"; statusColor = "var(--orange)"; }
                
                document.getElementById("driver-score-val").textContent = `${score} / 100`;
                document.getElementById("driver-score-val").style.color = statusColor;
                document.getElementById("driver-score-status").textContent = statusStr;
                document.getElementById("driver-score-status").style.background = statusColor;
                // POST Live position to Database Backend
                fetch("/api/tracking/update", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        driver: user.name,
                        lat: pos[0],
                        lng: pos[1],
                        speed: speedObj,
                        status: "Moving / On Trip"
                    })
                }).catch(err => console.error("Telemetry Sync Error:", err));

                currentIndex++;
            } else {
                clearInterval(tripInterval);
                const etaBadge = document.getElementById("eta-badge");
                if (etaBadge) { etaBadge.textContent = "Arrived at Destination"; etaBadge.style.color = "var(--primary)"; }
                document.getElementById("loco-status").textContent = "Trip Completed";
            }
        }, 500); 
    });

    document.getElementById("btn-end-trip").addEventListener("click", () => {
        clearInterval(tripInterval);
        document.getElementById("btn-start-trip").style.display = "block";
        document.getElementById("btn-end-trip").style.display = "none";
        
        // Populate Trip Summary Report dynamically
        const reqFuel = document.getElementById("fuel-req").textContent;
        const totalCostStr = document.getElementById("fuel-cost").textContent;
        const totalCostMatch = totalCostStr.match(/\d+/);
        const totalCost = totalCostMatch ? totalCostMatch[0] : 900;
        
        const expectedProfit = parseInt((document.getElementById("profit-val").textContent).replace(/[^0-9]/g, '')) || 4200;
        // Basic prototype logic -> profit minus costs
        const netProfit = Math.max(0, expectedProfit - parseInt(totalCost));

        document.getElementById("summary-distance").textContent = document.getElementById("fuel-dist").value + " km";
        document.getElementById("summary-fuel").textContent = reqFuel;
        document.getElementById("summary-cost").textContent = `₹ ${totalCost}`;
        document.getElementById("summary-profit").textContent = `₹ ${netProfit.toLocaleString("en-IN")}`;
        
        // Mock simple time
        const timeCalc = Math.floor(Math.random() * (90 - 45 + 1) + 45); 
        const hrs = Math.floor(timeCalc / 60);
        const mins = timeCalc % 60;
        document.getElementById("summary-time").textContent = hrs > 0 ? `${hrs} hr ${mins} mins` : `${mins} mins`;

        // Show AI Return Load & Summary
        document.getElementById("return-load-modal").classList.add("active");
    });

    // ======== Return Modal Handlers ========
    window.closeModal = () => {
        document.getElementById("return-load-modal").classList.remove("active");
    };

    window.acceptReturnLoad = () => {
        const btn = document.querySelector(".modal-content .btn-primary");
        btn.innerHTML = "✅ Return Load Locked In!";
        
        // Emulate starting the return trip after success
        setTimeout(() => {
            closeModal();
            btn.innerHTML = "Accept Return Trip"; // reset
            document.getElementById("btn-start-trip").click(); // Auto start the return trip
        }, 1500);
    };

    document.getElementById("btn-sos").addEventListener("click", () => {
        if (!window.currentGpsPos) {
            window.showSmartAlert("⚠️ Error", "Cannot trigger SOS. GPS coordinates unverified.", "danger");
            return;
        }
        
        // Push SOS protocol to local storage for the Manager Dashboard to scrape synchronously
        localStorage.setItem("SOS_ALERT", JSON.stringify({
            driver: user.name,
            lat: window.currentGpsPos[0],
            lng: window.currentGpsPos[1],
            time: new Date().toLocaleTimeString()
        }));

        window.showSmartAlert("🆘 SOS DEPLOYED", "Alert blasted directly to fleet manager. Help is tracking your coordinates.", "danger");
    });

    window.acceptPrivacy = () => {
        localStorage.setItem("privacy_accepted", "true");
        document.getElementById("privacy-modal").classList.remove("active");
    };

    // ======== New Feature: Live Driver Map ========
    setTimeout(() => {
        const liveMapContainer = document.getElementById("live-driver-map");
        if(liveMapContainer) {
            const liveMap = L.map("live-driver-map").setView([20.5937, 78.9629], 5);
            L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
                attribution: "&copy; OpenStreetMap contributors"
            }).addTo(liveMap);
            
            let driverMarker = L.marker([20.5937, 78.9629]).addTo(liveMap).bindPopup("Driver Location").openPopup();
            let accuracyCircle = L.circle([20.5937, 78.9629], {radius: 0, color: '#3b82f6', fillColor: '#3b82f6', fillOpacity: 0.15}).addTo(liveMap);
            let isFirstLoc = true;
            
            if ("geolocation" in navigator) {
                navigator.geolocation.watchPosition((position) => {
                    const lat = position.coords.latitude;
                    const lng = position.coords.longitude;
                    const accuracy = position.coords.accuracy;
                    
                    const newLatLng = new L.LatLng(lat, lng);
                    driverMarker.setLatLng(newLatLng);
                    accuracyCircle.setLatLng(newLatLng);
                    accuracyCircle.setRadius(accuracy);
                    
                    if(isFirstLoc) {
                        liveMap.setView(newLatLng, 15);
                        isFirstLoc = false;
                    } else {
                        liveMap.panTo(newLatLng); // Smooth movement dynamically centering on driver
                    }
                }, (error) => {
                    console.warn("GPS Tracking Error:", error);
                    if(error.code === error.PERMISSION_DENIED) {
                        window.showSmartAlert("⚠️ Location access required", "Please enable GPS permissions in your browser to view your live tracker.", "danger");
                    }
                }, {
                    enableHighAccuracy: true,
                    maximumAge: 10000,
                    timeout: 5000
                });
            } else {
                console.warn("Geolocation API not supported by browser.");
            }
            
            // Fix Leaflet sizing issue when tab is hidden initially
            document.querySelectorAll(".sidebar-nav .nav-item").forEach(item => {
                item.addEventListener("click", () => {
                    setTimeout(() => liveMap.invalidateSize(), 200);
                });
            });
        }
    }, 100);
});
