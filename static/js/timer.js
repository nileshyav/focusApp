/**
 * Pomodoro focus & break timer controller backed by localStorage (durations/mode)
 * and browser IndexedDB (task stopwatch timeSpent + completed Focus Sessions).
 */

import {
    addTaskTimeSpent,
    countFocusSessions,
    recordFocusSession,
} from "./storage.js";
import { formatDuration } from "./formatters.js";

const DEFAULT_DURATIONS = {
    focus: 25 * 60,
    shortBreak: 5 * 60,
    longBreak: 15 * 60,
};
const VALID_MODES = new Set(["focus", "shortBreak", "longBreak"]);
const DEFAULT_ACTIVE_LABEL = "None (Click ▶️ on a task)";

let timerInterval = null;
let isRunning = false;
let activeTaskId = null;
let activeTaskTitle = DEFAULT_ACTIVE_LABEL;
let secondsTrackedForActiveTask = 0;

let modeDurations = { ...DEFAULT_DURATIONS };
let currentMode = "focus";
let timeRemaining = DEFAULT_DURATIONS.focus;

function loadTimerPreferences() {
    modeDurations = { ...DEFAULT_DURATIONS };
    const savedDurations = localStorage.getItem("pomodoro_mode_durations");
    if (savedDurations) {
        try {
            const parsed = JSON.parse(savedDurations);
            for (const mode of VALID_MODES) {
                const val = Number(parsed?.[mode]);
                if (Number.isFinite(val) && val > 0) {
                    modeDurations[mode] = val;
                }
            }
        } catch {
            // Keep defaults if localStorage is malformed
        }
    }
    const storedMode = localStorage.getItem("pomodoro_current_mode");
    currentMode = storedMode && VALID_MODES.has(storedMode) ? storedMode : "focus";
    timeRemaining = modeDurations[currentMode];
}

function saveTimerPreferences() {
    localStorage.setItem("pomodoro_mode_durations", JSON.stringify(modeDurations));
    localStorage.setItem("pomodoro_current_mode", currentMode);
}

function formatClock(totalSeconds) {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    const mm = String(minutes).padStart(2, "0");
    const ss = String(seconds).padStart(2, "0");
    return { mm, ss, text: `${mm}:${ss}` };
}

function updateDisplay() {
    const formatted = formatClock(timeRemaining);
    const mmEl = document.getElementById("digit-mm");
    const ssEl = document.getElementById("digit-ss");
    if (mmEl) mmEl.innerText = formatted.mm;
    if (ssEl) ssEl.innerText = formatted.ss;
    document.title = `${formatted.text} - ${currentMode === "focus" ? "Focusing" : "Break"}`;
}

function updateModeButtonsUI() {
    const focusBtn = document.getElementById("btn-focus");
    const shortBtn = document.getElementById("btn-short");
    const longBtn = document.getElementById("btn-long");
    if (focusBtn) focusBtn.innerText = `Focus (${Math.floor(modeDurations.focus / 60)}m)`;
    if (shortBtn) shortBtn.innerText = `Short Break (${Math.floor(modeDurations.shortBreak / 60)}m)`;
    if (longBtn) longBtn.innerText = `Long Break (${Math.floor(modeDurations.longBreak / 60)}m)`;

    document.querySelectorAll(".join-item").forEach((btn) => {
        btn.classList.remove("btn-primary");
        btn.classList.add("btn-ghost");
    });

    const activeBtn =
        currentMode === "focus" ? focusBtn : currentMode === "shortBreak" ? shortBtn : longBtn;
    if (activeBtn) {
        activeBtn.classList.remove("btn-ghost");
        activeBtn.classList.add("btn-primary");
    }
}

export function updateTaskPlayButtonsUI() {
    document.querySelectorAll(".btn-task-play").forEach((btn) => {
        btn.classList.remove("btn-error");
        btn.classList.add("btn-success");
        btn.innerHTML = '<i class="fa-solid fa-play"></i>';
        btn.title = "Start timer for this task";
    });

    if (activeTaskId) {
        const activeBtn = document.getElementById(`btn-play-${activeTaskId}`);
        if (activeBtn && isRunning) {
            activeBtn.classList.remove("btn-success");
            activeBtn.classList.add("btn-error");
            activeBtn.innerHTML = '<i class="fa-solid fa-pause"></i>';
            activeBtn.title = "Pause timer";
        }
    }
}

