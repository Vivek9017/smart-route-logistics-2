/**
 * 📊 Charts Module — Canvas-based comparison charts
 * Lightweight chart rendering without external chart libraries.
 */

// ================================
// DRAW COMPARISON BAR CHART
// ================================
function drawComparisonChart(rankings) {
    const canvas = document.getElementById('comparison-chart');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;

    // Set canvas size
    const rect = canvas.parentElement.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = 220 * dpr;
    canvas.style.width = rect.width + 'px';
    canvas.style.height = '220px';
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = 220;

    // Clear
    ctx.clearRect(0, 0, width, height);

    // Background
    ctx.fillStyle = '#161824';
    ctx.beginPath();
    ctx.roundRect(0, 0, width, height, 8);
    ctx.fill();

    if (!rankings || rankings.length === 0) return;

    // Chart config
    const padding = { top: 30, right: 15, bottom: 40, left: 50 };
    const chartW = width - padding.left - padding.right;
    const chartH = height - padding.top - padding.bottom;

    const metrics = ['Distance (km)', 'Time (min)', 'Fuel (₹)'];
    const colors = {
        dijkstra: '#667eea',
        astar: '#48bb78',
        vrp: '#9f7aea',
    };

    // Extract data
    const data = rankings.map(r => ({
        algo: r.route.algorithm,
        values: [
            r.route.total_distance_km,
            r.adjusted_time_min,
            r.fuel_cost_inr,
        ],
    }));

    // Find max values for scaling
    const maxValues = metrics.map((_, mi) =>
        Math.max(...data.map(d => d.values[mi])) * 1.15
    );

    const groupWidth = chartW / metrics.length;
    const barWidth = Math.min(groupWidth / (data.length + 1), 28);
    const barGap = 4;

    // Title
    ctx.fillStyle = '#8b8fa3';
    ctx.font = '600 11px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Algorithm Comparison', width / 2, 18);

    // Draw bars for each metric group
    metrics.forEach((metric, mi) => {
        const groupX = padding.left + mi * groupWidth + groupWidth / 2;

        // Metric label
        ctx.fillStyle = '#5a5e72';
        ctx.font = '500 10px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(metric, groupX, height - 10);

        // Draw bars for each algorithm
        data.forEach((d, di) => {
            const value = d.values[mi];
            const maxVal = maxValues[mi];
            const barH = (value / maxVal) * chartH;

            const x = groupX - ((data.length * (barWidth + barGap)) / 2) + di * (barWidth + barGap);
            const y = padding.top + chartH - barH;

            // Bar gradient
            const gradient = ctx.createLinearGradient(x, y, x, padding.top + chartH);
            const color = colors[d.algo] || '#667eea';
            gradient.addColorStop(0, color);
            gradient.addColorStop(1, color + '40');
            ctx.fillStyle = gradient;

            // Rounded bar
            drawRoundedRect(ctx, x, y, barWidth, barH, 4);

            // Value label
            ctx.fillStyle = '#e8eaf0';
            ctx.font = '600 9px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(
                formatChartValue(value, mi),
                x + barWidth / 2,
                y - 5,
            );
        });
    });

    // Legend
    const legendY = height - 28;
    let legendX = padding.left;
    data.forEach((d) => {
        const color = colors[d.algo] || '#667eea';
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(legendX, legendY, 10, 10, 2);
        ctx.fill();

        ctx.fillStyle = '#8b8fa3';
        ctx.font = '500 9px Inter, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(d.algo.toUpperCase(), legendX + 14, legendY + 9);
        legendX += 80;
    });
}

// ================================
// HELPERS
// ================================
function drawRoundedRect(ctx, x, y, w, h, r) {
    if (h < r * 2) r = h / 2;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fill();
}

function formatChartValue(value, metricIndex) {
    if (metricIndex === 2) {
        // Fuel cost in INR
        return '₹' + Math.round(value);
    }
    return value.toFixed(1);
}
