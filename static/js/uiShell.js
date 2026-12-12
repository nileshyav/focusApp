/**
 * Shared UI Shell controller for Theme selection, Component Hover Index badges,
 * and Freeform draggable card layout, persisted in localStorage.
 */

const THEME_KEY = "pomodoro_ui_theme";
const COMPONENT_INDEX_KEY = "component_hover_index_active";
const FREEFORM_ACTIVE_KEY = "pomodoro_freeform_active";
const FREEFORM_POS_KEY = "pomodoro_freeform_positions";

export const DEFAULT_THEME = "charcoal";
export const VALID_THEMES = [
    "charcoal",
    "night",
    "dracula",
    "dim",
    "cyberpunk",
    "synthwave",
    "emerald",
];
const VALID_THEME_SET = new Set(VALID_THEMES);

let freeformObserverInitialized = false;

export function resolveValidTheme(themeName) {
    return typeof themeName === "string" && VALID_THEME_SET.has(themeName)
        ? themeName
        : DEFAULT_THEME;
}

export function applyThemeState() {
    const rawTheme = localStorage.getItem(THEME_KEY);
    const activeTheme = resolveValidTheme(rawTheme);
    document.documentElement.setAttribute("data-theme", activeTheme);
    const selector = document.getElementById("theme-selector");
    if (selector) selector.value = activeTheme;
    document.dispatchEvent(
        new CustomEvent("workspace:theme-changed", { detail: { theme: activeTheme } })
    );
}

export function applyComponentIndexState() {
    const isActive = localStorage.getItem(COMPONENT_INDEX_KEY) === "true";
    const btn = document.getElementById("component-index-toggle-btn");
    const btnText = document.getElementById("component-index-btn-text");

    if (isActive) {
        document.body.classList.add("show-component-index");
        if (btn) {
            btn.classList.remove("btn-outline");
            btn.classList.add("btn-primary");
        }
        if (btnText) btnText.innerText = "Component Index: ON";
    } else {
        document.body.classList.remove("show-component-index");
        if (btn) {
            btn.classList.remove("btn-primary");
            btn.classList.add("btn-outline");
        }
        if (btnText) btnText.innerText = "Component Index: OFF";
    }
}

function saveFreeformPositions() {
    if (localStorage.getItem(FREEFORM_ACTIVE_KEY) !== "true") return;
    const pCard = document.getElementById("pomodoro-card");
    const tCard = document.getElementById("todo-card");
    if (!pCard || !tCard) return;

    const positions = {
        pCard: {
            left: pCard.style.left,
            top: pCard.style.top,
            width: pCard.style.width,
            height: pCard.style.height,
        },
        tCard: {
            left: tCard.style.left,
            top: tCard.style.top,
            width: tCard.style.width,
            height: tCard.style.height,
        },
    };
    localStorage.setItem(FREEFORM_POS_KEY, JSON.stringify(positions));
}

function makeCardDraggable(card) {
    const dragBar = card.querySelector(".drag-handle-bar");
    if (!dragBar) return;

    dragBar.onmousedown = (e) => {
        if (localStorage.getItem(FREEFORM_ACTIVE_KEY) !== "true") return;
        let isDragging = true;
        const startX = e.clientX;
        const startY = e.clientY;
        const initialLeft = card.offsetLeft;
        const initialTop = card.offsetTop;
        card.style.zIndex = 30;

        document.onmousemove = (moveEvent) => {
            if (!isDragging) return;
            card.style.left = `${initialLeft + (moveEvent.clientX - startX)}px`;
            card.style.top = `${initialTop + (moveEvent.clientY - startY)}px`;
        };

        document.onmouseup = () => {
            if (!isDragging) return;
            isDragging = false;
            document.onmousemove = null;
            document.onmouseup = null;
            card.style.zIndex = 20;
            saveFreeformPositions();
        };
    };
}

export function applyFreeformLayoutState() {
    const pCard = document.getElementById("pomodoro-card");
    const tCard = document.getElementById("todo-card");
    const btn = document.getElementById("freeform-toggle-btn");
    const btnText = document.getElementById("freeform-btn-text");
    if (!pCard || !tCard || !btn) return;

    const isFreeform = localStorage.getItem(FREEFORM_ACTIVE_KEY) === "true";
    const dragBars = document.querySelectorAll(".drag-handle-bar");

    if (isFreeform) {
        document.body.classList.add("freeform-active");
        btn.classList.remove("btn-outline");
        btn.classList.add("btn-primary");
        if (btnText) btnText.innerText = "Freeform Mode: ON";
        dragBars.forEach((bar) => bar.classList.remove("hidden"));
        pCard.classList.add("freeform-card");
        tCard.classList.add("freeform-card");

        const savedPos = localStorage.getItem(FREEFORM_POS_KEY);
        if (savedPos) {
            try {
                const pos = JSON.parse(savedPos);
                if (pos.pCard) {
                    pCard.style.left = pos.pCard.left || "";
                    pCard.style.top = pos.pCard.top || "";
                    pCard.style.width = pos.pCard.width || "";
                    pCard.style.height = pos.pCard.height || "";
                }
                if (pos.tCard) {
                    tCard.style.left = pos.tCard.left || "";
                    tCard.style.top = pos.tCard.top || "";
                    tCard.style.width = pos.tCard.width || "";
                    tCard.style.height = pos.tCard.height || "";
                }
            } catch {
                // Ignore malformed coordinates
            }
        } else {
            pCard.style.left = "40px";
            pCard.style.top = "120px";
            pCard.style.width = "460px";
            tCard.style.left = "530px";
            tCard.style.top = "120px";
            tCard.style.width = "480px";
        }

        makeCardDraggable(pCard);
        makeCardDraggable(tCard);
    } else {
        document.body.classList.remove("freeform-active");
        btn.classList.remove("btn-primary");
        btn.classList.add("btn-outline");
        if (btnText) btnText.innerText = "Freeform Mode: OFF";
        dragBars.forEach((bar) => bar.classList.add("hidden"));

        for (const card of [pCard, tCard]) {
            card.classList.remove("freeform-card");
            card.style.left = "";
            card.style.top = "";
            card.style.width = "";
            card.style.height = "";
        }
    }
}

export function syncUiShellFromStorage() {
    applyThemeState();
    applyComponentIndexState();
    applyFreeformLayoutState();
}

export function initUiShell() {
    syncUiShellFromStorage();

    const themeSelect = document.getElementById("theme-selector");
    themeSelect?.addEventListener("change", () => {
        localStorage.setItem(THEME_KEY, themeSelect.value);
        applyThemeState();
    });

    const indexBtn = document.getElementById("component-index-toggle-btn");
    indexBtn?.addEventListener("click", () => {
        const next = localStorage.getItem(COMPONENT_INDEX_KEY) !== "true";
        localStorage.setItem(COMPONENT_INDEX_KEY, String(next));
        applyComponentIndexState();
    });

    const freeformBtn = document.getElementById("freeform-toggle-btn");
    freeformBtn?.addEventListener("click", () => {
        const next = localStorage.getItem(FREEFORM_ACTIVE_KEY) !== "true";
        localStorage.setItem(FREEFORM_ACTIVE_KEY, String(next));
        applyFreeformLayoutState();
    });

    if (!freeformObserverInitialized) {
        const pCard = document.getElementById("pomodoro-card");
        const tCard = document.getElementById("todo-card");
        if (pCard && tCard && typeof ResizeObserver === "function") {
            const observer = new ResizeObserver(() => saveFreeformPositions());
            observer.observe(pCard);
            observer.observe(tCard);
            freeformObserverInitialized = true;
        }
    }
}