export async function refreshCompletedSessionsCount() {
    const countEl = document.getElementById("completed-count");
    if (!countEl) return;
    const total = await countFocusSessions();
    countEl.innerText = String(total);
}

async function flushTrackedTime() {
    const taskId = activeTaskId;
    const secondsToPersist = secondsTrackedForActiveTask;
    if (!taskId || secondsToPersist <= 0) return;

    secondsTrackedForActiveTask = 0;
    try {
        const updated = await addTaskTimeSpent(taskId, secondsToPersist);
        if (updated) {
            const timeSpan = document.getElementById(`task-time-text-${taskId}`);
            if (timeSpan) {
                timeSpan.setAttribute("data-seconds", String(updated.timeSpent));
                timeSpan.textContent = formatDuration(updated.timeSpent);
            }
        }
    } catch {
        if (activeTaskId === taskId) {
            secondsTrackedForActiveTask += secondsToPersist;
        }
    }
}

function cancelInlineEdit() {
    const editBox = document.getElementById("timer-edit-box");
    const wrapper = document.getElementById("display-wrapper");
    editBox?.classList.remove("flex");
    editBox?.classList.add("hidden");
    wrapper?.classList.remove("hidden");
}

function stopRunningInterval() {
    isRunning = false;
    clearInterval(timerInterval);
    timerInterval = null;
    const startText = document.getElementById("start-text");
    const startIcon = document.getElementById("start-icon");
    if (startText) startText.innerText = "Start";
    if (startIcon) startIcon.className = "fa-solid fa-play";
    updateTaskPlayButtonsUI();
}

async function pauseTimer() {
    stopRunningInterval();
    await flushTrackedTime();
}

async function resetTimer() {
    await pauseTimer();
    cancelInlineEdit();
    timeRemaining = modeDurations[currentMode];
    updateDisplay();
}

async function switchMode(mode) {
    if (!VALID_MODES.has(mode)) return;
    await pauseTimer();
    cancelInlineEdit();
    currentMode = mode;
    timeRemaining = modeDurations[mode];
    saveTimerPreferences();
    updateModeButtonsUI();
    updateDisplay();
}

async function handleTimerComplete() {
    const completedMode = currentMode;
    const completedSeconds = modeDurations[completedMode] || 0;
    const taskId = activeTaskId;
    const taskTitle = activeTaskTitle;

    stopRunningInterval();
    await flushTrackedTime();

    if (completedMode === "focus") {
        const durationMinutes =
            completedSeconds >= 60
                ? Math.round(completedSeconds / 60)
                : Number((completedSeconds / 60).toFixed(2));
        await recordFocusSession({ taskId, durationMinutes });
        await refreshCompletedSessionsCount();
        alert(`🎉 Focus session completed for "${taskTitle}"!`);
    } else {
        alert("⏰ Break is over!");
    }

    await resetTimer();
}

function startTimer() {
    cancelInlineEdit();
    if (isRunning) return;
    isRunning = true;

    const startText = document.getElementById("start-text");
    const startIcon = document.getElementById("start-icon");
    if (startText) startText.innerText = "Pause";
    if (startIcon) startIcon.className = "fa-solid fa-pause";
    updateTaskPlayButtonsUI();

    timerInterval = setInterval(() => {
        if (timeRemaining > 0) {
            timeRemaining--;

            if (currentMode === "focus" && activeTaskId) {
                secondsTrackedForActiveTask++;

                const timeSpan = document.getElementById(`task-time-text-${activeTaskId}`);
                if (timeSpan) {
                    const savedSecs = parseInt(timeSpan.getAttribute("data-seconds") || "0", 10);
                    timeSpan.textContent = formatDuration(savedSecs + secondsTrackedForActiveTask);
                }

                if (secondsTrackedForActiveTask >= 15) {
                    void flushTrackedTime();
                }
            }

            updateDisplay();
            if (timeRemaining === 0) {
                void handleTimerComplete();
            }
        }
    }, 1000);
}

function toggleTimer() {
    if (isRunning) {
        void pauseTimer();
    } else {
        startTimer();
    }
}

