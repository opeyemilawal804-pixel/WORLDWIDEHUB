const pages = {
    dashboard: ["Command Centre", "GLOBAL OPERATIONS / OVERVIEW", "Monitor your worldwide business network from one place."],
    map: ["Global Map", "GLOBAL NETWORK / LOCATIONS", "Explore the worldwide business network."],
    businesses: ["Businesses", "BUSINESS NETWORK / DIRECTORY", "Register and manage businesses on WORLDWIDEHUB."],
    marketplace: ["Marketplace", "COMMERCE / PRODUCT MANAGEMENT", "Manage products and services offered on the network."],
    orders: ["Orders", "COMMERCE / ORDER MANAGEMENT", "Monitor and manage marketplace orders."],
    customers: ["Customers", "RELATIONSHIPS / CUSTOMER MANAGEMENT", "Manage customer relationships and records."],
    suppliers: ["Suppliers", "OPERATIONS / SUPPLIER DIRECTORY", "Organise your suppliers and business partners."],
    finance: ["Finance", "FINANCIAL OPERATIONS", "Manage financial records, invoices and subscriptions."],
    analytics: ["Analytics", "INTELLIGENCE / PERFORMANCE", "Understand business activity and platform performance."],
    assistant: ["AI Assistant", "WORLDWIDEHUB INTELLIGENCE", "Your digital business operations workspace."],
    notifications: ["Notifications", "SYSTEM / ACTIVITY", "View important platform updates."],
    settings: ["Settings", "PLATFORM CONFIGURATION", "Manage your platform preferences."]
};

const content = document.getElementById("pageContent");
const nav = document.getElementById("mainNav");
const title = document.getElementById("pageTitle");
const eyebrow = document.getElementById("pageEyebrow");
const description = document.getElementById("pageDescription");
const breadcrumb = document.getElementById("breadcrumb");
const actions = document.getElementById("pageActions");

let currentPage = "dashboard";
let pageRequest = 0;

const apiRoutes = {
    businesses: "businesses",
    marketplace: "products",
    orders: "orders",
    customers: "customers",
    suppliers: "suppliers"
};

const fields = {
    businesses: [
        { name: "name", label: "Business name" },
        { name: "category", label: "Business category" },
        { name: "location", label: "Business location" },
        { name: "email", label: "Contact email", type: "email" }
    ],
    marketplace: [
        { name: "product", label: "Product or service" },
        { name: "category", label: "Category" },
        { name: "price", label: "Price", type: "number" },
        { name: "business", label: "Business name" }
    ],
    orders: [
        { name: "order", label: "Order reference" },
        { name: "customer", label: "Customer" },
        { name: "amount", label: "Order amount", type: "number" },
        { name: "status", label: "Order status" }
    ],
    customers: [
        { name: "name", label: "Customer name" },
        { name: "email", label: "Email", type: "email" },
        { name: "location", label: "Location" },
        { name: "phone", label: "Phone" }
    ],
    suppliers: [
        { name: "name", label: "Supplier name" },
        { name: "category", label: "Supply category" },
        { name: "location", label: "Location" },
        { name: "contact", label: "Contact details" }
    ]
};

const tableConfig = {
    businesses: ["BUSINESS", "CATEGORY", "LOCATION", "EMAIL", "ACTION"],
    marketplace: ["PRODUCT", "CATEGORY", "PRICE", "BUSINESS", "ACTION"],
    orders: ["REFERENCE", "CUSTOMER", "AMOUNT", "STATUS", "ACTION"],
    customers: ["CUSTOMER", "EMAIL", "LOCATION", "PHONE", "ACTION"],
    suppliers: ["SUPPLIER", "CATEGORY", "LOCATION", "CONTACT", "ACTION"]
};

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

function displayRecord(key, record) {
    if (key === "marketplace") {
        return {
            id: record.id,
            product: record.name,
            category: record.category,
            price: record.price,
            business: record.business
        };
    }

    if (key === "orders") {
        return {
            id: record.id,
            order: record.order_number,
            customer: record.customer_name,
            amount: record.total,
            status: record.status
        };
    }

    return record;
}

