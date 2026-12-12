/**
 * Task Detail & Checklist Modal controller backed by browser IndexedDB.
 */

import {
    addChecklistItem,
    deleteChecklistItem,
    getTaskById,
    toggleChecklistItem,
    updateTask,
} from "./storage.js";
import { calculateDeadlineInfo, formatDuration } from "./formatters.js";
import { el, enhanceModalDialog, makeBadge } from "./dom.js";

function buildModalHeader(task) {
    const header = el("div", "border-b border-white/10 pb-4");

    const topRow = el("div", "flex items-start justify-between gap-3 mb-2");
    const heading = el(
        "h3",
        "text-xl font-bold text-slate-100 flex items-start gap-2 flex-1 min-w-0 break-all sm:break-words"
    );
    heading.id = "task-detail-modal-title";
    heading.appendChild(makeBadge("4", "[④] Task Description Modal Component", "text-xs mt-1"));
    heading.appendChild(makeBadge("4A", "[④.A] Task Details Header & Status", "mt-1"));
    heading.appendChild(el("i", "fa-solid fa-align-left text-indigo-400 mt-1 flex-shrink-0"));
    heading.appendChild(el("span", "break-all sm:break-words leading-tight", task.title));
    topRow.appendChild(heading);

    const statusBadge = el(
        "span",
        `badge ${task.completed ? "badge-success" : "badge-warning"} text-xs font-semibold flex-shrink-0 self-start mt-0.5 shadow-sm`,
        task.completed ? "Completed" : "In Progress"
    );
    topRow.appendChild(statusBadge);
    header.appendChild(topRow);

    const metaRow = el("div", "flex flex-wrap items-center gap-3 text-xs text-slate-400");
    const timeWrap = el("span", "flex items-center gap-1 text-indigo-300");
    timeWrap.appendChild(el("i", "fa-regular fa-clock"));
    timeWrap.appendChild(document.createTextNode(" Total Time Focused: "));
    timeWrap.appendChild(el("strong", "font-mono", formatDuration(task.timeSpent)));
    metaRow.appendChild(timeWrap);

    const deadlineInfo = calculateDeadlineInfo(task.deadline);
    if (deadlineInfo.text !== "Set deadline") {
        const dlBadge = el(
            "span",
            `badge badge-xs text-[11px] font-semibold gap-1 py-2 px-2.5 border rounded-md ${deadlineInfo.cssClass}`
        );
        dlBadge.appendChild(el("i", "fa-regular fa-calendar-days text-[10px]"));
        dlBadge.appendChild(document.createTextNode(` ${deadlineInfo.text}`));
        metaRow.appendChild(dlBadge);
    }

    if (task.karma && task.karma > 0) {
        const kBadge = el(
            "span",
            "badge badge-xs text-[11px] font-semibold gap-1 py-2 px-2.5 border rounded-md bg-purple-500/20 text-purple-300 border-purple-500/40"
        );
        kBadge.appendChild(el("i", "fa-solid fa-star text-[10px] text-amber-400"));
        kBadge.appendChild(document.createTextNode(` Karma: ${task.karma}/5`));
        metaRow.appendChild(kBadge);
    }

    if (task.checklistInfo && task.checklistInfo.hasChecklist) {
        const cBadge = el(
            "span",
            "badge badge-xs text-[11px] font-semibold gap-1 py-2 px-2.5 border rounded-md bg-indigo-500/20 text-indigo-300 border-indigo-500/40"
        );
        cBadge.appendChild(el("i", "fa-solid fa-list-check text-[10px]"));
        cBadge.appendChild(
            document.createTextNode(
                ` Checklist: ${task.checklistInfo.completedCount}/${task.checklistInfo.total}`
            )
        );
        metaRow.appendChild(cBadge);
    }

    header.appendChild(metaRow);
    return header;
}

