const express = require("express");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");

const app = express();
const PORT = process.env.PORT || 3000;

const db = new DatabaseSync(
    path.join(__dirname, "data", "worldwidehub.db")
);

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

const resources = {
    businesses: {
        table: "businesses",
        fields: ["name", "category", "email", "phone", "location", "status"],
        required: "name"
    },
    products: {
        table: "products",
        fields: ["name", "sku", "price", "stock", "status"],
        required: "name"
    },
    orders: {
        table: "orders",
        fields: ["order_number", "customer_name", "total", "status"],
        required: "customer_name"
    },
    customers: {
        table: "customers",
        fields: ["name", "email", "phone"],
        required: "name"
    },
    suppliers: {
        table: "suppliers",
        fields: ["name", "company", "email", "phone"],
        required: "name"
    },
    notifications: {
        table: "notifications",
        fields: ["title", "message", "type", "is_read"],
        required: "title"
    }
};

app.get("/api/status", (req, res) => {
    res.json({
        name: "WORLDWIDEHUB",
        status: "online",
        database: "connected",
        message: "Global Command Centre is running."
    });
});

// Read all records
app.get("/api/:resource", (req, res) => {
    const config = resources[req.params.resource];

    if (!config) {
        return res.status(404).json({ error: "Resource not found." });
    }

    try {
        const records = db.prepare(
            `SELECT * FROM ${config.table} ORDER BY id DESC`
        ).all();

        res.json({ success: true, records });
    } catch (error) {
        res.status(500).json({ error: "Could not retrieve records." });
    }
});

// Read one record
app.get("/api/:resource/:id", (req, res) => {
    const config = resources[req.params.resource];
    const id = Number(req.params.id);

    if (!config || !Number.isInteger(id) || id < 1) {
        return res.status(400).json({ error: "Invalid resource or ID." });
    }

    try {
        const record = db.prepare(
            `SELECT * FROM ${config.table} WHERE id = ?`
        ).get(id);

        if (!record) {
            return res.status(404).json({ error: "Record not found." });
        }

        res.json({ success: true, record });
    } catch (error) {
        res.status(500).json({ error: "Could not retrieve record." });
    }
});

// Create a record
app.post("/api/:resource", (req, res) => {
    const config = resources[req.params.resource];

    if (!config) {
        return res.status(404).json({ error: "Resource not found." });
    }

    const body = req.body || {};

    if (
        typeof body[config.required] !== "string" ||
        !body[config.required].trim()
    ) {
        return res.status(400).json({
            error: `${config.required} is required.`
        });
    }

    const fields = config.fields.filter(field =>
        Object.prototype.hasOwnProperty.call(body, field)
    );

    const values = fields.map(field => body[field]);

    if (fields.length === 0) {
        return res.status(400).json({ error: "No valid fields provided." });
    }

    try {
        const placeholders = fields.map(() => "?").join(", ");
        const columns = fields.join(", ");

        const result = db.prepare(
            `INSERT INTO ${config.table} (${columns}) VALUES (${placeholders})`
        ).run(...values);

        const record = db.prepare(
            `SELECT * FROM ${config.table} WHERE id = ?`
        ).get(Number(result.lastInsertRowid));

        res.status(201).json({ success: true, record });
    } catch (error) {
        res.status(500).json({ error: "Could not save record." });
    }
});

// Update a record
app.put("/api/:resource/:id", (req, res) => {
    const config = resources[req.params.resource];
    const id = Number(req.params.id);

    if (!config || !Number.isInteger(id) || id < 1) {
        return res.status(400).json({ error: "Invalid resource or ID." });
    }

    const fields = config.fields.filter(field =>
        Object.prototype.hasOwnProperty.call(req.body || {}, field)
    );

    if (fields.length === 0) {
        return res.status(400).json({ error: "No valid fields to update." });
    }

    try {
        const assignments = fields.map(field => `${field} = ?`).join(", ");
        const values = fields.map(field => req.body[field]);

        const result = db.prepare(
            `UPDATE ${config.table} SET ${assignments} WHERE id = ?`
        ).run(...values, id);

        if (Number(result.changes) === 0) {
            return res.status(404).json({ error: "Record not found." });
        }

        const record = db.prepare(
            `SELECT * FROM ${config.table} WHERE id = ?`
        ).get(id);

        res.json({ success: true, record });
    } catch (error) {
        res.status(500).json({ error: "Could not update record." });
    }
});

// Delete a record
app.delete("/api/:resource/:id", (req, res) => {
    const config = resources[req.params.resource];
    const id = Number(req.params.id);

    if (!config || !Number.isInteger(id) || id < 1) {
        return res.status(400).json({ error: "Invalid resource or ID." });
    }

    try {
        const result = db.prepare(
            `DELETE FROM ${config.table} WHERE id = ?`
        ).run(id);

        if (Number(result.changes) === 0) {
            return res.status(404).json({ error: "Record not found." });
        }

        res.json({ success: true, message: "Record deleted." });
    } catch (error) {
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
