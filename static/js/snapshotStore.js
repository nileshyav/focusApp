/**
 * Workspace Snapshot JSON export, schema validation, and Replace/Merge import.
 */

import { openWorkspaceDb, waitForTransaction, wrapRequest } from "./db.js";
import { buildTaskRecord, getSortPreference, setSortPreference } from "./storage.js";
import { DEFAULT_THEME, resolveValidTheme } from "./uiShell.js";

const VALID_MODES = new Set(["focus", "shortBreak", "longBreak"]);

export async function exportWorkspaceSnapshot() {
    const db = await openWorkspaceDb();
    const tx = db.transaction(["tasks", "checklistItems", "focusSessions"], "readonly");
    const [tasks, checklistItems, focusSessions] = await Promise.all([
        wrapRequest(tx.objectStore("tasks").getAll()),
        wrapRequest(tx.objectStore("checklistItems").getAll()),
        wrapRequest(tx.objectStore("focusSessions").getAll()),
    ]);

    let modeDurations = null;
    try {
        const rawDurations = localStorage.getItem("pomodoro_mode_durations");
        if (rawDurations) modeDurations = JSON.parse(rawDurations);
    } catch {
        modeDurations = null;
    }

    return {
        version: 1,
        exportedAt: new Date().toISOString(),
        tasks,
        checklistItems,
        focusSessions,
        preferences: {
            sortBy: getSortPreference(),
            theme: resolveValidTheme(localStorage.getItem("pomodoro_ui_theme") || DEFAULT_THEME),
            freeformActive: localStorage.getItem("pomodoro_freeform_active") || "false",
            freeformPositions: localStorage.getItem("pomodoro_freeform_positions") || null,
            componentIndexActive: localStorage.getItem("component_hover_index_active") || "false",
            modeDurations,
            currentMode: localStorage.getItem("pomodoro_current_mode") || "focus",
        },
    };
}

export function validateWorkspaceSnapshot(payload) {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        return { valid: false, error: "Snapshot must be a JSON object." };
    }
    if (payload.version !== 1) {
        return { valid: false, error: "Unsupported snapshot version (expected version 1)." };
    }
    if (
        !Array.isArray(payload.tasks) ||
        !Array.isArray(payload.checklistItems) ||
        !Array.isArray(payload.focusSessions)
    ) {
        return {
            valid: false,
            error: "Snapshot must include tasks, checklistItems, and focusSessions arrays.",
        };
    }

    for (const task of payload.tasks) {
        if (!task || typeof task !== "object" || typeof task.title !== "string" || !task.title.trim()) {
            return { valid: false, error: "Every task in the snapshot must have a non-empty title." };
        }
    }

    for (const item of payload.checklistItems) {
        if (
            !item ||
            typeof item !== "object" ||
            typeof item.text !== "string" ||
            !item.text.trim() ||
            item.todoId === undefined ||
            item.todoId === null
        ) {
            return {
                valid: false,
                error: "Every checklist item in the snapshot must include non-empty text and todoId.",
            };
        }
    }

    for (const session of payload.focusSessions) {
        if (
            !session ||
            typeof session !== "object" ||
            typeof session.durationMinutes !== "number" ||
            !Number.isFinite(session.durationMinutes) ||
            session.durationMinutes < 0 ||
            typeof session.completedAt !== "string" ||
            !session.completedAt.trim() ||
            Number.isNaN(Date.parse(session.completedAt))
        ) {
            return {
                valid: false,
                error: "Every focus session must include numeric durationMinutes and a valid completedAt date.",
            };
        }
    }

    return { valid: true };
}

function restorePreferences(prefs) {
    if (!prefs || typeof prefs !== "object") return;

    if (prefs.sortBy) setSortPreference(prefs.sortBy);
    if (typeof prefs.theme === "string" && prefs.theme) {
        localStorage.setItem("pomodoro_ui_theme", resolveValidTheme(prefs.theme));
    }
    if (prefs.freeformActive !== undefined) {
        localStorage.setItem(
            "pomodoro_freeform_active",
            String(prefs.freeformActive === true || prefs.freeformActive === "true")
        );
    }
    if (prefs.freeformPositions) {
        localStorage.setItem("pomodoro_freeform_positions", String(prefs.freeformPositions));
    } else {
        localStorage.removeItem("pomodoro_freeform_positions");
    }
    if (prefs.componentIndexActive !== undefined) {
        localStorage.setItem(
            "component_hover_index_active",
            String(prefs.componentIndexActive === true || prefs.componentIndexActive === "true")
        );
    }
    if (prefs.modeDurations && typeof prefs.modeDurations === "object") {
        localStorage.setItem("pomodoro_mode_durations", JSON.stringify(prefs.modeDurations));
    }
    if (typeof prefs.currentMode === "string" && VALID_MODES.has(prefs.currentMode)) {
        localStorage.setItem("pomodoro_current_mode", prefs.currentMode);
    }
}

export async function importWorkspaceSnapshot(snapshot, mode = "replace") {
    const validation = validateWorkspaceSnapshot(snapshot);
    if (!validation.valid) {
        throw new Error(validation.error);
    }

    const db = await openWorkspaceDb();
    const tx = db.transaction(["tasks", "checklistItems", "focusSessions"], "readwrite");
    const taskStore = tx.objectStore("tasks");
    const checklistStore = tx.objectStore("checklistItems");
    const sessionStore = tx.objectStore("focusSessions");

    if (mode === "replace") {
        taskStore.clear();
        checklistStore.clear();
        sessionStore.clear();
    }

    const idMap = new Map();
    for (const task of snapshot.tasks) {
        const record = buildTaskRecord(task);
        const newId = await wrapRequest(taskStore.add(record));
        if (task.id !== undefined && task.id !== null) {
            idMap.set(task.id, newId);
        }
    }

    for (const item of snapshot.checklistItems) {
        const mappedTodoId = idMap.get(item.todoId);
        if (mappedTodoId === undefined) continue;
        await wrapRequest(
            checklistStore.add({
                todoId: mappedTodoId,
                text: item.text.trim(),
                completed: Boolean(item.completed),
                createdAt: item.createdAt || new Date().toISOString(),
            })
        );
    }

    for (const session of snapshot.focusSessions) {
        const rawTaskId = session.taskId ?? session.todoId ?? null;
        const mappedTaskId = rawTaskId !== null ? (idMap.get(rawTaskId) ?? null) : null;
        await wrapRequest(
            sessionStore.add({
                taskId: mappedTaskId,
                durationMinutes: session.durationMinutes,
                completedAt: session.completedAt,
            })
        );
    }

    await waitForTransaction(tx);

    if (mode === "replace") {
        restorePreferences(snapshot.preferences);
    }
}