function buildEditForm(task, onSaved) {
    const form = el("form", "flex flex-col gap-4");
    form.id = "task-detail-form";
    form.addEventListener("keydown", (event) => {
        if (event.key === "Enter" && !event.shiftKey && event.target.tagName !== "TEXTAREA") {
            event.preventDefault();
            form.requestSubmit();
        }
    });

    const fieldsStack = el("div", "flex flex-col gap-2.5");

    // Title
    const titleBox = el("div", "flex flex-col gap-1.5 bg-slate-950/60 p-3 rounded-xl border border-white/10");
    const titleLabel = el("label", "text-xs font-semibold text-slate-300 flex items-center justify-between");
    titleLabel.htmlFor = "task-title-input";
    const titleLeft = el("span", "flex items-center gap-1.5");
    titleLeft.appendChild(makeBadge("4A", "[④.A] Editable Task Title Input"));
    titleLeft.appendChild(el("i", "fa-solid fa-pen-to-square text-indigo-400"));
    titleLeft.appendChild(el("span", "", "Task Title:"));
    titleLabel.appendChild(titleLeft);
    titleLabel.appendChild(el("span", "text-[11px] text-slate-500", "Edit title"));
    titleBox.appendChild(titleLabel);

    const titleInput = el(
        "input",
        "input input-sm input-bordered input-primary w-full text-sm font-bold bg-slate-900 text-slate-100 focus:outline-none"
    );
    titleInput.type = "text";
    titleInput.id = "task-title-input";
    titleInput.name = "title";
    titleInput.value = task.title || "";
    titleInput.required = true;
    titleInput.autocomplete = "off";
    titleBox.appendChild(titleInput);
    fieldsStack.appendChild(titleBox);

    // Priority
    const priorityRow = el("div", "flex items-center justify-between bg-slate-950/60 p-3 rounded-xl border border-white/10");
    const priorityLabel = el("label", "text-xs font-semibold text-slate-300 flex items-center gap-1.5");
    priorityLabel.appendChild(makeBadge("4B", "[④.B] Modal Priority Dropdown"));
    priorityLabel.appendChild(el("i", "fa-solid fa-flag text-indigo-400"));
    priorityLabel.appendChild(document.createTextNode(" Task Priority:"));
    priorityRow.appendChild(priorityLabel);

    const prioritySelect = el("select", "select select-sm select-bordered select-primary text-xs font-bold bg-slate-900");
    prioritySelect.name = "priority";
    for (const [val, label] of [
        ["high", "🔥 High Priority"],
        ["medium", "⚡ Medium Priority"],
        ["low", "🌱 Low Priority"],
    ]) {
        const opt = el("option", "", label);
        opt.value = val;
        if ((task.priority || "medium") === val) opt.selected = true;
        prioritySelect.appendChild(opt);
    }
    priorityRow.appendChild(prioritySelect);
    fieldsStack.appendChild(priorityRow);

    // Deadline
    const deadlineRow = el("div", "flex items-center justify-between bg-slate-950/60 p-3 rounded-xl border border-white/10");
    const deadlineLabel = el("label", "text-xs font-semibold text-slate-300 flex items-center gap-1.5");
    deadlineLabel.appendChild(makeBadge("4E", "[④.E] Modal Deadline Input"));
    deadlineLabel.appendChild(el("i", "fa-regular fa-calendar-days text-indigo-400"));
    deadlineLabel.appendChild(document.createTextNode(" Target Deadline:"));
    deadlineRow.appendChild(deadlineLabel);

    const deadlineInput = el(
        "input",
        "input input-sm input-bordered input-primary text-xs font-mono font-bold bg-slate-900 text-slate-100"
    );
    deadlineInput.type = "date";
    deadlineInput.name = "deadline";
    deadlineInput.value = task.deadline || "";
    deadlineRow.appendChild(deadlineInput);
    fieldsStack.appendChild(deadlineRow);

    // Karma
    const karmaRow = el("div", "flex items-center justify-between bg-slate-950/60 p-3 rounded-xl border border-white/10");
    const karmaLabel = el("label", "text-xs font-semibold text-slate-300 flex items-center gap-1.5");
    karmaLabel.appendChild(makeBadge("4F", "[④.F] Modal Karma Rating (1-5)"));
    karmaLabel.appendChild(el("i", "fa-solid fa-star text-amber-400"));
    karmaLabel.appendChild(document.createTextNode(" Karma Score:"));
    karmaRow.appendChild(karmaLabel);

    const karmaSelect = el(
        "select",
        "select select-sm select-bordered select-primary text-xs font-bold bg-slate-900 text-purple-300"
    );
    karmaSelect.name = "karma";
    for (const [val, label] of [
        ["0", "⭐ None"],
        ["5", "⭐ 5/5 (Best)"],
        ["4", "⭐ 4/5 (Great)"],
        ["3", "⭐ 3/5 (Good)"],
        ["2", "⭐ 2/5 (Fair)"],
        ["1", "⭐ 1/5 (Worst)"],
    ]) {
        const opt = el("option", "", label);
        opt.value = val;
        if (String(task.karma || 0) === val) opt.selected = true;
        karmaSelect.appendChild(opt);
    }
    karmaRow.appendChild(karmaSelect);
    fieldsStack.appendChild(karmaRow);
    form.appendChild(fieldsStack);

    // Description
    const descBox = el("div", "flex flex-col gap-1.5");
    const descLabel = el("label", "text-xs font-semibold text-slate-300 flex items-center justify-between");
    descLabel.htmlFor = "task-description-input";
    const descLeft = el("span", "flex items-center gap-1");
    descLeft.appendChild(makeBadge("4C", "[④.C] Notes & Description Input"));
    descLeft.appendChild(el("span", "", "Task Notes & Description:"));
    descLabel.appendChild(descLeft);
    descLabel.appendChild(el("span", "text-slate-500 text-[11px]", "Saved locally in browser"));
    descBox.appendChild(descLabel);

    const descTextarea = el(
        "textarea",
        "textarea textarea-bordered textarea-primary w-full h-28 font-sans text-sm bg-slate-950/80 text-slate-100 placeholder-slate-500 focus:outline-none"
    );
    descTextarea.id = "task-description-input";
    descTextarea.name = "description";
    descTextarea.placeholder = "Add notes, details, links, or sub-steps for this task...";
    descTextarea.value = task.description || "";
    descBox.appendChild(descTextarea);
    form.appendChild(descBox);

    // Save button
    const btnRow = el("div", "flex items-center justify-end gap-2");
    btnRow.appendChild(makeBadge("4D", "[④.D] Save Details Button"));
    const saveBtn = el("button", "btn btn-primary btn-sm font-bold gap-2");
    saveBtn.type = "submit";
    saveBtn.appendChild(el("i", "fa-solid fa-floppy-disk"));
    saveBtn.appendChild(document.createTextNode(" Save Details"));
    btnRow.appendChild(saveBtn);
    form.appendChild(btnRow);

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const updatedTitle = titleInput.value.trim();
        await updateTask(task.id, {
            title: updatedTitle || task.title,
            description: descTextarea.value,
            priority: prioritySelect.value,
            deadline: deadlineInput.value,
            karma: Number(karmaSelect.value) || 0,
        });
        await onSaved();
    });

    return form;
}

