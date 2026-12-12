/**
 * Chart.js builders for the Performance Report page.
 */

function buildWeeklyStudyChart(ChartLib, report) {
    const canvas = document.getElementById("weeklyStudyTimeChart");
    if (!canvas) return {};

    const ctx = canvas.getContext("2d");
    const weekLabels = report.weeksData.map((w) => w.weekLabel);
    const weekHours = report.weeksData.map((w) => w.hours);

    const lineGradient = ctx.createLinearGradient(0, 0, 0, 300);
    lineGradient.addColorStop(0, "rgba(168, 85, 247, 0.45)");
    lineGradient.addColorStop(0.5, "rgba(129, 140, 248, 0.2)");
    lineGradient.addColorStop(1, "rgba(15, 23, 42, 0.0)");

    const getDatasetConfig = (type) =>
        type === "line"
            ? {
                  label: "Total Hours Studied",
                  data: weekHours,
                  type: "line",
                  fill: true,
                  backgroundColor: lineGradient,
                  borderColor: "#c084fc",
                  borderWidth: 3.5,
                  tension: 0.4,
                  pointBackgroundColor: "#818cf8",
                  pointBorderColor: "#ffffff",
                  pointBorderWidth: 2,
                  pointRadius: 6,
                  pointHoverRadius: 9,
                  pointHoverBackgroundColor: "#c084fc",
              }
            : {
                  label: "Total Hours Studied",
                  data: weekHours,
                  type: "bar",
                  backgroundColor: weekHours.map((_, idx) =>
                      idx === weekHours.length - 1
                          ? "rgba(99, 102, 241, 0.95)"
                          : "rgba(168, 85, 247, 0.75)"
                  ),
                  borderColor: weekHours.map((_, idx) =>
                      idx === weekHours.length - 1 ? "#818cf8" : "#c084fc"
                  ),
                  borderWidth: 2,
                  borderRadius: 8,
                  barThickness: 28,
              };

    const buildOptions = () => ({
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                display: true,
                labels: { color: "#cbd5e1", font: { family: "Inter", weight: "600" } },
            },
            tooltip: {
                callbacks: { label: (item) => ` Focus Time: ${item.raw} hrs` },
            },
            zoom: {
                limits: { x: { min: 0, max: weekLabels.length - 1, minRange: 3 } },
                pan: { enabled: true, mode: "x", threshold: 5 },
                zoom: { wheel: { enabled: true }, pinch: { enabled: true }, mode: "x" },
            },
        },
        scales: {
            x: {
                min: Math.max(0, weekLabels.length - 8),
                max: weekLabels.length - 1,
                ticks: {
                    color: "#cbd5e1",
                    font: { family: "Inter", weight: "600" },
                    maxRotation: 45,
                    minRotation: 0,
                },
                grid: { color: "rgba(255, 255, 255, 0.05)" },
            },
            y: {
                min: 0,
                suggestedMax: Math.ceil(Math.max(...weekHours, 10) * 1.15),
                ticks: { color: "#94a3b8" },
                grid: { color: "rgba(255, 255, 255, 0.05)" },
                title: { display: true, text: "Hours Studied (hrs)", color: "#94a3b8" },
            },
        },
    });

    let currentType = "bar";
    let chart = new ChartLib(ctx, {
        type: "bar",
        data: { labels: weekLabels, datasets: [getDatasetConfig("bar")] },
        options: buildOptions(),
    });

    let hoverFocalIndex = (weekLabels.length - 1) / 2;
    canvas.addEventListener("mousemove", (e) => {
        const rect = canvas.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const area = chart.chartArea;
        if (area && mouseX >= area.left && mouseX <= area.right) {
            const ratio = (mouseX - area.left) / (area.right - area.left);
            hoverFocalIndex = chart.scales.x.min + ratio * (chart.scales.x.max - chart.scales.x.min);
        }
    });

    const performFocalZoom = (factor) => {
        const curMin = chart.scales.x.min;
        const curMax = chart.scales.x.max;
        const curRange = curMax - curMin;
        const nextRange = Math.max(2.5, Math.min(weekLabels.length - 1, curRange * factor));
        const ratio = curRange > 0 ? (hoverFocalIndex - curMin) / curRange : 0.5;
        let nextMin = hoverFocalIndex - ratio * nextRange;
        let nextMax = nextMin + nextRange;

        if (nextMin < 0) {
            nextMin = 0;
            nextMax = nextRange;
        }
        if (nextMax > weekLabels.length - 1) {
            nextMax = weekLabels.length - 1;
            nextMin = Math.max(0, nextMax - nextRange);
        }

        chart.options.scales.x.min = nextMin;
        chart.options.scales.x.max = nextMax;
        chart.update("none");
    };

    return {
        switchType: (type) => {
            if (currentType === type) return;
            currentType = type;
            const btnBar = document.getElementById("chart-btn-bar");
            const btnLine = document.getElementById("chart-btn-line");
            if (type === "line") {
                btnLine?.classList.remove("btn-ghost", "text-slate-400");
                btnLine?.classList.add("btn-primary");
                btnBar?.classList.remove("btn-primary");
                btnBar?.classList.add("btn-ghost", "text-slate-400");
            } else {
                btnBar?.classList.remove("btn-ghost", "text-slate-400");
                btnBar?.classList.add("btn-primary");
                btnLine?.classList.remove("btn-primary");
                btnLine?.classList.add("btn-ghost", "text-slate-400");
            }
            chart.destroy();
            chart = new ChartLib(ctx, {
                type,
                data: { labels: weekLabels, datasets: [getDatasetConfig(type)] },
                options: buildOptions(),
            });
        },
        showAllWeeks: () => {
            chart.options.scales.x.min = 0;
            chart.options.scales.x.max = weekLabels.length - 1;
            chart.update();
        },
        zoomIn: () => performFocalZoom(0.78),
        zoomOut: () => performFocalZoom(1.28),
    };
}

