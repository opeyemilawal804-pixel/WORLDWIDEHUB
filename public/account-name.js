"use strict";

(async function loadSignedInAccountName() {
    const personalNamePattern = /Master\s+Ope(?:yemi)?|Lawal\s+Opeyemi/gi;

    function findAccountName(data) {
        const user = data?.user ??
                     data?.data?.user ??
                     data?.data ??
                     data;

        if (!user || typeof user !== "object") return "";

        const candidates = [
            user.fullName,
            user.full_name,
            user.name,
            user.displayName,
            user.display_name
        ];

        for (const candidate of candidates) {
            if (typeof candidate === "string" && candidate.trim()) {
                return candidate.trim();
            }
        }

        return "";
    }

    function replacePersonalName(name) {
        if (!name) return;

        const walker = document.createTreeWalker(
            document.body,
            NodeFilter.SHOW_TEXT
        );

        const textNodes = [];

        while (walker.nextNode()) {
            const node = walker.currentNode;
            const parent = node.parentElement;

            if (!parent || /^(SCRIPT|STYLE|NOSCRIPT)$/i.test(parent.tagName)) {
                continue;
            }

            if (personalNamePattern.test(node.nodeValue)) {
                textNodes.push(node);
            }

            personalNamePattern.lastIndex = 0;
        }

        for (const node of textNodes) {
            node.nodeValue = node.nodeValue.replace(personalNamePattern, name);
        }

        for (const element of document.body.querySelectorAll(
            "[title], [aria-label]"
        )) {
            for (const attribute of ["title", "aria-label"]) {
                const value = element.getAttribute(attribute);

                if (value && personalNamePattern.test(value)) {
                    element.setAttribute(
                        attribute,
                        value.replace(personalNamePattern, name)
                    );
                }

                personalNamePattern.lastIndex = 0;
            }
        }

        if (personalNamePattern.test(document.title)) {
            document.title = document.title.replace(personalNamePattern, name);
        }

        personalNamePattern.lastIndex = 0;
    }

    try {
        const response = await fetch("/api/auth/me", {
            method: "GET",
            credentials: "same-origin",
            cache: "no-store",
            headers: { "Accept": "application/json" }
        });

        if (!response.ok) {
            console.warn("WORLDWIDEHUB: No authenticated user was returned.");
            return;
        }

        const data = await response.json();
        const accountName = findAccountName(data);

        if (!accountName) {
            console.warn(
                "WORLDWIDEHUB: The account response did not contain a recognised name field.",
                data
            );
            return;
        }

        replacePersonalName(accountName);

        // Also update names rendered later by dashboard scripts.
        const observer = new MutationObserver(() => {
            replacePersonalName(accountName);
        });

        observer.observe(document.body, {
            subtree: true,
            childList: true,
            characterData: true
        });

        console.info("WORLDWIDEHUB: Signed-in account name loaded.");
    } catch (error) {
        console.error("WORLDWIDEHUB: Could not load account name.", error);
    }
})();