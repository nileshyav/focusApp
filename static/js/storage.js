/**
 * Entity persistence for Tasks, ChecklistItems, FocusSessions, and sort preferences.
 */

import { openWorkspaceDb, waitForTransaction, wrapRequest } from "./db.js";

const SORT_PREF_KEY = "workspace_sort_by";
const ALLOWED_SORTS = new Set(["created_at", "priority", "deadline"]);
const ALLOWED_PRIORITIES = new Set(["high", "medium", "low"]);

function normalizePriority(value) {
    const normalized = String(value || "medium").trim().toLowerCase();
    return ALLOWED_PRIORITIES.has(normalized) ? normalized : "medium";
}

export function buildTaskRecord(input) {
    return {
        title: String(input.title || "").trim(),
        completed: Boolean(input.completed),
        timeSpent: Math.max(0, Number(input.timeSpent) || 0),
        description: String(input.description || "").trim(),
        priority: normalizePriority(input.priority),
        deadline: String(input.deadline || "").trim(),
        karma: Math.max(0, Math.min(5, Number(input.karma) || 0)),
        createdAt: input.createdAt || new Date().toISOString(),
    };
}

function attachChecklistSummary(task, items) {
    const sorted = [...items].sort((a, b) => a.id - b.id);
    const completedCount = sorted.filter((i) => i.completed).length;
    return {
        ...task,
        checklistInfo: {
            items: sorted,
            total: sorted.length,
            completedCount,
            hasChecklist: sorted.length > 0,
        },
    };
}

export function getSortPreference() {
    const val = localStorage.getItem(SORT_PREF_KEY) || "created_at";
    return ALLOWED_SORTS.has(val) ? val : "created_at";
}

export function setSortPreference(sortBy) {
    const normalized = ALLOWED_SORTS.has(sortBy) ? sortBy : "created_at";
    localStorage.setItem(SORT_PREF_KEY, normalized);
    return normalized;
}

export function sortTasks(tasks, sortBy) {
    const priorityRank = { high: 1, medium: 2, low: 3 };
    return [...tasks].sort((a, b) => {
        if (Boolean(a.completed) !== Boolean(b.completed)) {
            return a.completed ? 1 : -1;
        }
        if (sortBy === "priority") {
            const rankA = priorityRank[normalizePriority(a.priority)] ?? 4;
            const rankB = priorityRank[normalizePriority(b.priority)] ?? 4;
            if (rankA !== rankB) return rankA - rankB;
        } else if (sortBy === "deadline") {
            const dA = a.deadline || null;
            const dB = b.deadline || null;
            if (!dA && dB) return 1;
            if (dA && !dB) return -1;
            if (dA && dB && dA !== dB) return dA.localeCompare(dB);
        }
        return (b.id || 0) - (a.id || 0);
    });
}

export async function listTasks(sortBy = getSortPreference()) {
    const db = await openWorkspaceDb();
    const tx = db.transaction(["tasks", "checklistItems"], "readonly");
    const [rawTasks, allItems] = await Promise.all([
        wrapRequest(tx.objectStore("tasks").getAll()),
        wrapRequest(tx.objectStore("checklistItems").getAll()),
    ]);

    const itemsByTodo = new Map();
    for (const item of allItems) {
        if (!itemsByTodo.has(item.todoId)) itemsByTodo.set(item.todoId, []);
        itemsByTodo.get(item.todoId).push(item);
    }

    return sortTasks(rawTasks, sortBy).map((task) =>
        attachChecklistSummary(task, itemsByTodo.get(task.id) || [])
    );
}

export async function getTaskById(todoId) {
    const db = await openWorkspaceDb();
    const tx = db.transaction(["tasks", "checklistItems"], "readonly");
    const task = await wrapRequest(tx.objectStore("tasks").get(todoId));
    if (!task) return null;

    const checklist = await wrapRequest(
        tx.objectStore("checklistItems").index("by_todoId").getAll(todoId)
    );
    return attachChecklistSummary(task, checklist);
}

export async function createTask(input) {
    const record = buildTaskRecord({ ...input, completed: false, timeSpent: 0 });
    if (!record.title) return null;

    const db = await openWorkspaceDb();
    const tx = db.transaction("tasks", "readwrite");
    const id = await wrapRequest(tx.objectStore("tasks").add(record));
    await waitForTransaction(tx);
    return { id, ...record };
}

