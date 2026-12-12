/**
 * Main Workspace entry point: wires Tasks, Detail Modal, Pomodoro Timer,
 * Workspace Snapshot export/import, and UI Shell controls with explicit imports.
 */

import {
    createTask,
    deleteTask,
    getSortPreference,
    listTasks,
    setSortPreference,
    toggleTaskCompletion,
    updateTask,
} from "./storage.js";
import { calculateDeadlineInfo, formatDuration } from "./formatters.js";
import { el, makeBadge } from "./dom.js";
import { initTaskDetailModal, openTaskDetailModal } from "./taskModal.js";
import {
    clearActiveTimerTask,
    initTimer,
    refreshCompletedSessionsCount,
    syncTimerFromStorage,
    toggleTaskTimer,
    updateTaskPlayButtonsUI,
} from "./timer.js";
import { initSnapshotControls } from "./snapshot.js";
import { initUiShell, syncUiShellFromStorage } from "./uiShell.js";

function buildPrioritySelect(task) {
    const priorityStyles = {
        high: "bg-rose-500/20 border-rose-500/40 text-rose-300 hover:bg-rose-500/30",
        low: "bg-emerald-500/20 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/30",
        medium: "bg-amber-500/20 border-amber-500/40 text-amber-300 hover:bg-amber-500/30",
    };
    const current = task.priority || "medium";
    const style = priorityStyles[current] || priorityStyles.medium;

    const select = el(
        "select",
        `select select-ghost select-xs text-[11px] font-bold h-6 min-h-0 px-2 py-0 border rounded-md cursor-pointer transition-all ${style}`
    );
    select.name = "priority";
    select.title = "Click to change priority instantly";

    for (const [val, label] of [
        ["high", "🔥 High"],
        ["medium", "⚡ Medium"],
        ["low", "🌱 Low"],
    ]) {
        const opt = el("option", "", label);
        opt.value = val;
        if (current === val) opt.selected = true;
        select.appendChild(opt);
    }

    select.addEventListener("change", async () => {
        await updateTask(task.id, { priority: select.value });
        await renderTodoList();
    });

    return select;
}

function buildDeadlineControl(task) {
    const deadlineInfo = calculateDeadlineInfo(task.deadline);
    const group = el("div", "relative group/deadline");
    const label = el(
        "label",
        `badge badge-xs text-[11px] font-semibold gap-1.5 h-6 px-2 py-0 border rounded-md cursor-pointer transition-all ${deadlineInfo.cssClass}`
    );
    label.title = "Click to pick or change deadline date";

    label.appendChild(el("i", "fa-regular fa-calendar-days text-[10px]"));
    label.appendChild(el("span", "", deadlineInfo.text));

    const dateInput = el("input", "absolute inset-0 opacity-0 cursor-pointer w-full h-full");
    dateInput.type = "date";
    dateInput.name = "deadline";
    dateInput.value = task.deadline || "";
    dateInput.addEventListener("change", async () => {
        await updateTask(task.id, { deadline: dateInput.value });
        await renderTodoList();
    });

    label.appendChild(dateInput);
    group.appendChild(label);
    return group;
}

