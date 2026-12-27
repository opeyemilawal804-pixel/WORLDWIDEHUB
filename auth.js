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

        CREATE TABLE IF NOT EXISTS password_reset_tokens (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            token_hash TEXT NOT NULL UNIQUE,
            expires_at INTEGER NOT NULL,
            created_at INTEGER NOT NULL,
            FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_password_reset_token
        ON password_reset_tokens(token_hash);

        CREATE INDEX IF NOT EXISTS idx_password_reset_expiry
        ON password_reset_tokens(expires_at);
    `);

    const cookieName = "wh_session";
    const sessionDuration = 7 * 24 * 60 * 60 * 1000;
    const resetDuration = 15 * 60 * 1000;
    const requestLimits = new Map();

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

    function validPassword(password) {
        return (
            password.length >= 12 &&
            /[a-z]/.test(password) &&
            /[A-Z]/.test(password) &&
            /[0-9]/.test(password) &&
            /[^A-Za-z0-9]/.test(password)
        );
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

            res.status(500).json({
                error: "Authentication failed."
            });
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

    function isRateLimited(key, cooldown) {
        const now = Date.now();
        const previous = requestLimits.get(key) || 0;

        if (now - previous < cooldown) {
            return true;
        }

        requestLimits.set(key, now);

        if (requestLimits.size > 1000) {
            for (const [storedKey, timestamp] of requestLimits) {
                if (now - timestamp > 60 * 60 * 1000) {
                    requestLimits.delete(storedKey);
                }
            }
        }

        return false;
    }

    function escapeHtml(value) {
        return String(value).replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[character]);
    }

    async function sendResetEmail(email, fullName, resetLink) {
        const apiKey = process.env.RESEND_API_KEY;

        if (!apiKey) {
            console.error("Password recovery email unavailable: Resend API key is missing.");
            return false;
        }

        const from = process.env.RESEND_FROM_EMAIL || "onboarding@resend.dev";

        const response = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${apiKey}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                from: `WORLDWIDEHUB <${from}>`,
                to: [email],
                subject: "Reset your WORLDWIDEHUB password",
                html: `
                    <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:30px;color:#172033">
                        <h2>WORLDWIDEHUB</h2>
                        <h3>Password reset requested</h3>
                        <p>Hello ${escapeHtml(fullName)},</p>
                        <p>We received a request to reset your WORLDWIDEHUB password.</p>
                        <p>
                            <a href="${resetLink}"
                               style="display:inline-block;background:#1769ff;color:white;padding:14px 24px;text-decoration:none;border-radius:7px">
                                Reset Password
                            </a>
                        </p>
                        <p>This link expires in 15 minutes and can only be used once.</p>
                        <p>If you did not request this, you can ignore this email.</p>
                        <p>WORLDWIDEHUB Security Team</p>
                    </div>
                `,
                text: `Hello ${fullName}, reset your WORLDWIDEHUB password using this link: ${resetLink}. This link expires in 15 minutes.`
            })
        });

        if (!response.ok) {
            console.error(
                "Password recovery email provider returned HTTP status:",
                response.status
            );

            return false;
        }

        return true;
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

            if (!validPassword(password)) {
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
            `).run(fullName, email, passwordHash, "business");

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

    app.post("/api/auth/forgot-password", checkOrigin, async (req, res) => {
        try {
            const email = String(req.body.email || "").trim().toLowerCase();

            const genericMessage =
                "If an account exists for that email, password reset instructions will be sent.";

            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
                return res.json({
                    success: true,
                    message: genericMessage
                });
            }

            const emailKey = hashToken(email);
            const ipKey = hashToken(String(req.ip || "unknown"));

            if (
                isRateLimited(`email:${emailKey}`, 60 * 1000) ||
                isRateLimited(`ip:${ipKey}`, 15 * 1000)
            ) {
                return res.json({
                    success: true,
                    message: genericMessage
                });
            }

            const user = db.prepare(`
                SELECT id, full_name, email
                FROM users
                WHERE email = ?
            `).get(email);

            if (!user) {
                return res.json({
                    success: true,
                    message: genericMessage
                });
            }

            const rawToken = crypto.randomBytes(32).toString("hex");
            const tokenHash = hashToken(rawToken);
            const now = Date.now();
            const expiry = now + resetDuration;

            db.prepare(`
                DELETE FROM password_reset_tokens
                WHERE user_id = ?
            `).run(user.id);

            db.prepare(`
                DELETE FROM password_reset_tokens
                WHERE expires_at <= ?
            `).run(now);

            db.prepare(`
                INSERT INTO password_reset_tokens
                (user_id, token_hash, expires_at, created_at)
                VALUES (?, ?, ?, ?)
            `).run(user.id, tokenHash, expiry, now);

            const baseUrl = (
                process.env.RESET_BASE_URL || "http://localhost:3000"
            ).replace(/\/+$/, "");

            const resetLink =
                `${baseUrl}/reset-password.html?token=${encodeURIComponent(rawToken)}`;

            const sent = await sendResetEmail(
                user.email,
                user.full_name,
                resetLink
            );

            if (!sent) {
                db.prepare(`
                    DELETE FROM password_reset_tokens
                    WHERE token_hash = ?
                `).run(tokenHash);
            }

            res.json({
                success: true,
                message: genericMessage
            });
        } catch (error) {
            console.error("Password recovery request failed.");

            res.json({
                success: true,
                message: "If an account exists for that email, password reset instructions will be sent."
            });
        }
    });

    app.post("/api/auth/reset-password", checkOrigin, async (req, res) => {
        try {
            const token = String(req.body.token || "");
            const password = String(req.body.password || "");

            if (!/^[a-f0-9]{64}$/i.test(token)) {
                return res.status(400).json({
                    error: "This reset link is invalid or expired."
                });
            }

            if (!validPassword(password)) {
                return res.status(400).json({
                    error: "Use at least 12 characters with uppercase, lowercase, a number and a symbol."
                });
            }

            const tokenHash = hashToken(token);
            const now = Date.now();

            const reset = db.prepare(`
                SELECT id, user_id
                FROM password_reset_tokens
                WHERE token_hash = ?
                AND expires_at > ?
            `).get(tokenHash, now);

            if (!reset) {
                return res.status(400).json({
                    error: "This reset link is invalid or expired."
                });
            }

            const passwordHash = await createPasswordHash(password);

            db.prepare(`
                UPDATE users
                SET password_hash = ?
                WHERE id = ?
            `).run(passwordHash, reset.user_id);

            db.prepare(`
                DELETE FROM user_sessions
                WHERE user_id = ?
            `).run(reset.user_id);

            db.prepare(`
                DELETE FROM password_reset_tokens
                WHERE user_id = ?
            `).run(reset.user_id);

            clearCookie(res);

            res.json({
                success: true,
                message: "Your password has been changed. Please sign in again."
            });
        } catch (error) {
            console.error("Password reset failed.");

            res.status(500).json({
                error: "Could not reset your password. Please request a new link."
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

        res.json({
            success: true,
            message: "Signed out successfully."
        });
    });

    app.get("/api/auth/me", requireAuth, (req, res) => {
        res.json({
            success: true,
            user: req.user
        });
    });

    db.prepare(
        "DELETE FROM user_sessions WHERE expires_at <= ?"
    ).run(Date.now());

    db.prepare(
        "DELETE FROM password_reset_tokens WHERE expires_at <= ?"
    ).run(Date.now());

    require("./recovery")(app, db, { requireAuth, checkOrigin, hashToken, createPasswordHash, validPassword, isRateLimited });
    return { requireAuth };
}

module.exports = createAuth;