export async function updateTask(todoId, patch) {
    const db = await openWorkspaceDb();
    const tx = db.transaction("tasks", "readwrite");
    const store = tx.objectStore("tasks");
    const existing = await wrapRequest(store.get(todoId));
    if (!existing) return null;

    const updated = { ...existing };
    if (patch.title !== undefined) {
        const trimmed = String(patch.title).trim();
        if (trimmed) updated.title = trimmed;
    }
    if (patch.completed !== undefined) updated.completed = Boolean(patch.completed);
    if (patch.timeSpent !== undefined) updated.timeSpent = Math.max(0, Number(patch.timeSpent) || 0);
    if (patch.description !== undefined) updated.description = String(patch.description).trim();
    if (patch.priority !== undefined) updated.priority = normalizePriority(patch.priority);
    if (patch.deadline !== undefined) updated.deadline = String(patch.deadline).trim();
    if (patch.karma !== undefined) updated.karma = Math.max(0, Math.min(5, Number(patch.karma) || 0));

    await wrapRequest(store.put(updated));
    await waitForTransaction(tx);
    return updated;
}

export async function toggleTaskCompletion(todoId) {
    const db = await openWorkspaceDb();
    const tx = db.transaction("tasks", "readwrite");
    const store = tx.objectStore("tasks");
    const existing = await wrapRequest(store.get(todoId));
    if (!existing) return null;

    const updated = { ...existing, completed: !existing.completed };
    await wrapRequest(store.put(updated));
    await waitForTransaction(tx);
    return updated;
}

export async function deleteTask(todoId) {
    const db = await openWorkspaceDb();
    const tx = db.transaction(["tasks", "checklistItems"], "readwrite");
    const checklistStore = tx.objectStore("checklistItems");
    const relatedKeys = await wrapRequest(checklistStore.index("by_todoId").getAllKeys(todoId));
    for (const key of relatedKeys) {
        checklistStore.delete(key);
    }
    tx.objectStore("tasks").delete(todoId);
    await waitForTransaction(tx);
}

export async function addChecklistItem(todoId, text) {
    const trimmed = String(text || "").trim();
    if (!trimmed) return null;

    const db = await openWorkspaceDb();
    const tx = db.transaction("checklistItems", "readwrite");
    const record = {
        todoId,
        text: trimmed,
        completed: false,
        createdAt: new Date().toISOString(),
    };
    const id = await wrapRequest(tx.objectStore("checklistItems").add(record));
    await waitForTransaction(tx);
    return { id, ...record };
}

export async function toggleChecklistItem(itemId) {
    const db = await openWorkspaceDb();
    const tx = db.transaction("checklistItems", "readwrite");
    const store = tx.objectStore("checklistItems");
    const existing = await wrapRequest(store.get(itemId));
    if (!existing) return null;

    const updated = { ...existing, completed: !existing.completed };
    await wrapRequest(store.put(updated));
    await waitForTransaction(tx);
    return updated;
}

export async function deleteChecklistItem(itemId) {
    const db = await openWorkspaceDb();
    const tx = db.transaction("checklistItems", "readwrite");
    await wrapRequest(tx.objectStore("checklistItems").delete(itemId));
    await waitForTransaction(tx);
}

export async function addTaskTimeSpent(todoId, additionalSeconds) {
    const delta = Math.max(0, Math.floor(Number(additionalSeconds) || 0));
    if (!todoId || delta <= 0) return null;

    const db = await openWorkspaceDb();
    const tx = db.transaction("tasks", "readwrite");
    const store = tx.objectStore("tasks");
    const existing = await wrapRequest(store.get(todoId));
    if (!existing) return null;

    const updated = { ...existing, timeSpent: (Number(existing.timeSpent) || 0) + delta };
    await wrapRequest(store.put(updated));
    await waitForTransaction(tx);
    return updated;
}

export async function recordFocusSession({ taskId = null, durationMinutes, completedAt = null }) {
    const db = await openWorkspaceDb();
    const tx = db.transaction("focusSessions", "readwrite");
    const record = {
        taskId: taskId ?? null,
        durationMinutes: Math.max(0, Number(durationMinutes) || 0),
        completedAt: completedAt || new Date().toISOString(),
    };
    const id = await wrapRequest(tx.objectStore("focusSessions").add(record));
    await waitForTransaction(tx);
    return { id, ...record };
}

export async function listFocusSessions() {
    const db = await openWorkspaceDb();
    const tx = db.transaction("focusSessions", "readonly");
    const sessions = await wrapRequest(tx.objectStore("focusSessions").getAll());
    return sessions.sort((a, b) => String(b.completedAt).localeCompare(String(a.completedAt)));
}

export async function countFocusSessions() {
    const db = await openWorkspaceDb();
    const tx = db.transaction("focusSessions", "readonly");
    return wrapRequest(tx.objectStore("focusSessions").count());
}