function buildWeeklyComparisonChart(ChartLib, report) {
    const canvas = document.getElementById("weeklyChart");
    if (!canvas) return;
    new ChartLib(canvas.getContext("2d"), {
        type: "bar",
        data: {
            labels: report.daysOfWeek,
            datasets: [
                {
                    label: "This Week (Hours)",
                    data: report.currentWeekHours,
                    backgroundColor: "rgba(99, 102, 241, 0.85)",
                    borderColor: "#6366f1",
                    borderWidth: 1.5,
                    borderRadius: 6,
                },
                {
                    label: "Last Week (Hours)",
                    data: report.previousWeekHours,
                    backgroundColor: "rgba(148, 163, 184, 0.3)",
                    borderColor: "#94a3b8",
                    borderWidth: 1.5,
                    borderRadius: 6,
                },
            ],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { labels: { color: "#cbd5e1", font: { family: "Inter", weight: "600" } } },
            },
            scales: {
                x: { ticks: { color: "#94a3b8" }, grid: { color: "rgba(255, 255, 255, 0.05)" } },
                y: {
                    ticks: { color: "#94a3b8" },
                    grid: { color: "rgba(255, 255, 255, 0.05)" },
                    title: { display: true, text: "Hours Spent", color: "#94a3b8" },
                },
            },
        },
    });
}

function buildPriorityDoughnutChart(ChartLib, report) {
    const canvas = document.getElementById("priorityChart");
    if (!canvas) return;
    new ChartLib(canvas.getContext("2d"), {
        type: "doughnut",
        data: {
            labels: ["High Priority", "Medium Priority", "Low Priority"],
            datasets: [
                {
                    data: [
                        report.priorityStats.high,
                        report.priorityStats.medium,
                        report.priorityStats.low,
                    ],
                    backgroundColor: ["#ef4444", "#f59e0b", "#10b981"],
                    borderWidth: 0,
                    hoverOffset: 6,
                },
            ],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: "bottom",
                    labels: {
                        color: "#cbd5e1",
                        font: { family: "Inter", weight: "600" },
                        boxWidth: 12,
                    },
                },
            },
            cutout: "70%",
        },
    });
}

export function initPerformanceCharts(report) {
    if (typeof window.Chart !== "function") return;
    const controls = buildWeeklyStudyChart(window.Chart, report);
    document.getElementById("chart-btn-bar")?.addEventListener("click", () => controls.switchType?.("bar"));
    document.getElementById("chart-btn-line")?.addEventListener("click", () => controls.switchType?.("line"));
    document.getElementById("chart-fit-all-btn")?.addEventListener("click", () => controls.showAllWeeks?.());
    document.getElementById("chart-zoom-in-btn")?.addEventListener("click", () => controls.zoomIn?.());
    document.getElementById("chart-zoom-out-btn")?.addEventListener("click", () => controls.zoomOut?.());

    buildWeeklyComparisonChart(window.Chart, report);
    buildPriorityDoughnutChart(window.Chart, report);
}
