/**
 * Shared safe DOM helpers and <dialog> progressive-enhancement utilities.
 */

export function el(tag, className = "", text = null) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== null) node.textContent = text;
    return node;
}

export function makeBadge(code, title, extraClass = "") {
    const badge = el("span", `dev-badge ${extraClass}`.trim(), code);
    badge.title = title;
    return badge;
}

/**
 * Enables light-dismiss fallback on <dialog closedby="any"> for browsers
 * without native closedBy support (e.g., Safari), and resets returnValue on close.
 */
export function enhanceModalDialog(dialog) {
    if (!dialog) return;

    dialog.addEventListener("close", () => {
        dialog.returnValue = "";
    });

    if (!("closedBy" in HTMLDialogElement.prototype) && dialog.getAttribute("closedby") === "any") {
        const isOutside = (event) => {
            const rect = dialog.getBoundingClientRect();
            return (
                event.clientX < rect.left ||
                event.clientX > rect.right ||
                event.clientY < rect.top ||
                event.clientY > rect.bottom
            );
        };

        let pressedOutside = false;
        dialog.addEventListener("pointerdown", (event) => {
            pressedOutside = isOutside(event);
        });
        dialog.addEventListener("pointerup", (event) => {
            if (pressedOutside && isOutside(event)) {
                dialog.close();
            }
        });
    }
}
