/**
 * Chart.js builders for the Performance Report page with live CSS theme synchronization.
 */

function readChartTheme() {
    const styles = getComputedStyle(document.documentElement);
    const pick = (name, fallback) => styles.getPropertyValue(name).trim() || fallback;
    return {
        text: pick("--chart-text", "#f4f4f5"),
        muted: pick("--chart-muted", "#b4b4be"),
        grid: pick("--chart-grid", "rgba(255, 255, 255, 0.08)"),
        seriesPrimary: pick("--chart-series-primary", "#38bdf8"),
        seriesPrimaryBg: pick("--chart-series-primary-bg", "rgba(56, 189, 248, 0.85)"),
        barMutedBg: pick("--chart-bar-muted-bg", "rgba(56, 189, 248, 0.38)"),
        seriesSecondary: pick("--chart-series-secondary", "#94a3b8"),
        seriesSecondaryBg: pick("--chart-series-secondary-bg", "rgba(148, 163, 184, 0.32)"),
        line: pick("--chart-line", "#7dd3fc"),
        lineGradTop: pick("--chart-line-grad-top", "rgba(56, 189, 248, 0.38)"),
        lineGradMid: pick("--chart-line-grad-mid", "rgba(125, 211, 252, 0.16)"),
        lineGradBottom: pick("--chart-line-grad-bottom", "rgba(18, 18, 21, 0.0)"),
        pointBg: pick("--chart-point-bg", "#38bdf8"),
        pointBorder: pick("--chart-point-border", "#121215"),
        doughnutHigh: pick("--chart-doughnut-high", "#fb7185"),
        doughnutMedium: pick("--chart-doughnut-medium", "#fbbf24"),
        doughnutLow: pick("--chart-doughnut-low", "#34d399"),
    };
}

function applyCartesianChartTheme(chart, theme, xTickColor) {
    chart.options.plugins.legend.labels.color = theme.text;
    chart.options.scales.x.ticks.color = xTickColor;
    chart.options.scales.x.grid.color = theme.grid;
    chart.options.scales.y.ticks.color = theme.muted;
    chart.options.scales.y.grid.color = theme.grid;
    chart.options.scales.y.title.color = theme.muted;
    chart.update();
}

function makeLineGradient(ctx, theme) {
    const grad = ctx.createLinearGradient(0, 0, 0, 300);
    grad.addColorStop(0, theme.lineGradTop);
    grad.addColorStop(0.5, theme.lineGradMid);
    grad.addColorStop(1, theme.lineGradBottom);
    return grad;
}

function buildWeeklyStudyChart(ChartLib, report) {
    const canvas = document.getElementById("weeklyStudyTimeChart");
    if (!canvas) return {};

    const ctx = canvas.getContext("2d");
    const weekLabels = report.weeksData.map((w) => w.weekLabel);
    const weekHours = report.weeksData.map((w) => w.hours);

    const getDatasetConfig = (type, theme) =>
        type === "line"
            ? {
                  label: "Total Hours Studied",
                  data: weekHours,
                  type: "line",
                  fill: true,
                  backgroundColor: makeLineGradient(ctx, theme),
                  borderColor: theme.line,
                  borderWidth: 3.5,
                  tension: 0.4,
                  pointBackgroundColor: theme.pointBg,
                  pointBorderColor: theme.pointBorder,
                  pointBorderWidth: 2,
                  pointRadius: 6,
                  pointHoverRadius: 9,
                  pointHoverBackgroundColor: theme.line,
              }
            : {
                  label: "Total Hours Studied",
                  data: weekHours,
                  type: "bar",
                  backgroundColor: weekHours.map((_, idx) =>
                      idx === weekHours.length - 1 ? theme.seriesPrimaryBg : theme.barMutedBg
                  ),
                  borderColor: weekHours.map((_, idx) =>
                      idx === weekHours.length - 1 ? theme.seriesPrimary : theme.line
                  ),
                  borderWidth: 2,
                  borderRadius: 8,
                  barThickness: 28,
              };

    const buildOptions = (theme) => ({
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                display: true,
                labels: { color: theme.text, font: { family: "Inter", weight: "600" } },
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
                    color: theme.text,
                    font: { family: "Inter", weight: "600" },
                    maxRotation: 45,
                    minRotation: 0,
                },
                grid: { color: theme.grid },
            },
            y: {
                min: 0,
                suggestedMax: Math.ceil(Math.max(...weekHours, 10) * 1.15),
                ticks: { color: theme.muted },
                grid: { color: theme.grid },
                title: { display: true, text: "Hours Studied (hrs)", color: theme.muted },
            },
        },
    });

    let currentType = "bar";
    const initialTheme = readChartTheme();
    let chart = new ChartLib(ctx, {
        type: "bar",
        data: { labels: weekLabels, datasets: [getDatasetConfig("bar", initialTheme)] },
        options: buildOptions(initialTheme),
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
                btnLine?.classList.remove("btn-ghost", "theme-text-secondary");
                btnLine?.classList.add("btn-primary");
                btnBar?.classList.remove("btn-primary");
                btnBar?.classList.add("btn-ghost", "theme-text-secondary");
            } else {
                btnBar?.classList.remove("btn-ghost", "theme-text-secondary");
                btnBar?.classList.add("btn-primary");
                btnLine?.classList.remove("btn-primary");
                btnLine?.classList.add("btn-ghost", "theme-text-secondary");
            }
            const theme = readChartTheme();
            chart.destroy();
            chart = new ChartLib(ctx, {
                type,
                data: { labels: weekLabels, datasets: [getDatasetConfig(type, theme)] },
                options: buildOptions(theme),
            });
        },
        showAllWeeks: () => {
            chart.options.scales.x.min = 0;
            chart.options.scales.x.max = weekLabels.length - 1;
            chart.update();
        },
        zoomIn: () => performFocalZoom(0.78),
        zoomOut: () => performFocalZoom(1.28),
        applyTheme: (theme) => {
            chart.data.datasets[0] = getDatasetConfig(currentType, theme);
            applyCartesianChartTheme(chart, theme, theme.text);
        },
    };
}

