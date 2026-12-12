/**
 * Client-side presentation formatters for deadlines and focus durations.
 */

export function calculateDeadlineInfo(deadlineStr) {
    if (!deadlineStr) {
        return {
            text: "Set deadline",
            status: "none",
            cssClass: "bg-slate-800/80 text-slate-400 border-white/10 hover:border-white/30",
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
                cssClass: "bg-amber-500/20 text-amber-300 border-amber-500/40",
            };
        }
        if (diff === 1) {
            return {
                text: "⏳ 1 day left",
                status: "future",
                cssClass: "bg-indigo-500/20 text-indigo-300 border-indigo-500/40",
            };
        }
        if (diff > 1) {
            return {
                text: `⏳ ${diff} days left`,
                status: "future",
                cssClass: "bg-indigo-500/20 text-indigo-300 border-indigo-500/40",
            };
        }
        if (diff === -1) {
            return {
                text: "🚨 1 day overdue",
                status: "overdue",
                cssClass: "bg-rose-500/20 text-rose-300 border-rose-500/40",
            };
        }
        return {
            text: `🚨 ${Math.abs(diff)} days overdue`,
            status: "overdue",
            cssClass: "bg-rose-500/20 text-rose-300 border-rose-500/40",
        };
    } catch {
        return {
            text: "Set deadline",
            status: "none",
            cssClass: "bg-slate-800/80 text-slate-400 border-white/10",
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
