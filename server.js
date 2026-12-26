const express = require("express");
const path = require("path");
const fs = require("fs");

// Load environment variables privately from .env
const envFile = path.join(__dirname, ".env");
if (fs.existsSync(envFile)) {
    for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
        const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
        if (match && !process.env[match[1]]) {
            process.env[match[1]] = match[2].trim().replace(/^["']|["']$/g, "");
        }
    }
}
const { DatabaseSync } = require("node:sqlite");
const createAuth = require("./auth");

const app = express();
app.set("trust proxy", 1);
const PORT = process.env.PORT || 3000;
fs.mkdirSync(path.join(__dirname, "data"), { recursive: true });

require("./database");
const db = new DatabaseSync(
    path.join(__dirname, "data", "worldwidehub.db")
);

app.use(express.json({ limit: "1mb" }));

const { requireAuth } = createAuth(app, db);

app.use(express.static(path.join(__dirname, "public")));

function ensureColumn(table, column, definition) {
    const columns = db.prepare(`PRAGMA table_info(${table})`).all();

    if (!columns.some(item => item.name === column)) {
        db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
}

// Safely update existing databases without deleting records.
for (const table of ["businesses", "products", "orders", "customers", "suppliers"]) ensureColumn(table, "user_id", "INTEGER");
ensureColumn("products", "category", "TEXT");
ensureColumn("products", "business", "TEXT");
ensureColumn("customers", "location", "TEXT");
ensureColumn("suppliers", "category", "TEXT");
ensureColumn("suppliers", "location", "TEXT");
ensureColumn("suppliers", "contact", "TEXT");

const resources = {
    businesses: {
        table: "businesses",
        fields: ["name", "category", "email", "phone", "location", "status"],
        required: "name"
    },
    products: {
        table: "products",
        fields: ["name", "category", "price", "business", "sku", "stock", "status"],
        required: "name"
    },
    orders: {
        table: "orders",
        fields: ["order_number", "customer_name", "total", "status"],
        required: "customer_name"
    },
    customers: {
        table: "customers",
        fields: ["name", "email", "location", "phone"],
        required: "name"
    },
    suppliers: {
        table: "suppliers",
        fields: ["name", "category", "location", "contact"],
        required: "name"
    },
    notifications: {
        table: "notifications",
        fields: ["title", "message", "type", "is_read"],
        required: "title"
    }
};

function getResource(name) {
    return resources[name] || null;
}

function cleanData(config, body) {
    const data = {};

    for (const field of config.fields) {
        if (body[field] !== undefined) {
            data[field] = body[field];
        }
    }

    for (const field of ["price", "total"]) {
        if (data[field] !== undefined) {
            data[field] = Number(data[field]);

            if (!Number.isFinite(data[field]) || data[field] < 0) {
                throw new Error(`${field} must be a valid non-negative number.`);
            }
        }
    }

    if (data.stock !== undefined) {
        data.stock = Number(data.stock);

        if (!Number.isInteger(data.stock) || data.stock < 0) {
            throw new Error("Stock must be a valid non-negative whole number.");
        }
    }

    if (data.is_read !== undefined) {
        data.is_read = data.is_read ? 1 : 0;
    }

    return data;
}

app.get("/api/status", (req, res) => {
    res.json({
        name: "WORLDWIDEHUB",
        status: "online",
        database: "connected",
        message: "Global Command Centre is running."
    });
});



// WORLDWIDEHUB OWNER SECURITY REPAIR
app.use("/api", (req, res, next) => {
    if (req.path === "/status") {
        return next();
    }

    return requireAuth(req, res, next);
});

// WORLDWIDEHUB LIVE ANALYTICS API
app.get("/api/analytics", (req, res) => {
    try {
        const ownerId = req.user.id;

        const businesses = db.prepare(
            "SELECT COUNT(*) AS total FROM businesses WHERE user_id = ?"
        ).get(ownerId).total;

        const products = db.prepare(
            "SELECT COUNT(*) AS total FROM products WHERE user_id = ?"
        ).get(ownerId).total;

        const orders = db.prepare(
            "SELECT COUNT(*) AS total FROM orders WHERE user_id = ?"
        ).get(ownerId).total;

        const customers = db.prepare(
            "SELECT COUNT(*) AS total FROM customers WHERE user_id = ?"
        ).get(ownerId).total;

        const suppliers = db.prepare(
            "SELECT COUNT(*) AS total FROM suppliers WHERE user_id = ?"
        ).get(ownerId).total;

        const revenue = db.prepare(
            "SELECT COALESCE(SUM(total), 0) AS total FROM orders WHERE user_id = ?"
        ).get(ownerId).total;

        const ordersByStatus = db.prepare(`
            SELECT status, COUNT(*) AS total
            FROM orders
            WHERE user_id = ?
            GROUP BY status
            ORDER BY total DESC
        `).all(ownerId);

        const businessesByCategory = db.prepare(`
            SELECT
                COALESCE(NULLIF(category, ''), 'Uncategorized') AS category,
                COUNT(*) AS total
            FROM businesses
            WHERE user_id = ?
            GROUP BY category
            ORDER BY total DESC
        `).all(ownerId);

        const monthlyRevenue = db.prepare(`
            SELECT
                strftime('%Y-%m', created_at) AS month,
                SUM(total) AS revenue
            FROM orders
            WHERE user_id = ?
            AND created_at >= date('now', '-5 months', 'start of month')
            GROUP BY strftime('%Y-%m', created_at)
            ORDER BY month ASC
        `).all(ownerId);

        res.json({
            success: true,
            summary: {
                businesses,
                products,
                orders,
                customers,
                suppliers,
                revenue
            },
            ordersByStatus,
            businessesByCategory,
            monthlyRevenue
        });
    } catch (error) {
        console.error("Analytics error:", error);
        res.status(500).json({
            success: false,
            error: "Could not load platform analytics."
        });
    }
});

// GET ALL RECORDS
app.get("/api/:resource", (req, res) => {
    const config = getResource(req.params.resource);

    if (!config) {
        return res.status(404).json({ error: "Resource not found." });
    }

    try {
        const records = db.prepare(
            `SELECT * FROM ${config.table}
             WHERE user_id = ?
             ORDER BY id DESC`
        ).all(req.user.id);

        res.json({ success: true, records });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Could not retrieve records." });
    }
});

// GET ONE RECORD
app.get("/api/:resource/:id", (req, res) => {
    const config = getResource(req.params.resource);
    const id = Number(req.params.id);

    if (!config) {
        return res.status(404).json({ error: "Resource not found." });
    }

    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ error: "Invalid record ID." });
    }

    try {
        const record = db.prepare(
            `SELECT * FROM ${config.table}
             WHERE id = ? AND user_id = ?`
        ).get(id, req.user.id);

        if (!record) {
            return res.status(404).json({ error: "Record not found." });
        }

        res.json({ success: true, record });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Could not retrieve record." });
    }
});