function apiRecord(key, record) {
    if (key === "marketplace") {
        return {
            name: record.product,
            category: record.category,
            price: record.price,
            business: record.business
        };
    }

    if (key === "orders") {
        return {
            order_number: record.order,
            customer_name: record.customer,
            total: record.amount,
            status: record.status
        };
    }

    return record;
}

async function apiRequest(url, options = {}) {
    const response = await fetch(url, {
        cache: "no-store",
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        }
    });

    let result;

    try {
        result = await response.json();
    } catch {
        throw new Error("The server returned an invalid response.");
    }

    if (!response.ok) {
        throw new Error(result.error || "The request could not be completed.");
    }

    return result;
}

async function getRecords(key) {
    const result = await apiRequest(`/api/${apiRoutes[key]}`);
    return (result.records || []).map(record => displayRecord(key, record));
}

function tableHTML(key, records) {
    const formFields = fields[key];
    const columns = tableConfig[key];

    return `
    <div class="workspace-card">
        <div class="workspace-toolbar">
            <input class="search-input" id="recordSearch" placeholder="Search records...">
            <button class="action-button" id="addRecord">
                + Add ${key === "marketplace" ? "Product" : key === "businesses" ? "Business" : key.slice(0, -1)}
            </button>
        </div>
        <div id="recordFormArea"></div>
        <div id="tableMessage"></div>
        <div class="table-wrap">
            <table class="data-table">
                <thead>
                    <tr>${columns.map(column => `<th>${column}</th>`).join("")}</tr>
                </thead>
                <tbody id="recordRows">
                    ${records.length ? records.map(record => `
                        <tr>
                            ${formFields.map(field => `
                                <td>${escapeHTML(record[field.name])}</td>
                            `).join("")}
                            <td>
                                <button class="action-button delete-record" data-id="${escapeHTML(record.id)}">Delete</button>
                            </td>
                        </tr>
                    `).join("") : `
                        <tr>
                            <td class="empty-table" colspan="${columns.length}">No records yet. Add your first record.</td>
                        </tr>
                    `}
                </tbody>
            </table>
        </div>
    </div>`;
}

function showTableMessage(message, isError = false) {
    const area = document.getElementById("tableMessage");
    if (!area) return;

    area.innerHTML = `<div class="notice">${escapeHTML(message)}</div>`;

    if (isError) {
        area.style.color = "#ff8b8b";
    }
}

function applySearch() {
    const search = document.getElementById("recordSearch");
    if (!search) return;

    const query = search.value.toLowerCase();

    document.querySelectorAll("#recordRows tr").forEach(row => {
        row.hidden = !row.textContent.toLowerCase().includes(query);
    });
}

function renderTableEvents(key) {
    const addButton = document.getElementById("addRecord");
    const formArea = document.getElementById("recordFormArea");

    addButton?.addEventListener("click", () => {
        formArea.innerHTML = `
            <form id="newRecordForm" class="notice">
                <div class="form-grid">
                    ${fields[key].map(field => `
                        <label class="form-field">
                            ${escapeHTML(field.label)}
                            <input
                                class="form-input"
                                name="${escapeHTML(field.name)}"
                                type="${field.type || "text"}"
                                ${field.type === "number" ? 'min="0" step="any"' : ""}
                                required
                                placeholder="${escapeHTML(field.label)}"
                            >
                        </label>
                    `).join("")}
                    <div class="form-field full">
                        <button class="action-button" type="submit">Save record</button>
                        <button class="action-button" type="button" id="cancelRecord">Cancel</button>
                    </div>
                </div>
            </form>
        `;

        document.getElementById("cancelRecord")?.addEventListener("click", () => {
            formArea.innerHTML = "";
        });

        document.getElementById("newRecordForm")?.addEventListener("submit", async event => {
            event.preventDefault();

            const submitButton = event.target.querySelector('[type="submit"]');
            submitButton.disabled = true;
            submitButton.textContent = "Saving...";

            try {
                const formData = Object.fromEntries(new FormData(event.target).entries());
                const payload = apiRecord(key, formData);

                if (key === "marketplace") {
                    payload.price = Number(payload.price);
                }

                if (key === "orders") {
                    payload.total = Number(payload.total);
                }

                await apiRequest(`/api/${apiRoutes[key]}`, {
                    method: "POST",
                    body: JSON.stringify(payload)
                });

                await renderPage(key);
            } catch (error) {
                showTableMessage(error.message, true);
                submitButton.disabled = false;
                submitButton.textContent = "Save record";
            }
        });
    });

    document.querySelectorAll(".delete-record").forEach(button => {
        button.addEventListener("click", async () => {
            if (!confirm("Are you sure you want to delete this record?")) return;

            button.disabled = true;
            button.textContent = "Deleting...";

            try {
                await apiRequest(`/api/${apiRoutes[key]}/${button.dataset.id}`, {
                    method: "DELETE"
                });

                await renderPage(key);
            } catch (error) {
                showTableMessage(error.message, true);
                button.disabled = false;
                button.textContent = "Delete";
            }
        });
    });

    document.getElementById("recordSearch")?.addEventListener("input", applySearch);
}