function buildTaskElement(task) {
    const li = el(
        "li",
        "flex items-center justify-between p-4 bg-slate-900/60 hover:bg-slate-900/90 rounded-xl border border-white/10 hover:border-white/20 transition-all shadow-md group"
    );
    li.id = `todo-item-${task.id}`;

    const leftBlock = el("div", "flex items-start gap-3 flex-1 overflow-hidden pr-2");

    const checkboxWrap = el("div", "flex items-center mt-1");
    checkboxWrap.appendChild(makeBadge("3B", "[③.B] Task Checkbox"));
    const checkbox = el(
        "input",
        "checkbox checkbox-primary checkbox-sm border-white/30 checked:border-primary transition-all duration-200"
    );
    checkbox.type = "checkbox";
    checkbox.checked = Boolean(task.completed);
    checkbox.addEventListener("change", async () => {
        await toggleTaskCompletion(task.id);
        await renderTodoList();
    });
    checkboxWrap.appendChild(checkbox);
    leftBlock.appendChild(checkboxWrap);

    const metaCol = el("div", "flex flex-col items-start gap-1.5 min-w-0 flex-1");

    const titleRow = el("div", "flex items-start gap-1.5 flex-wrap w-full");
    const titleClasses = task.completed
        ? "line-through text-slate-400"
        : "text-slate-100 hover:text-indigo-300";
    const titleTrigger = el(
        "span",
        `font-medium text-sm md:text-base transition-all select-none cursor-pointer flex items-start gap-1.5 break-all sm:break-words whitespace-normal leading-snug flex-1 min-w-0 ${titleClasses}`
    );
    titleTrigger.title = "[③.C] Click title to view & edit details";
    titleTrigger.addEventListener("click", () => void openTaskDetailModal(task.id));
    titleTrigger.appendChild(makeBadge("3C", "[③.C] Task Title Click Trigger", "mt-0.5"));
    titleTrigger.appendChild(el("span", "break-all sm:break-words", task.title));
    titleRow.appendChild(titleTrigger);

    if (task.description) {
        const noteIcon = el("i", "fa-solid fa-align-left text-xs text-indigo-400 opacity-80 flex-shrink-0");
        noteIcon.title = "Has notes & description";
        titleRow.appendChild(noteIcon);
    }

    if (task.checklistInfo && task.checklistInfo.hasChecklist) {
        const checklistBadge = el(
            "span",
            "badge badge-xs text-[10px] font-semibold gap-1 py-1 px-1.5 border rounded bg-indigo-500/20 text-indigo-300 border-indigo-500/40 cursor-pointer"
        );
        checklistBadge.title = `Sub-tasks checklist: ${task.checklistInfo.completedCount}/${task.checklistInfo.total} done`;
        checklistBadge.appendChild(el("i", "fa-solid fa-list-check text-[9px]"));
        checklistBadge.appendChild(
            document.createTextNode(` ${task.checklistInfo.completedCount}/${task.checklistInfo.total}`)
        );
        checklistBadge.addEventListener("click", () => void openTaskDetailModal(task.id));
        titleRow.appendChild(checklistBadge);
    }

    metaCol.appendChild(titleRow);

    const subRow = el("div", "flex flex-wrap items-center gap-2");
    subRow.addEventListener("click", (e) => e.stopPropagation());

    const priorityWrap = el("div", "flex items-center gap-1");
    priorityWrap.appendChild(makeBadge("3D", "[③.D] Task Priority Selector"));
    priorityWrap.appendChild(buildPrioritySelect(task));
    subRow.appendChild(priorityWrap);

    const deadlineWrap = el("div", "flex items-center gap-1");
    deadlineWrap.appendChild(makeBadge("3H", "[③.H] Deadline Days Remaining Badge"));
    deadlineWrap.appendChild(buildDeadlineControl(task));
    subRow.appendChild(deadlineWrap);

    if (task.karma && task.karma > 0) {
        const karmaWrap = el("div", "flex items-center gap-1");
        karmaWrap.appendChild(makeBadge("3I", "[③.I] Read-only Karma Score Display"));
        const karmaBadge = el(
            "span",
            "badge badge-xs text-[11px] font-semibold gap-1 h-6 px-2 py-0 border rounded-md bg-purple-500/20 text-purple-300 border-purple-500/40"
        );
        karmaBadge.title = `Karma Score: ${task.karma}/5 (Edit in Task Description Modal)`;
        karmaBadge.appendChild(el("i", "fa-solid fa-star text-[10px] text-amber-400"));
        karmaBadge.appendChild(document.createTextNode(` Karma: ${task.karma}/5`));
        karmaWrap.appendChild(karmaBadge);
        subRow.appendChild(karmaWrap);
    }

    metaCol.appendChild(subRow);
    leftBlock.appendChild(metaCol);
    li.appendChild(leftBlock);

    const rightControls = el("div", "flex items-center gap-2 flex-shrink-0");

    const timeWrap = el("div", "flex items-center gap-1");
    timeWrap.appendChild(makeBadge("3E", "[③.E] Focus Time Badge"));
    const timeBadge = el(
        "div",
        "badge badge-primary badge-outline text-xs gap-1 py-3 px-3 font-mono border-primary/40 bg-primary/10 text-indigo-300"
    );
    timeBadge.id = `task-time-badge-${task.id}`;
    timeBadge.title = "Total focus time spent";
    timeBadge.appendChild(el("i", "fa-regular fa-clock text-xs"));
    const timeText = el("span", "", formatDuration(task.timeSpent));
    timeText.id = `task-time-text-${task.id}`;
    timeText.setAttribute("data-seconds", String(task.timeSpent || 0));
    timeBadge.appendChild(timeText);
    timeWrap.appendChild(timeBadge);
    rightControls.appendChild(timeWrap);

    const playWrap = el("div", "flex items-center gap-1");
    playWrap.appendChild(makeBadge("3F", "[③.F] Task Play/Pause Button"));
    const playBtn = el(
        "button",
        "btn btn-circle btn-sm btn-success btn-task-play text-xs shadow-md shadow-emerald-500/20 hover:scale-105 transition-transform"
    );
    playBtn.type = "button";
    playBtn.id = `btn-play-${task.id}`;
    playBtn.title = "Start timer for this task";
    playBtn.appendChild(el("i", "fa-solid fa-play"));
    playBtn.addEventListener("click", () => void toggleTaskTimer(task.id, task.title));
    playWrap.appendChild(playBtn);
    rightControls.appendChild(playWrap);

    const deleteWrap = el("div", "flex items-center gap-1");
    deleteWrap.appendChild(makeBadge("3G", "[③.G] Delete Task Button"));
    const deleteBtn = el(
        "button",
        "btn btn-square btn-sm btn-ghost text-rose-400 hover:bg-rose-500/20 hover:text-rose-200 transition-colors"
    );
    deleteBtn.type = "button";
    deleteBtn.title = "Delete task";
    deleteBtn.appendChild(el("i", "fa-regular fa-trash-can"));
    deleteBtn.addEventListener("click", async () => {
        await deleteTask(task.id);
        clearActiveTimerTask(task.id);
        await renderTodoList();
    });
    deleteWrap.appendChild(deleteBtn);
    rightControls.appendChild(deleteWrap);

    li.appendChild(rightControls);
    return li;
}