function buildChecklistSection(task, onMutated) {
    const section = el("div", "border-t border-white/10 pt-4 flex flex-col gap-3");
    const info = task.checklistInfo || { items: [], total: 0, completedCount: 0, hasChecklist: false };

    const headerRow = el("div", "flex items-center justify-between");
    const titleLabel = el("label", "text-xs font-bold text-slate-200 flex items-center gap-1.5");
    titleLabel.appendChild(makeBadge("4G", "[④.G] Sub-todo Checklist Section"));
    titleLabel.appendChild(el("i", "fa-solid fa-list-check text-indigo-400"));
    titleLabel.appendChild(el("span", "", "Sub-task Checklist"));
    if (info.hasChecklist) {
        titleLabel.appendChild(
            el(
                "span",
                "text-[11px] text-slate-400 font-mono font-normal",
                ` (${info.completedCount}/${info.total} done)`
            )
        );
    }
    headerRow.appendChild(titleLabel);

    if (info.total > 0) {
        const progress = el("progress", "progress progress-primary w-24 h-2");
        progress.value = info.completedCount;
        progress.max = info.total;
        headerRow.appendChild(progress);
    }
    section.appendChild(headerRow);

    const addForm = el("form", "flex items-center gap-2");
    addForm.id = "checklist-add-form";
    const textInput = el(
        "input",
        "input input-sm input-bordered input-primary flex-1 bg-slate-950/80 text-xs text-slate-100 placeholder-slate-500"
    );
    textInput.type = "text";
    textInput.name = "text";
    textInput.placeholder = "Add a sub-task or checklist item...";
    textInput.required = true;
    textInput.autocomplete = "off";
    addForm.appendChild(textInput);

    const addBtn = el("button", "btn btn-sm btn-primary font-bold text-xs gap-1");
    addBtn.type = "submit";
    addBtn.appendChild(el("i", "fa-solid fa-plus text-xs"));
    addBtn.appendChild(document.createTextNode(" Add Sub-task"));
    addForm.appendChild(addBtn);

    addForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const text = textInput.value.trim();
        if (text) {
            await addChecklistItem(task.id, text);
            await onMutated();
        }
    });
    section.appendChild(addForm);

    if (info.items.length > 0) {
        const ul = el("ul", "flex flex-col gap-2 max-h-48 overflow-y-auto pr-1");
        for (const item of info.items) {
            const li = el(
                "li",
                "flex items-center justify-between p-2.5 bg-slate-950/60 hover:bg-slate-950/90 rounded-lg border border-white/10 text-xs transition-colors"
            );
            const left = el("div", "flex items-center gap-2.5 flex-1 min-w-0 pr-2");
            const checkbox = el(
                "input",
                "checkbox checkbox-xs checkbox-primary border-white/30 checked:border-primary"
            );
            checkbox.type = "checkbox";
            checkbox.checked = Boolean(item.completed);
            checkbox.addEventListener("change", async () => {
                await toggleChecklistItem(item.id);
                await onMutated();
            });
            left.appendChild(checkbox);
            left.appendChild(
                el(
                    "span",
                    `truncate ${item.completed ? "line-through text-slate-500" : "text-slate-200"}`,
                    item.text
                )
            );
            li.appendChild(left);

            const delBtn = el("button", "btn btn-ghost btn-xs text-rose-400 hover:bg-rose-500/20");
            delBtn.type = "button";
            delBtn.title = "Delete sub-task";
            delBtn.appendChild(el("i", "fa-regular fa-trash-can text-xs"));
            delBtn.addEventListener("click", async () => {
                await deleteChecklistItem(item.id);
                await onMutated();
            });
            li.appendChild(delBtn);
            ul.appendChild(li);
        }
        section.appendChild(ul);
    } else {
        section.appendChild(
            el(
                "div",
                "text-xs text-slate-500 italic py-1 text-center",
                "No sub-tasks created yet. Add one above!"
            )
        );
    }

    return section;
}