export async function toggleTaskTimer(id, title) {
    if (activeTaskId !== id) {
        const wasRunning = isRunning;
        if (wasRunning) stopRunningInterval();
        await flushTrackedTime();

        activeTaskId = id;
        activeTaskTitle = title;
        const activeTitleEl = document.getElementById("active-task-title");
        if (activeTitleEl) activeTitleEl.textContent = title;

        if (currentMode !== "focus") {
            await switchMode("focus");
        }
        startTimer();
    } else {
        toggleTimer();
    }
}

function enableInlineEdit(targetUnit = "mm") {
    if (isRunning) {
        void pauseTimer();
    }

    const currentFormatted = formatClock(timeRemaining);
    const inputMm = document.getElementById("input-mm");
    const inputSs = document.getElementById("input-ss");
    if (inputMm) inputMm.value = currentFormatted.mm;
    if (inputSs) inputSs.value = currentFormatted.ss;

    document.getElementById("display-wrapper")?.classList.add("hidden");
    const editBox = document.getElementById("timer-edit-box");
    editBox?.classList.remove("hidden");
    editBox?.classList.add("flex");

    const targetInput = targetUnit === "ss" ? inputSs : inputMm;
    setTimeout(() => {
        targetInput?.focus();
        targetInput?.select();
    }, 50);
}

function saveInlineEdit() {
    let mm = parseInt(document.getElementById("input-mm")?.value || "0", 10);
    let ss = parseInt(document.getElementById("input-ss")?.value || "0", 10);

    if (Number.isNaN(mm) || mm < 0) mm = 0;
    if (Number.isNaN(ss) || ss < 0) ss = 0;
    if (ss > 59) ss = 59;

    const newTotalSeconds = mm * 60 + ss;
    if (newTotalSeconds > 0) {
        modeDurations[currentMode] = newTotalSeconds;
        timeRemaining = newTotalSeconds;
    }

    saveTimerPreferences();
    cancelInlineEdit();
    updateModeButtonsUI();
    updateDisplay();
}

export function clearActiveTimerTask(deletedTodoId = null) {
    if (deletedTodoId === null || activeTaskId === deletedTodoId) {
        if (isRunning) stopRunningInterval();
        activeTaskId = null;
        secondsTrackedForActiveTask = 0;
        activeTaskTitle = DEFAULT_ACTIVE_LABEL;
        const activeTitleEl = document.getElementById("active-task-title");
        if (activeTitleEl) activeTitleEl.textContent = activeTaskTitle;
    }
}

export async function syncTimerFromStorage() {
    clearActiveTimerTask(null);
    loadTimerPreferences();
    cancelInlineEdit();
    updateModeButtonsUI();
    updateDisplay();
    await refreshCompletedSessionsCount();
}

export async function initTimer() {
    loadTimerPreferences();
    updateModeButtonsUI();
    updateDisplay();

    document.getElementById("btn-focus")?.addEventListener("click", () => void switchMode("focus"));
    document.getElementById("btn-short")?.addEventListener("click", () => void switchMode("shortBreak"));
    document.getElementById("btn-long")?.addEventListener("click", () => void switchMode("longBreak"));
    const bindDigitEdit = (id, unit) => {
        const node = document.getElementById(id);
        if (!node) return;
        node.addEventListener("click", () => enableInlineEdit(unit));
        node.addEventListener("dblclick", () => enableInlineEdit(unit));
        node.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                enableInlineEdit(unit);
            }
        });
    };
    bindDigitEdit("digit-mm", "mm");
    bindDigitEdit("digit-ss", "ss");
    document.getElementById("timer-set-btn")?.addEventListener("click", saveInlineEdit);
    document.getElementById("start-btn")?.addEventListener("click", toggleTimer);
    document.getElementById("reset-timer-btn")?.addEventListener("click", () => void resetTimer());

    document.getElementById("input-mm")?.addEventListener("keyup", (e) => {
        if (e.key === "Enter") saveInlineEdit();
    });
    document.getElementById("input-ss")?.addEventListener("keyup", (e) => {
        if (e.key === "Enter") saveInlineEdit();
    });

    await refreshCompletedSessionsCount();
}
