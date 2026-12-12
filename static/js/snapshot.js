/**
 * Workspace Snapshot JSON export and validated Replace/Merge import UI controller.
 */

import { getSortPreference } from "./storage.js";
import {
    exportWorkspaceSnapshot,
    importWorkspaceSnapshot,
    validateWorkspaceSnapshot,
} from "./snapshotStore.js";
import { enhanceModalDialog } from "./dom.js";

let pendingSnapshot = null;

function showImportError(message) {
    pendingSnapshot = null;
    const errorBox = document.getElementById("import-error-alert");
    const errorMsg = document.getElementById("import-error-message");
    const summaryBox = document.getElementById("import-summary-box");
    const validActions = document.getElementById("import-valid-actions");

    if (errorMsg) errorMsg.textContent = message;
    errorBox?.classList.remove("hidden");
    summaryBox?.classList.add("hidden");
    validActions?.classList.add("hidden");

    document.getElementById("import_snapshot_modal")?.showModal();
}

function showImportChoices(snapshot) {
    pendingSnapshot = snapshot;
    const errorBox = document.getElementById("import-error-alert");
    const summaryBox = document.getElementById("import-summary-box");
    const summaryText = document.getElementById("import-summary-text");
    const validActions = document.getElementById("import-valid-actions");

    errorBox?.classList.add("hidden");
    if (summaryText) {
        summaryText.textContent =
            `Found ${snapshot.tasks.length} tasks, ` +
            `${snapshot.checklistItems.length} checklist items, and ` +
            `${snapshot.focusSessions.length} focus sessions.`;
    }
    summaryBox?.classList.remove("hidden");
    validActions?.classList.remove("hidden");

    document.getElementById("import_snapshot_modal")?.showModal();
}

export function initSnapshotControls(onImported) {
    const dialog = document.getElementById("import_snapshot_modal");
    enhanceModalDialog(dialog);

    const exportBtn = document.getElementById("export-workspace-btn");
    exportBtn?.addEventListener("click", async () => {
        const snapshot = await exportWorkspaceSnapshot();
        const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
            type: "application/json",
        });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        const dateStamp = new Date().toISOString().slice(0, 10);
        anchor.href = url;
        anchor.download = `workspace-snapshot-${dateStamp}.json`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(url);
    });

    const fileInput = document.getElementById("import-snapshot-input");
    const importBtn = document.getElementById("import-workspace-btn");
    importBtn?.addEventListener("click", () => fileInput?.click());

    fileInput?.addEventListener("change", async () => {
        const file = fileInput.files?.[0];
        fileInput.value = "";
        if (!file) return;

        try {
            const rawText = await file.text();
            const parsed = JSON.parse(rawText);
            const validation = validateWorkspaceSnapshot(parsed);
            if (!validation.valid) {
                showImportError(validation.error);
                return;
            }
            showImportChoices(parsed);
        } catch {
            showImportError("Invalid JSON file. Please select a valid Workspace Snapshot.");
        }
    });

    const executeImport = async (mode) => {
        if (!pendingSnapshot) return;
        const snapshot = pendingSnapshot;
        pendingSnapshot = null;

        try {
            await importWorkspaceSnapshot(snapshot, mode);
            dialog?.close();
            const sortSelect = document.getElementById("sort-selector");
            if (sortSelect) sortSelect.value = getSortPreference();
            if (typeof onImported === "function") {
                await onImported(mode);
            }
        } catch (err) {
            showImportError(err?.message || "Failed to import workspace snapshot.");
        }
    };

    document
        .getElementById("import-replace-btn")
        ?.addEventListener("click", () => void executeImport("replace"));
    document
        .getElementById("import-merge-btn")
        ?.addEventListener("click", () => void executeImport("merge"));
}