let onTasksChangedCallback = async () => {};

async function renderTaskDetailModal(todoId, savedSuccess = false) {
    const content = document.getElementById("task-detail-content");
    if (!content) return;

    const task = await getTaskById(todoId);
    if (!task) {
        content.replaceChildren(
            el("div", "text-center py-6 text-slate-400 text-sm", "Task not found.")
        );
        return;
    }

    const wrapper = el("div", "flex flex-col gap-4");
    wrapper.appendChild(buildModalHeader(task));

    if (savedSuccess) {
        const alertBox = el(
            "div",
            "alert alert-success bg-emerald-500/20 border-emerald-500/40 text-emerald-200 text-xs py-2 px-3"
        );
        alertBox.appendChild(el("i", "fa-solid fa-circle-check"));
        alertBox.appendChild(document.createTextNode(" Task details saved successfully!"));
        wrapper.appendChild(alertBox);
    }

    const refreshBoth = async (showSaved = false) => {
        await onTasksChangedCallback();
        await renderTaskDetailModal(todoId, showSaved);
    };

    wrapper.appendChild(buildEditForm(task, () => refreshBoth(true)));
    wrapper.appendChild(buildChecklistSection(task, () => refreshBoth(false)));

    content.replaceChildren(wrapper);
}

export async function openTaskDetailModal(todoId) {
    const dialog = document.getElementById("task_detail_modal");
    if (!dialog) return;

    await renderTaskDetailModal(todoId, false);
    if (!dialog.open) {
        dialog.showModal();
    }
}

export function initTaskDetailModal(onTasksChanged) {
    if (typeof onTasksChanged === "function") {
        onTasksChangedCallback = onTasksChanged;
    }
    const dialog = document.getElementById("task_detail_modal");
    enhanceModalDialog(dialog);
}