async function renderDashboard(requestId) {
    content.innerHTML = `<div class="workspace-card">Loading your business data...</div>`;

    try {
        const [businesses, products, orders] = await Promise.all([
            getRecords("businesses"),
            getRecords("marketplace"),
            getRecords("orders")
        ]);

        if (requestId !== pageRequest || currentPage !== "dashboard") return;

        content.innerHTML = `
        <section class="welcome">
            <div>
                <span class="eyebrow">YOUR GLOBAL BUSINESS NETWORK</span>
                <h2>Welcome back, Master Ope.</h2>
                <p>One platform. Every business opportunity.</p>
            </div>
            <div class="welcome-mark">WORLDWIDE<span>HUB</span></div>
        </section>

        <section class="stats">
            ${[
                ["Businesses", businesses.length],
                ["Marketplace products", products.length],
                ["Orders", orders.length],
                ["Platform revenue", "—"]
            ].map(([label, value], index) => `
                <article class="stat-card">
                    <div class="stat-top"><span>${label.toUpperCase()}</span><b>◈</b></div>
                    <strong>${escapeHTML(value)}</strong>
                    <small>${index === 3 ? "Awaiting payment integration" : "Saved database records"}</small>
                </article>
            `).join("")}
        </section>

        <section class="dashboard-grid">
            <article class="panel map-panel">
                <div class="panel-heading">
                    <div><span class="eyebrow">GLOBAL NETWORK</span><h3>Worldwide Overview</h3></div>
                </div>
                <div class="world-map">
                    <div class="map-placeholder">
                        <span>◎</span>
                        <h3>Global business map</h3>
                        <p>Location data will appear here after connection.</p>
                    </div>
                </div>
            </article>

            <article class="panel activity-panel">
                <div class="panel-heading">
                    <div><span class="eyebrow">NETWORK FEED</span><h3>Quick access</h3></div>
                </div>
                ${Object.entries(pages).slice(2, 6).map(([id, page]) => `
                    <p><button class="action-button quick-link" data-page="${id}">${page[0]} →</button></p>
                `).join("")}
            </article>

            <article class="panel assistant-panel">
                <div class="assistant-orb">✧</div>
                <div>
                    <span class="eyebrow">WORLDWIDEHUB INTELLIGENCE</span>
                    <h3>AI Business Assistant</h3>
                    <p>AI connection will be added in a later stage.</p>
                    <button class="primary-button" data-page="assistant">Open AI Assistant →</button>
                </div>
            </article>
        </section>`;
    } catch (error) {
        if (requestId !== pageRequest) return;
        content.innerHTML = `
            <div class="workspace-card">
                <h3>Could not load dashboard data</h3>
                <p>${escapeHTML(error.message)}</p>
                <button class="action-button" id="retryDashboard">Try again</button>
            </div>
        `;

        document.getElementById("retryDashboard")?.addEventListener("click", () => {
            renderPage("dashboard");
        });
    }
}