// CREATE RECORD
app.post("/api/:resource", (req, res) => {
    const config = getResource(req.params.resource);

    if (!config) {
        return res.status(404).json({ error: "Resource not found." });
    }

    try {
        const data = cleanData(config, req.body);

        if (
            !data[config.required] ||
            String(data[config.required]).trim() === ""
        ) {
            return res.status(400).json({
                error: `${config.required} is required.`
            });
        }

        const fields = Object.keys(data);

        if (fields.length === 0) {
            return res.status(400).json({ error: "No valid fields supplied." });
        }

        const columns = [...fields, "user_id"];
        const placeholders = columns.map(() => "?").join(", ");
        const values = [...fields.map(field => data[field]), req.user.id];

        const result = db.prepare(
            `INSERT INTO ${config.table}
             (${columns.join(", ")})
             VALUES (${placeholders})`
        ).run(...values);

        const record = db.prepare(
            `SELECT * FROM ${config.table}
             WHERE id = ? AND user_id = ?`
        ).get(Number(result.lastInsertRowid), req.user.id);

        res.status(201).json({ success: true, record });
    } catch (error) {
        console.error(error);
        res.status(400).json({
            error: error.message || "Could not create record."
        });
    }
});

// UPDATE RECORD
app.put("/api/:resource/:id", (req, res) => {
    const config = getResource(req.params.resource);
    const id = Number(req.params.id);

    if (!config) {
        return res.status(404).json({ error: "Resource not found." });
    }

    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ error: "Invalid record ID." });
    }

    try {
        const existing = db.prepare(
            `SELECT * FROM ${config.table}
             WHERE id = ? AND user_id = ?`
        ).get(id, req.user.id);

        if (!existing) {
            return res.status(404).json({ error: "Record not found." });
        }

        const data = cleanData(config, req.body);
        const fields = Object.keys(data);

        if (fields.length === 0) {
            return res.status(400).json({ error: "No valid fields supplied." });
        }

        const updatedRequired =
            data[config.required] ?? existing[config.required];

        if (
            !updatedRequired ||
            String(updatedRequired).trim() === ""
        ) {
            return res.status(400).json({
                error: `${config.required} cannot be empty.`
            });
        }

        const assignments = fields.map(field => `${field} = ?`).join(", ");

        db.prepare(
            `UPDATE ${config.table}
             SET ${assignments}
             WHERE id = ? AND user_id = ?`
        ).run(
            ...fields.map(field => data[field]),
            id,
            req.user.id
        );

        const record = db.prepare(
            `SELECT * FROM ${config.table}
             WHERE id = ? AND user_id = ?`
        ).get(id, req.user.id);

        res.json({ success: true, record });
    } catch (error) {
        console.error(error);
        res.status(400).json({
            error: error.message || "Could not update record."
        });
    }
});

// DELETE RECORD
app.delete("/api/:resource/:id", (req, res) => {
    const config = getResource(req.params.resource);
    const id = Number(req.params.id);

    if (!config) {
        return res.status(404).json({ error: "Resource not found." });
    }

    if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ error: "Invalid record ID." });
    }

    try {
        const result = db.prepare(
            `DELETE FROM ${config.table}
             WHERE id = ? AND user_id = ?`
        ).run(id, req.user.id);

        if (result.changes === 0) {
            return res.status(404).json({ error: "Record not found." });
        }

        res.json({
            success: true,
            message: "Record deleted successfully."
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Could not delete record." });
    }
});

app.listen(PORT, () => {
    console.log("--------------------------------------");
    console.log(" WORLDWIDEHUB GLOBAL COMMAND CENTRE");
    console.log("--------------------------------------");
    console.log("Database: connected");
    console.log(`Server running at http://localhost:${PORT}`);
});





