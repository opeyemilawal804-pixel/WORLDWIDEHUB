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

const app = express();
const PORT = process.env.PORT || 3000;

const db = new DatabaseSync(
    path.join(__dirname, "data", "worldwidehub.db")
);

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

function ensureColumn(table, column, definition) {
    const columns = db.prepare(`PRAGMA table_info(${table})`).all();

    if (!columns.some(item => item.name === column)) {
        db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
}

// Safely update existing databases without deleting records.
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

// WORLDWIDEHUB GEMINI AI ASSISTANT
app.post("/api/assistant/chat", async (req, res) => {
    try {
        const apiKey = process.env.GEMINI_API_KEY;
        const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
        const message = String(req.body?.message || "").trim();

        if (!apiKey) {
            return res.status(503).json({
                error: "Gemini API key is not configured."
            });
        }

        if (!message) {
            return res.status(400).json({
                error: "Please enter a message."
            });
        }

        if (message.length > 2000) {
            return res.status(400).json({
                error: "Please keep your message under 2,000 characters."
            });
        }

        const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "x-goog-api-key": apiKey
                },
                body: JSON.stringify({
                    systemInstruction: {
                        parts: [{
                            text: "You are WORLDWIDEHUB AI, a professional global business assistant. Help business owners with customers, products, orders, marketing and business operations. Give practical, clear advice. Never invent business records, sales figures or claim to have completed actions you did not perform."
                        }]
                    },
                    contents: [{
                        role: "user",
                        parts: [{ text: message }]
                    }],
                    generationConfig: {
                        maxOutputTokens: 800
                    }
                })
            }
        );

        const result = await response.json();

        if (!response.ok) {
            console.error("Gemini API error:", response.status, result.error?.message || "Request failed.");

            return res.status(response.status === 429 ? 429 : 502).json({
                error: response.status === 429
                    ? "Gemini usage limit reached. Check your Google AI Studio account."
                    : "Gemini could not complete the request. Check your API configuration."
            });
        }

        const reply = result.candidates?.[0]?.content?.parts
            ?.map(part => part.text || "")
            .join("")
            .trim();

        if (!reply) {
            return res.status(502).json({
                error: "Gemini returned an empty response."
            });
        }

        res.json({
            success: true,
            assistant: "WORLDWIDEHUB AI",
            reply
        });

    } catch (error) {
        console.error("Gemini connection error:", error.message);

        res.status(500).json({
            error: "Could not connect to Gemini. Please try again."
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
            `SELECT * FROM ${config.table} ORDER BY id DESC`
        ).all();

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
            `SELECT * FROM ${config.table} WHERE id = ?`
        ).get(id);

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

        if (!data[config.required] ||
            String(data[config.required]).trim() === "") {
            return res.status(400).json({
                error: `${config.required} is required.`
            });
        }

        const fields = Object.keys(data);

        if (fields.length === 0) {
            return res.status(400).json({ error: "No valid fields supplied." });
        }

        const columns = fields.join(", ");
        const placeholders = fields.map(() => "?").join(", ");
        const values = fields.map(field => data[field]);

        const result = db.prepare(
            `INSERT INTO ${config.table} (${columns}) VALUES (${placeholders})`
        ).run(...values);

        const record = db.prepare(
            `SELECT * FROM ${config.table} WHERE id = ?`
        ).get(Number(result.lastInsertRowid));

        res.status(201).json({ success: true, record });
    } catch (error) {
        console.error(error);
        res.status(400).json({ error: error.message || "Could not create record." });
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
            `SELECT * FROM ${config.table} WHERE id = ?`
        ).get(id);

        if (!existing) {
            return res.status(404).json({ error: "Record not found." });
        }

        const data = cleanData(config, req.body);
        const fields = Object.keys(data);

        if (fields.length === 0) {
            return res.status(400).json({ error: "No valid fields supplied." });
        }

        const updatedRequired = data[config.required] ?? existing[config.required];

        if (!updatedRequired || String(updatedRequired).trim() === "") {
            return res.status(400).json({
                error: `${config.required} cannot be empty.`
            });
        }

        const assignments = fields.map(field => `${field} = ?`).join(", ");
        const values = fields.map(field => data[field]);

        db.prepare(
            `UPDATE ${config.table} SET ${assignments} WHERE id = ?`
        ).run(...values, id);

        const record = db.prepare(
            `SELECT * FROM ${config.table} WHERE id = ?`
        ).get(id);

        res.json({ success: true, record });
    } catch (error) {
        console.error(error);
        res.status(400).json({ error: error.message || "Could not update record." });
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
            `DELETE FROM ${config.table} WHERE id = ?`
        ).run(id);

        if (result.changes === 0) {
            return res.status(404).json({ error: "Record not found." });
        }

        res.json({ success: true, message: "Record deleted successfully." });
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


