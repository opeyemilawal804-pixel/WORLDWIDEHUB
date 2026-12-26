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
                    <h3>Global Business Intelligence</h3>
                    <p>Explore worldwide business activity, monitor platform performance and discover opportunities across the global network.</p>
                    <button class="primary-button" data-page="analytics">Explore Platform Analytics →</button>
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
            <div class="global-map-heading">
                <div>
                    <h2>Worldwide Business Network</h2>
                    <p>Explore registered businesses across the entire planet.</p>
                </div>
                <div class="global-map-live"><span></span> GLOBAL NETWORK</div>
            </div>

            <div class="global-map-card">
                <div class="global-map-toolbar">
                    <div>
                        <strong>WORLD MAP</strong>
                        <small>Explore countries, cities and business locations</small>
                    </div>
                    <div class="map-stat">
                        <strong id="globalBusinessCount">0</strong>
                        <small>BUSINESSES MAPPED</small>
                    </div>
                </div>
                <form id="mapSearchForm" style="display:flex;gap:8px;padding:12px"><input id="mapSearchInput" type="search" placeholder="Search business or place..." style="flex:1;min-width:0;padding:10px;border-radius:8px"><button type="submit" style="padding:10px 18px;border-radius:8px;cursor:pointer">Search</button></form><div id="worldMap" class="world-map-live"></div>
                <div class="global-map-footer">
                    <span id="globalMapStatus">Loading worldwide business network...</span>
                    <span>Map data © OpenStreetMap contributors</span>
                </div>
            </div>`;

        (async function loadWorldwideMap() {
            const mapElement = document.getElementById("worldMap");
            if (!mapElement) return;

            if (window.worldwideHubMap) {
                window.worldwideHubMap.remove();
                window.worldwideHubMap = null;
            }

            const status = document.getElementById("globalMapStatus");
            const count = document.getElementById("globalBusinessCount");

            if (typeof L === "undefined") {
                status.textContent = "Map library unavailable. Check your internet connection.";
                return;
            }

            const map = L.map("worldMap", {
                minZoom: 2,
                maxZoom: 18,
                worldCopyJump: true
            }).setView([20, 0], 2);

            window.worldwideHubMap = map;

            L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
                attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
                maxZoom: 19
            }).addTo(map);

            setTimeout(() => map.invalidateSize(), 200);

            function escapeMapText(value) {
                return String(value ?? "").replace(/[&<>"']/g, character => ({
                    "&": "&amp;",
                    "<": "&lt;",
                    ">": "&gt;",
                    '"': "&quot;",
                    "'": "&#39;"
                })[character]);
            }

            async function getCoordinates(location) {
                const cacheKey = "worldwidehub_geo_" + location.toLowerCase();

                try {
                    const saved = localStorage.getItem(cacheKey);
                    if (saved) return JSON.parse(saved);
                } catch (error) {}

                const url = "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q="
                    + encodeURIComponent(location);

                const response = await fetch(url);
                if (!response.ok) throw new Error("Location lookup failed");

                const results = await response.json();
                if (!results.length) return null;

                const coordinates = {
                    lat: Number(results[0].lat),
                    lon: Number(results[0].lon)
                };

                if (!Number.isFinite(coordinates.lat) ||
                    !Number.isFinite(coordinates.lon)) return null;

                try {
                    localStorage.setItem(cacheKey, JSON.stringify(coordinates));
                } catch (error) {}

                return coordinates;
            }

            try {
                const response = await fetch("/api/businesses");
                const data = await response.json();

                if (!response.ok || !data.success) {
                    throw new Error("Could not retrieve business records.");
                }

                const businesses = data.records || [];
                let mapped = 0;
                let failed = 0;

                for (let i = 0; i < businesses.length; i++) {
                    if (!document.getElementById("worldMap")) return;

                    const business = businesses[i];
                    const location = String(business.location || "").trim();

                    if (!location) {
                        failed++;
                        continue;
                    }

                    try {
                        if (i > 0) {
                            await new Promise(resolve => setTimeout(resolve, 1100));
                        }

                        const coordinates = await getCoordinates(location);
                        if (!coordinates) {
                            failed++;
                            continue;
                        }

                        const popup =
                            "<div class='business-map-popup'>" +
                            "<strong>" + escapeMapText(business.name) + "</strong>" +
                            "<p>" + escapeMapText(business.category || "Business") + "</p>" +
                            "<span>" + escapeMapText(location) + "</span>" +
                            "</div>";

                        L.marker([coordinates.lat, coordinates.lon])
                            .addTo(map)
                            .bindPopup(popup);

                        mapped++;
                        count.textContent = mapped;

                    } catch (error) {
                        failed++;
                    }
                }

                if (mapped > 0) {
                    status.textContent = mapped + " business location(s) displayed"
                        + (failed ? " • " + failed + " location(s) need attention." : ".");
                } else {
                    status.textContent = businesses.length
                        ? "No business locations could be mapped. Check their location details."
                        : "No businesses registered yet. New businesses will appear here.";
                }

            } catch (error) {
                status.textContent = "Could not load businesses. Check that the server is running.";
                console.error("WORLDWIDEHUB map error:", error);
            }
        })();
    } else if (key === "finance") {
    const orders = getRecords("orders");
    const financeOrders = Array.isArray(orders) ? orders : [];

    const financeMoney = value => new Intl.NumberFormat("en-NG", {
        style: "currency",
        currency: "NGN",
        maximumFractionDigits: 2
    }).format(Number(value) || 0);

    const financeEscape = value => String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);

    const financeTotal = financeOrders.reduce(
        (sum, order) => sum + (Number(order.total) || 0), 0
    );

    const financeAverage = financeOrders.length
        ? financeTotal / financeOrders.length
        : 0;

    const financeSorted = [...financeOrders].sort((a, b) =>
        new Date(b.created_at || 0) - new Date(a.created_at || 0)
    );

    content.innerHTML = `
        <div class="finance-heading">
            <h2>Financial Overview</h2>
            <p>Review the value of orders recorded in your workspace.</p>
        </div>

        <div class="notice">
            These figures represent recorded order values, not confirmed payments
            or money received. No payment gateway or bank account is connected.
        </div>

        <div class="finance-grid">
            <article class="finance-panel">
                <div class="finance-label">Recorded order value</div>
                <strong class="finance-value">${financeMoney(financeTotal)}</strong>
                <div class="finance-note">Combined value of recorded orders</div>
            </article>

            <article class="finance-panel">
                <div class="finance-label">Total orders</div>
                <strong class="finance-value">${financeOrders.length}</strong>
                <div class="finance-note">Orders in your workspace</div>
            </article>

            <article class="finance-panel">
                <div class="finance-label">Average order value</div>
                <strong class="finance-value">${financeMoney(financeAverage)}</strong>
                <div class="finance-note">Average recorded value per order</div>
            </article>
        </div>

        <section class="finance-table-wrap">
            <h3>Recent order history</h3>
            ${financeSorted.length ? `
                <table>
                    <thead>
                        <tr>
                            <th>Order</th>
                            <th>Customer</th>
                            <th>Date</th>
                            <th>Status</th>
                            <th>Order value</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${financeSorted.map(order => {
                            const date = order.created_at
                                ? new Date(order.created_at).toLocaleDateString("en-NG")
                                : "—";

                            return `
                                <tr>
                                    <td>${financeEscape(order.order_number || order.id || "—")}</td>
                                    <td>${financeEscape(order.customer_name || "Customer")}</td>
                                    <td>${financeEscape(date)}</td>
                                    <td><span class="finance-status">${financeEscape(order.status || "Recorded")}</span></td>
                                    <td><strong>${financeMoney(order.total)}</strong></td>
                                </tr>
                            `;
                        }).join("")}
                    </tbody>
                </table>
            ` : `
                <div class="finance-empty">
                    <h3>No orders recorded yet</h3>
                    <p>Your order history and recorded order values will appear here when orders are added.</p>
                </div>
            `}
        </section>
    `;
} else if (key === "analytics") {
        content.innerHTML = `
            <div class="analytics-heading">
                <div>
                    <h2>Platform performance</h2>
                    <p>Live business activity from the WORLDWIDEHUB database.</p>
                </div>
                <button class="analytics-refresh" id="refreshAnalytics">↻ Refresh data</button>
            </div>

            <div id="analyticsStatus" class="analytics-status">Loading live platform data...</div>

            <div class="analytics-kpis" id="analyticsKpis"></div>

            <div class="analytics-grid">
                <section class="analytics-panel">
                    <div class="analytics-panel-heading">
                        <div><h3>Businesses by category</h3><p>Registered business distribution</p></div>
                    </div>
                    <div id="businessCategoryChart" class="analytics-chart"></div>
                </section>

                <section class="analytics-panel">
                    <div class="analytics-panel-heading">
                        <div><h3>Orders by status</h3><p>Current order breakdown</p></div>
                    </div>
                    <div id="orderStatusChart" class="analytics-chart"></div>
                </section>

                <section class="analytics-panel analytics-wide">
                    <div class="analytics-panel-heading">
                        <div><h3>Monthly order value</h3><p>Recorded order totals over the last six months</p></div>
                    </div>
                    <div id="monthlyRevenueChart" class="monthly-chart"></div>
                </section>
            </div>`;

        async function loadPlatformAnalytics() {
            const status = document.getElementById("analyticsStatus");
            const kpis = document.getElementById("analyticsKpis");
            const categoryChart = document.getElementById("businessCategoryChart");
            const orderChart = document.getElementById("orderStatusChart");
            const monthlyChart = document.getElementById("monthlyRevenueChart");

            if (!status || !kpis) return;

            status.textContent = "Loading live platform data...";

            const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, char => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            })[char]);

            const number = value => Number(value || 0).toLocaleString("en-NG");

            const money = value => new Intl.NumberFormat("en-NG", {
                style: "currency",
                currency: "NGN",
                maximumFractionDigits: 0
            }).format(Number(value || 0));

            try {
                const response = await fetch("/api/analytics");
                const data = await response.json();

                if (!response.ok || !data.success) {
                    throw new Error(data.error || "Analytics could not be loaded.");
                }

                if (!document.getElementById("analyticsKpis")) return;

                const summary = data.summary || {};

                const metrics = [
                    ["BUSINESSES", summary.businesses, "Registered businesses", "🏢"],
                    ["PRODUCTS", summary.products, "Marketplace products", "▦"],
                    ["ORDERS", summary.orders, "Recorded orders", "⇄"],
                    ["CUSTOMERS", summary.customers, "Customer records", "♙"],
                    ["SUPPLIERS", summary.suppliers, "Supplier records", "◇"],
                    ["ORDER VALUE", money(summary.revenue), "Recorded order totals", "₦"]
                ];

                kpis.innerHTML = metrics.map(item => `
                    <article class="analytics-kpi">
                        <div class="analytics-kpi-top">
                            <span>${item[0]}</span>
                            <span class="analytics-kpi-icon">${item[3]}</span>
                        </div>
                        <strong>${item[1]}</strong>
                        <small>${item[2]}</small>
                    </article>
                `).join("");

                const categories = data.businessesByCategory || [];
                const maxCategory = Math.max(1, ...categories.map(item => Number(item.total)));

                categoryChart.innerHTML = categories.length
                    ? categories.map(item => `
                        <div class="analytics-bar-item">
                            <div class="analytics-bar-label">
                                <span>${escapeHTML(item.category)}</span>
                                <strong>${number(item.total)}</strong>
                            </div>
                            <div class="analytics-bar-track">
                                <div class="analytics-bar-fill" style="width:${Math.max(3, Number(item.total) / maxCategory * 100)}%"></div>
                            </div>
                        </div>
                    `).join("")
                    : '<p class="analytics-empty">No business categories recorded yet.</p>';

                const orders = data.ordersByStatus || [];
                const maxOrders = Math.max(1, ...orders.map(item => Number(item.total)));

                orderChart.innerHTML = orders.length
                    ? orders.map(item => `
                        <div class="analytics-bar-item">
                            <div class="analytics-bar-label">
                                <span>${escapeHTML(item.status || "Unspecified")}</span>
                                <strong>${number(item.total)}</strong>
                            </div>
                            <div class="analytics-bar-track">
                                <div class="analytics-bar-fill analytics-order-fill" style="width:${Math.max(3, Number(item.total) / maxOrders * 100)}%"></div>
                            </div>
                        </div>
                    `).join("")
                    : '<p class="analytics-empty">No orders have been recorded yet.</p>';

                const months = data.monthlyRevenue || [];
                const maxRevenue = Math.max(1, ...months.map(item => Number(item.revenue)));

                monthlyChart.innerHTML = months.length
                    ? months.map(item => {
                        const date = new Date(item.month + "-01T00:00:00");
                        const label = date.toLocaleDateString("en", { month: "short", year: "2-digit" });
                        const height = Math.max(5, Number(item.revenue) / maxRevenue * 150);

                        return `
                            <div class="monthly-chart-item" title="${escapeHTML(item.month)}: ${money(item.revenue)}">
                                <strong>${money(item.revenue)}</strong>
                                <div class="monthly-chart-column" style="height:${height}px"></div>
                                <small>${label}</small>
                            </div>
                        `;
                    }).join("")
                    : '<p class="analytics-empty">Monthly order-value data will appear when orders are recorded.</p>';

                status.textContent = "Live database data • Last updated " + new Date().toLocaleTimeString();

            } catch (error) {
                status.textContent = "Could not load analytics: " + error.message;
                console.error("WORLDWIDEHUB analytics:", error);
            }
        }

        document.getElementById("refreshAnalytics")?.addEventListener("click", loadPlatformAnalytics);
        loadPlatformAnalytics();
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
                <p id="accountDisplayName">Account: Loading account...</p>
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






// WORLDWIDEHUB ACCOUNT IDENTITY - LOOP FIX
(async function worldwideHubLoadAccountIdentity() {
    async function loadIdentity() {
        try {
            const response = await fetch("/api/auth/me", {
                method: "GET",
                credentials: "same-origin",
                headers: { "Accept": "application/json" }
            });

            if (!response.ok) return;

            const result = await response.json();
            const user = result.user || result.account ||
                (result.data && result.data.user) || result;

            const name = user.fullName || user.full_name ||
                user.name || user.username;

            if (typeof name !== "string" || !name.trim()) return;

            const cleanName = name.trim();

            function updateAccountLabels() {
                document.querySelectorAll("#accountDisplayName").forEach(el => {
                    const desired = "Account: " + cleanName;
                    if (el.textContent !== desired) {
                        el.textContent = desired;
                    }
                });

                document.querySelectorAll("h1, h2, h3, p").forEach(el => {
                    const current = (el.textContent || "").trim();

                    if (/^Welcome back,\s*Master Ope\.?$/i.test(current)) {
                        const desired = "Welcome back, " + cleanName + ".";
                        if (el.textContent !== desired) {
                            el.textContent = desired;
                        }
                    }
                });
            }

            updateAccountLabels();

            if (document.body && !window.worldwideHubIdentityObserver) {
                window.worldwideHubIdentityObserver = new MutationObserver(() => {
                    updateAccountLabels();
                });

                window.worldwideHubIdentityObserver.observe(document.body, {
                    childList: true,
                    subtree: true
                });
            }
        } catch (error) {
            console.warn("Account identity could not be loaded:", error);
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", loadIdentity, { once: true });
    } else {
        loadIdentity();
    }
})();