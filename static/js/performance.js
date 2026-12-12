/**
 * Client-side Performance Report analytics computed directly from IndexedDB.
 */

import { listFocusSessions, listTasks } from "./storage.js";
import { initUiShell } from "./uiShell.js";
import { initPerformanceCharts } from "./charts.js";

function toLocalDayStart(dateInput) {
    const d = new Date(dateInput);
    if (Number.isNaN(d.getTime())) return null;
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function roundTo(val, decimals) {
    const factor = 10 ** decimals;
    return Math.round(val * factor) / factor;
}

export function computePerformanceReport(tasks, sessions, referenceDate = new Date()) {
    const today = new Date(
        referenceDate.getFullYear(),
        referenceDate.getMonth(),
        referenceDate.getDate()
    );
    const weekdayIndex = (today.getDay() + 6) % 7;
    const startOfCurrentWeek = new Date(today);
    startOfCurrentWeek.setDate(today.getDate() - weekdayIndex);

    const startOfPrevWeek = new Date(startOfCurrentWeek);
    startOfPrevWeek.setDate(startOfCurrentWeek.getDate() - 7);

    const endOfCurrentWeek = new Date(startOfCurrentWeek);
    endOfCurrentWeek.setDate(startOfCurrentWeek.getDate() + 7);

    const daysOfWeek = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const currentWeekMinutes = [0, 0, 0, 0, 0, 0, 0];
    const previousWeekMinutes = [0, 0, 0, 0, 0, 0, 0];

    const WEEKS_COUNT = 26;
    const weeksBuckets = [];
    for (let offset = WEEKS_COUNT - 1; offset >= 0; offset--) {
        const weekStart = new Date(startOfCurrentWeek);
        weekStart.setDate(startOfCurrentWeek.getDate() - offset * 7);
        const weekEnd = new Date(weekStart);
        weekEnd.setDate(weekStart.getDate() + 7);
        const weekLabel =
            offset === 0
                ? "This Week"
                : weekStart.toLocaleDateString("en-US", { month: "short", day: "numeric" });
        weeksBuckets.push({
            weekLabel,
            startMs: weekStart.getTime(),
            endMs: weekEnd.getTime(),
            minutes: 0,
        });
    }

    for (const session of sessions) {
        const sessionDay = toLocalDayStart(session.completedAt);
        if (!sessionDay) continue;
        const dayMs = sessionDay.getTime();
        const durationMins = Number(session.durationMinutes) || 0;

        if (dayMs >= startOfCurrentWeek.getTime() && dayMs < endOfCurrentWeek.getTime()) {
            const idx = (sessionDay.getDay() + 6) % 7;
            currentWeekMinutes[idx] += durationMins;
        } else if (dayMs >= startOfPrevWeek.getTime() && dayMs < startOfCurrentWeek.getTime()) {
            const idx = (sessionDay.getDay() + 6) % 7;
            previousWeekMinutes[idx] += durationMins;
        }

        for (const bucket of weeksBuckets) {
            if (dayMs >= bucket.startMs && dayMs < bucket.endMs) {
                bucket.minutes += durationMins;
                break;
            }
        }
    }

    const currentWeekHours = currentWeekMinutes.map((m) => roundTo(m / 60, 2));
    const previousWeekHours = previousWeekMinutes.map((m) => roundTo(m / 60, 2));

    const thisWeekTotalMins = currentWeekMinutes.reduce((sum, m) => sum + m, 0);
    const prevWeekTotalMins = previousWeekMinutes.reduce((sum, m) => sum + m, 0);
    const thisWeekHoursSum = roundTo(thisWeekTotalMins / 60, 1);
    const prevWeekHoursSum = roundTo(prevWeekTotalMins / 60, 1);

    let weeklyTrendPct = 0;
    if (prevWeekHoursSum > 0) {
        weeklyTrendPct = Math.trunc(((thisWeekHoursSum - prevWeekHoursSum) / prevWeekHoursSum) * 100);
    } else if (thisWeekHoursSum > 0) {
        weeklyTrendPct = 100;
    }

    const avgDailyHours = roundTo(thisWeekHoursSum / 7, 1);
    const completedTasks = tasks.filter((t) => Boolean(t.completed));
    const completedWithKarma = completedTasks.filter((t) => Number(t.karma) > 0);
    const avgKarmaScore =
        completedWithKarma.length > 0
            ? roundTo(
                  completedWithKarma.reduce((sum, t) => sum + Number(t.karma), 0) /
                      completedWithKarma.length,
                  1
              )
            : 0.0;

    const priorityStats = {
        high: tasks.filter((t) => (t.priority || "medium") === "high").length,
        medium: tasks.filter((t) => (t.priority || "medium") === "medium").length,
        low: tasks.filter((t) => (t.priority || "medium") === "low").length,
    };

    const weeksData = weeksBuckets.map((b) => ({
        weekLabel: b.weekLabel,
        hours: roundTo(b.minutes / 60, 1),
    }));

    return {
        totalTasks: tasks.length,
        totalCompletedTasks: completedTasks.length,
        thisWeekHoursSum,
        weeklyTrendPct,
        avgDailyHours,
        avgKarmaScore,
        priorityStats,
        weeksData,
        daysOfWeek,
        currentWeekHours,
        previousWeekHours,
    };
}

function renderKpiDom(report) {
    const setText = (id, text) => {
        const node = document.getElementById(id);
        if (node) node.textContent = String(text);
    };

    setText("kpi-weekly-hours", report.thisWeekHoursSum);
    setText("kpi-weekly-trend", `${report.weeklyTrendPct}% vs last week`);
    setText("kpi-completed-tasks", report.totalCompletedTasks);
    setText("kpi-avg-daily-hours", report.avgDailyHours);
    setText("kpi-avg-karma", Number(report.avgKarmaScore).toFixed(1));
    setText("badge-this-week-hours", `${report.thisWeekHoursSum} hrs`);
    setText("priority-count-high", report.priorityStats.high);
    setText("priority-count-medium", report.priorityStats.medium);
    setText("priority-count-low", report.priorityStats.low);
}

async function initPerformancePage() {
    initUiShell();
    const [tasks, sessions] = await Promise.all([listTasks(), listFocusSessions()]);
    const report = computePerformanceReport(tasks, sessions);
    window.__performanceReport = report;
    renderKpiDom(report);
    initPerformanceCharts(report);
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => void initPerformancePage());
} else {
    void initPerformancePage();
}