export async function renderTodoList() {
    const container = document.getElementById("todo-list");
    if (!container) return;

    const tasks = await listTasks(getSortPreference());
    const ul = el("ul", "flex flex-col gap-3");
    if (tasks.length === 0) {
        ul.appendChild(
            el(
                "li",
                "text-center py-10 text-slate-400 text-sm italic",
                "No tasks available. Add one above to get started!"
            )
        );
    } else {
        for (const task of tasks) {
            ul.appendChild(buildTaskElement(task));
        }
    }

    container.replaceChildren(ul);
    updateTaskPlayButtonsUI();
}

async function initWorkspace() {
    initUiShell();

    const sortSelector = document.getElementById("sort-selector");
    if (sortSelector) {
        sortSelector.value = getSortPreference();
        sortSelector.addEventListener("change", async () => {
            setSortPreference(sortSelector.value);
            await renderTodoList();
        });
    }

    const addForm = document.getElementById("add-todo-form");
    addForm?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const titleInput = addForm.querySelector('input[name="title"]');
        const prioritySelect = addForm.querySelector('select[name="priority"]');
        const title = titleInput ? titleInput.value.trim() : "";
        const priority = prioritySelect ? prioritySelect.value : "medium";

        if (title) {
            await createTask({ title, priority });
            addForm.reset();
            await renderTodoList();
        }
    });

    initTaskDetailModal(renderTodoList);
    initSnapshotControls(async (mode) => {
        if (mode === "replace") {
            syncUiShellFromStorage();
            await syncTimerFromStorage();
        } else {
            await refreshCompletedSessionsCount();
        }
        await renderTodoList();
    });

    await initTimer();
    await renderTodoList();
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => void initWorkspace());
} else {
    void initWorkspace();
}
