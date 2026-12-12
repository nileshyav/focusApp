/**
 * Low-level IndexedDB connection and transaction helpers for the browser Workspace.
 */

const DB_NAME = "focus_workspace_db";
const DB_VERSION = 1;

let dbPromise = null;

export function openWorkspaceDb() {
    if (dbPromise) return dbPromise;

    dbPromise = new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = (event) => {
            const db = event.target.result;

            if (!db.objectStoreNames.contains("tasks")) {
                db.createObjectStore("tasks", { keyPath: "id", autoIncrement: true });
            }

            if (!db.objectStoreNames.contains("checklistItems")) {
                const checklistStore = db.createObjectStore("checklistItems", {
                    keyPath: "id",
                    autoIncrement: true,
                });
                checklistStore.createIndex("by_todoId", "todoId", { unique: false });
            }

            if (!db.objectStoreNames.contains("focusSessions")) {
                const sessionStore = db.createObjectStore("focusSessions", {
                    keyPath: "id",
                    autoIncrement: true,
                });
                sessionStore.createIndex("by_completedAt", "completedAt", { unique: false });
            }
        };

        request.onsuccess = () => {
            const db = request.result;
            db.onclose = () => {
                dbPromise = null;
            };
            resolve(db);
        };
        request.onerror = () => {
            dbPromise = null;
            reject(request.error);
        };
        request.onblocked = () => {
            dbPromise = null;
        };
    });

    return dbPromise;
}

export function wrapRequest(request) {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

export function waitForTransaction(tx) {
    return new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error("Transaction aborted"));
    });
}
