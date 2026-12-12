/**
 * Client-side presentation formatters for deadlines and focus durations.
 */

export function calculateDeadlineInfo(deadlineStr) {
    if (!deadlineStr) {
        return {
            text: "Set deadline",
            status: "none",
            cssClass: "theme-neutral-badge",
        };
    }

    try {
        const datePart = String(deadlineStr).split("T")[0];
        const parts = datePart.split("-").map(Number);
        if (parts.length !== 3 || parts.some(Number.isNaN)) {
            throw new Error("Invalid date");
        }

        const [year, month, day] = parts;
        const dueDate = new Date(year, month - 1, day);
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const diff = Math.round((dueDate.getTime() - today.getTime()) / 86400000);

        if (diff === 0) {
            return {
                text: "⚠️ Due Today",
                status: "today",
                cssClass: "theme-status-warning",
            };
        }
        if (diff === 1) {
            return {
                text: "⏳ 1 day left",
                status: "future",
                cssClass: "theme-accent-badge",
            };
        }
        if (diff > 1) {
            return {
                text: `⏳ ${diff} days left`,
                status: "future",
                cssClass: "theme-accent-badge",
            };
        }
        if (diff === -1) {
            return {
                text: "🚨 1 day overdue",
                status: "overdue",
                cssClass: "theme-status-error",
            };
        }
        return {
            text: `🚨 ${Math.abs(diff)} days overdue`,
            status: "overdue",
            cssClass: "theme-status-error",
        };
    } catch {
        return {
            text: "Set deadline",
            status: "none",
            cssClass: "theme-neutral-badge",
        };
    }
}

export function formatDuration(totalSeconds) {
    const secs = Math.max(0, Number(totalSeconds) || 0);
    if (secs >= 60) {
        return `${Math.floor(secs / 60)}m ${secs % 60}s`;
    }
    return `${secs}s`;
}
