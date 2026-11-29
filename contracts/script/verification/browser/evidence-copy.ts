// SPDX-License-Identifier: MIT OR Apache-2.0

/**
 * Copies explicitly selected evidence using the browser clipboard.
 * Falls back to a selectable text area if clipboard access is denied.
 */
export function enableEvidenceCopy(
    button: HTMLButtonElement,
    getEvidence: () => unknown,
): void {
    button.disabled = false;
    button.textContent = "Copy evidence JSON";

    button.onclick = async () => {
        const json = JSON.stringify(
            getEvidence(),
            null,
            2
        ) + "\n";

        try {
            await navigator.clipboard.writeText(json);

            button.textContent = "Copied!";

            console.log(
                "[PASS] Evidence copied to clipboard"
            );
        } catch {
            let field =
                document.querySelector<HTMLTextAreaElement>(
                    "#evidence-json"
                );

            if (!field) {
                field = document.createElement("textarea");
                field.id = "evidence-json";
                field.readOnly = true;
                field.rows = 16;
                field.style.width = "100%";

                button.after(field);
            }

            field.value = json;
            field.focus();
            field.select();

            button.textContent = "Press Ctrl+C";

            console.warn(
                "Clipboard unavailable. JSON selected for manual copy."
            );
        }
    };
}

/**
 * Displays validity according to consensus timestamps.
 * This is a developer aid, not a transaction scheduler.
 */
export function displayValidity(
    validBefore: bigint,
    getTimestamp: () => Promise<bigint>,
    label: string,
    onExpired?: () => void,
): void {
    const field = document.createElement("p");

    field.setAttribute("role", "status");

    document.querySelector("#output")!.before(field);

    async function update() {
        try {
            const timestamp = await getTimestamp();

            if (timestamp >= validBefore) {
                field.textContent =
                    label + ": expired on-chain.";

                onExpired?.();
                return;
            }

            const remaining = validBefore - timestamp;

            field.textContent =
                label + ": " +
                remaining.toString() +
                " consensus seconds remaining.";
        } catch {
            field.textContent =
                label + ": blockchain timestamp unavailable.";
        }

        setTimeout(update, 5000);
    }

    void update();
}
