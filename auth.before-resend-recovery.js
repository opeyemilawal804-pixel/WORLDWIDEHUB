const crypto = require("node:crypto");
const { promisify } = require("node:util");

const scrypt = promisify(crypto.scrypt);

function createAuth(app, db) {
    db.exec(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            full_name TEXT NOT NULL,
            email TEXT NOT NULL COLLATE NOCASE UNIQUE,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'business',
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS user_sessions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            token_hash TEXT NOT NULL UNIQUE,
            expires_at INTEGER NOT NULL,
            FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_sessions_token
        ON user_sessions(token_hash);

        CREATE INDEX IF NOT EXISTS idx_sessions_expiry
        ON user_sessions(expires_at);
    `);

    const cookieName = "wh_session";
    const sessionDuration = 7 * 24 * 60 * 60 * 1000;

    function hashToken(token) {
        return crypto.createHash("sha256").update(token).digest("hex");
    }

    function setCookie(res, token) {
        const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
        res.setHeader(
            "Set-Cookie",
            `${cookieName}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${sessionDuration / 1000}${secure}`
        );
    }

    function clearCookie(res) {
        const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
        res.setHeader(
            "Set-Cookie",
            `${cookieName}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`
        );
    }

    function getToken(req) {
        const cookies = (req.headers.cookie || "").split(";");

        for (const item of cookies) {
            const parts = item.trim().split("=");
            if (parts[0] === cookieName) {
                return parts.slice(1).join("=");
            }
        }

        return null;
    }

    async function createPasswordHash(password) {
        const salt = crypto.randomBytes(16).toString("hex");
        const key = await scrypt(password, salt, 64);
        return `${salt}:${key.toString("hex")}`;
    }

    async function verifyPassword(password, stored) {
        const [salt, original] = stored.split(":");
        const key = await scrypt(password, salt, 64);
        const expected = Buffer.from(original, "hex");
        return expected.length === key.length &&
            crypto.timingSafeEqual(expected, key);
    }

    async function createSession(userId, res) {
        const token = crypto.randomBytes(32).toString("hex");
        const expiry = Date.now() + sessionDuration;

        db.prepare(`
            INSERT INTO user_sessions (user_id, token_hash, expires_at)
            VALUES (?, ?, ?)
        `).run(userId, hashToken(token), expiry);

        setCookie(res, token);
    }

    function requireAuth(req, res, next) {
        try {
            const token = getToken(req);

            if (!token) {
                return res.status(401).json({
                    success: false,
                    error: "Please sign in to access your workspace."
                });
            }

            const session = db.prepare(`
                SELECT
                    users.id,
                    users.full_name,
                    users.email,
                    users.role
                FROM user_sessions
                JOIN users ON users.id = user_sessions.user_id
                WHERE user_sessions.token_hash = ?
                AND user_sessions.expires_at > ?
            `).get(hashToken(token), Date.now());

            if (!session) {
                clearCookie(res);
                return res.status(401).json({
                    success: false,
                    error: "Your session has expired. Please sign in again."
                });
            }

            req.user = session;
            next();
        } catch (error) {
            console.error("Authentication error:", error);
            res.status(500).json({ error: "Authentication failed." });
        }
    }

    function checkOrigin(req, res, next) {
        const origin = req.headers.origin;

        if (origin && origin !== `${req.protocol}://${req.get("host")}`) {
            return res.status(403).json({
                error: "Request origin is not allowed."
            });
        }

        next();
    }

    app.post("/api/auth/register", checkOrigin, async (req, res) => {
        try {
            const fullName = String(req.body.fullName || "").trim();
            const email = String(req.body.email || "").trim().toLowerCase();
            const password = String(req.body.password || "");

            if (fullName.length < 2 || fullName.length > 100) {
                return res.status(400).json({
                    error: "Enter your full name."
                });
            }

            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
                return res.status(400).json({
                    error: "Enter a valid email address."
                });
            }

            if (
                password.length < 12 ||
                !/[a-z]/.test(password) ||
                !/[A-Z]/.test(password) ||
                !/[0-9]/.test(password) ||
                !/[^A-Za-z0-9]/.test(password)
            ) {
                return res.status(400).json({
                    error: "Use at least 12 characters with uppercase, lowercase, a number and a symbol."
                });
            }

            const existing = db.prepare(
                "SELECT id FROM users WHERE email = ?"
            ).get(email);

            if (existing) {
                return res.status(409).json({
                    error: "An account with this email already exists."
                });
            }

            const passwordHash = await createPasswordHash(password);

            const result = db.prepare(`
                INSERT INTO users (full_name, email, password_hash, role)
                VALUES (?, ?, ?, ?)
            `).run(
                fullName,
                email,
                passwordHash,
                "business"
            );

            await createSession(Number(result.lastInsertRowid), res);

            res.status(201).json({
                success: true,
                message: "Your WORLDWIDEHUB account has been created.",
                user: {
                    id: Number(result.lastInsertRowid),
                    full_name: fullName,
                    email,
                    role: "business"
                }
            });
        } catch (error) {
            if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
                return res.status(409).json({
                    error: "An account with this email already exists."
                });
            }

            console.error("Registration error:", error);
            res.status(500).json({
                error: "Could not create your account."
            });
        }
    });

    app.post("/api/auth/login", checkOrigin, async (req, res) => {
        try {
            const email = String(req.body.email || "").trim().toLowerCase();
            const password = String(req.body.password || "");

            const user = db.prepare(`
                SELECT id, full_name, email, password_hash, role
                FROM users
                WHERE email = ?
            `).get(email);

            if (!user || !(await verifyPassword(password, user.password_hash))) {
                return res.status(401).json({
                    error: "Incorrect email or password."
                });
            }

            await createSession(user.id, res);

            res.json({
                success: true,
                message: "Welcome to your WORLDWIDEHUB workspace.",
                user: {
                    id: user.id,
                    full_name: user.full_name,
                    email: user.email,
                    role: user.role
                }
            });
        } catch (error) {
            console.error("Login error:", error);
            res.status(500).json({
                error: "Could not sign in."
            });
        }
    });

    app.post("/api/auth/logout", checkOrigin, (req, res) => {
        const token = getToken(req);

        if (token) {
            db.prepare(
                "DELETE FROM user_sessions WHERE token_hash = ?"
            ).run(hashToken(token));
        }

        clearCookie(res);
        res.json({ success: true, message: "Signed out successfully." });
    });

    app.get("/api/auth/me", requireAuth, (req, res) => {
        res.json({ success: true, user: req.user });
    });

    db.prepare(
        "DELETE FROM user_sessions WHERE expires_at <= ?"
    ).run(Date.now());

    return { requireAuth };
}

module.exports = createAuth;