function buildWeeklyComparisonChart(ChartLib, report) {
    const canvas = document.getElementById("weeklyChart");
    if (!canvas) return null;
    const theme = readChartTheme();
    const chart = new ChartLib(canvas.getContext("2d"), {
        type: "bar",
        data: {
            labels: report.daysOfWeek,
            datasets: [
                {
                    label: "This Week (Hours)",
                    data: report.currentWeekHours,
                    backgroundColor: theme.seriesPrimaryBg,
                    borderColor: theme.seriesPrimary,
                    borderWidth: 1.5,
                    borderRadius: 6,
                },
                {
                    label: "Last Week (Hours)",
                    data: report.previousWeekHours,
                    backgroundColor: theme.seriesSecondaryBg,
                    borderColor: theme.seriesSecondary,
                    borderWidth: 1.5,
                    borderRadius: 6,
                },
            ],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { labels: { color: theme.text, font: { family: "Inter", weight: "600" } } },
            },
            scales: {
                x: { ticks: { color: theme.muted }, grid: { color: theme.grid } },
                y: {
                    ticks: { color: theme.muted },
                    grid: { color: theme.grid },
                    title: { display: true, text: "Hours Spent", color: theme.muted },
                },
            },
        },
    });

    return {
        applyTheme: (nextTheme) => {
            chart.data.datasets[0].backgroundColor = nextTheme.seriesPrimaryBg;
            chart.data.datasets[0].borderColor = nextTheme.seriesPrimary;
            chart.data.datasets[1].backgroundColor = nextTheme.seriesSecondaryBg;
            chart.data.datasets[1].borderColor = nextTheme.seriesSecondary;
            applyCartesianChartTheme(chart, nextTheme, nextTheme.muted);
        },
    };
}

function buildPriorityDoughnutChart(ChartLib, report) {
    const canvas = document.getElementById("priorityChart");
    if (!canvas) return null;
    const theme = readChartTheme();
    const chart = new ChartLib(canvas.getContext("2d"), {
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
                    backgroundColor: [theme.doughnutHigh, theme.doughnutMedium, theme.doughnutLow],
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
                        color: theme.text,
                        font: { family: "Inter", weight: "600" },
                        boxWidth: 12,
                    },
                },
            },
            cutout: "70%",
        },
    });

    return {
        applyTheme: (nextTheme) => {
            chart.data.datasets[0].backgroundColor = [
                nextTheme.doughnutHigh,
                nextTheme.doughnutMedium,
                nextTheme.doughnutLow,
            ];
            chart.options.plugins.legend.labels.color = nextTheme.text;
            chart.update();
        },
    };
}

let themeChangeListener = null;

export function initPerformanceCharts(report) {
    if (typeof window.Chart !== "function") return;
    const studyControls = buildWeeklyStudyChart(window.Chart, report);
    document.getElementById("chart-btn-bar")?.addEventListener("click", () => studyControls.switchType?.("bar"));
    document.getElementById("chart-btn-line")?.addEventListener("click", () => studyControls.switchType?.("line"));
    document.getElementById("chart-fit-all-btn")?.addEventListener("click", () => studyControls.showAllWeeks?.());
    document.getElementById("chart-zoom-in-btn")?.addEventListener("click", () => studyControls.zoomIn?.());
    document.getElementById("chart-zoom-out-btn")?.addEventListener("click", () => studyControls.zoomOut?.());

    const comparisonControls = buildWeeklyComparisonChart(window.Chart, report);
    const priorityControls = buildPriorityDoughnutChart(window.Chart, report);

    if (themeChangeListener) {
        document.removeEventListener("workspace:theme-changed", themeChangeListener);
    }
    themeChangeListener = () => {
        const theme = readChartTheme();
        studyControls.applyTheme?.(theme);
        comparisonControls?.applyTheme(theme);
        priorityControls?.applyTheme(theme);
    };
    document.addEventListener("workspace:theme-changed", themeChangeListener);
}