async function renderPage(key) {
    if (!pages[key]) key = "dashboard";

    currentPage = key;
    const requestId = ++pageRequest;

    const [heading, section, subtitle] = pages[key];

    title.textContent = heading;
    eyebrow.textContent = section;
    description.textContent = subtitle;
    breadcrumb.textContent = heading.toUpperCase();

    document.querySelectorAll("#mainNav a").forEach(link => {
        link.classList.toggle("active", link.dataset.page === key);
    });

    actions.innerHTML = "";

    if (key === "dashboard") {
        await renderDashboard(requestId);
    } else if (fields[key]) {
        content.innerHTML = `<div class="workspace-card">Loading ${escapeHTML(key)} records...</div>`;

        try {
            const records = await getRecords(key);

            if (requestId !== pageRequest || currentPage !== key) return;

            content.innerHTML = tableHTML(key, records);
            renderTableEvents(key);
        } catch (error) {
            if (requestId !== pageRequest) return;

            content.innerHTML = `
                <div class="workspace-card">
                    <h3>Could not load ${escapeHTML(key)}</h3>
                    <p>${escapeHTML(error.message)}</p>
                    <button class="action-button" id="retryPage">Try again</button>
                </div>
            `;

            document.getElementById("retryPage")?.addEventListener("click", () => {
                renderPage(key);
            });
        }
    } else if (key === "map") {
        content.innerHTML = `
            <div class="workspace-card">
                <div class="world-map">
                    <div class="map-placeholder">
                        <span>◎</span>
                        <h3>Global Network Map</h3>
                        <p>Live geographical business data will be connected later.</p>
                    </div>
                </div>
            </div>`;
    } else if (key === "finance") {
        content.innerHTML = `
            <div class="notice">Finance workspace preview. No real payments or bank information are connected.</div>
            <div class="stats">
                <article class="stat-card"><div class="stat-top">REVENUE</div><strong>—</strong><small>Awaiting transactions</small></article>
                <article class="stat-card"><div class="stat-top">INVOICES</div><strong>0</strong><small>No invoices recorded</small></article>
                <article class="stat-card"><div class="stat-top">SUBSCRIPTIONS</div><strong>0</strong><small>No active subscriptions</small></article>
            </div>
            <div class="workspace-card">
                <h3>Subscription plans</h3>
                <p>Starter — Free</p>
                <p>Growth — ₦10,000 / month (proposed)</p>
                <p>Professional — ₦25,000 / month (proposed)</p>
                <small>Illustrative prices only. Billing is not connected.</small>
            </div>`;
    } else if (key === "analytics") {
        content.innerHTML = `
            <div class="workspace-card">
                <h3>Platform analytics</h3>
                <p class="empty-table">Analytics will become available when real business activity is connected.</p>
            </div>`;
    } else if (key === "assistant") {
        content.innerHTML = `
            <div class="workspace-card">
                <div class="assistant-orb">✧</div>
                <h2>WORLDWIDEHUB AI</h2>
                <p>Your business assistant interface is ready for its AI service connection.</p>
                <div class="notice">AI responses are not connected yet.</div>
            </div>`;
    } else if (key === "notifications") {
        content.innerHTML = `
            <div class="workspace-card">
                <h3>Notifications</h3>
                <p class="empty-table">You're all caught up. New notifications will appear here.</p>
            </div>`;
    } else if (key === "settings") {
        content.innerHTML = `
            <div class="workspace-card">
                <h3>Platform settings</h3>
                <p>Account: Master Ope</p>
                <p>Platform: WORLDWIDEHUB</p>
                <p>Application version: Development preview</p>
                <div class="notice">Security, account management and integrations will be configured in later stages.</div>
            </div>`;
    }
}

function navigate(key) {
    renderPage(key);
    document.getElementById("sidebar")?.classList.remove("open");
    window.scrollTo({ top: 0, behavior: "smooth" });
}

nav?.addEventListener("click", event => {
    const link = event.target.closest("[data-page]");
    if (!link) return;

    event.preventDefault();
    navigate(link.dataset.page);
});

document.addEventListener("click", event => {
    const link = event.target.closest("[data-page]");
    if (!link || link.closest("#mainNav")) return;

    event.preventDefault();
    navigate(link.dataset.page);
});

document.getElementById("menuToggle")?.addEventListener("click", () => {
    document.getElementById("sidebar")?.classList.toggle("open");
});

function updateClock() {
    const clock = document.getElementById("clock");

    if (clock) {
        clock.textContent = new Intl.DateTimeFormat("en-NG", {
            timeZone: "Africa/Lagos",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: true
        }).format(new Date());
    }
}

updateClock();
setInterval(updateClock, 1000);
renderPage("dashboard");

console.log("WORLDWIDEHUB database-connected dashboard loaded.");
