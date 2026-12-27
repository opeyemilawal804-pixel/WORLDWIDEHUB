// Reset a password with a secret recovery code. No email needed.
const crypto = require("node:crypto");

module.exports = function addRecovery(app, db, auth) {
    db.exec("CREATE TABLE IF NOT EXISTS recovery_codes (user_id INTEGER PRIMARY KEY, code_hash TEXT NOT NULL)");
    const clean = code => String(code || "").toUpperCase().replace(/[^A-F0-9]/g, "");

    function newCode(userId) {
        const code = crypto.randomBytes(6).toString("hex").toUpperCase();
        db.prepare("INSERT OR REPLACE INTO recovery_codes (user_id, code_hash) VALUES (?, ?)")
            .run(userId, auth.hashToken(code));
        return code.match(/.{4}/g).join("-");
    }

    app.post("/api/recovery/code", auth.checkOrigin, auth.requireAuth, (req, res) => {
        res.set("Cache-Control", "no-store").json({ code: newCode(req.user.id) });
    });

    app.post("/api/recovery/reset", auth.checkOrigin, async (req, res) => {
        try {
            const email = String(req.body.email || "").trim().toLowerCase();
            const password = String(req.body.password || "");
            if (auth.isRateLimited("recovery:" + email, 5000)) {
                return res.status(429).json({ error: "Please wait a few seconds and try again." });
            }
            if (!auth.validPassword(password)) {
                return res.status(400).json({ error: "Use at least 12 characters with uppercase, lowercase, a number and a symbol." });
            }
            const user = db.prepare(`SELECT users.id FROM users JOIN recovery_codes ON recovery_codes.user_id = users.id
                WHERE users.email = ? AND recovery_codes.code_hash = ?`).get(email, auth.hashToken(clean(req.body.code)));
            if (!user) {
                return res.status(400).json({ error: "Wrong email or recovery code." });
            }
            const hash = await auth.createPasswordHash(password);
            db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hash, user.id);
            db.prepare("DELETE FROM user_sessions WHERE user_id = ?").run(user.id);
            res.set("Cache-Control", "no-store").json({ code: newCode(user.id) });
        } catch (error) {
            console.error("Recovery failed:", error.message);
            res.status(500).json({ error: "Could not reset your password." });
        }
    });
};