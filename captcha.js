// Simple robot check for "Forgot password". No keys needed.
const crypto = require("node:crypto");

module.exports = function addCaptcha(app) {
    const questions = new Map();

    app.get("/api/captcha", (req, res) => {
        if (questions.size > 5000) questions.clear();
        const a = crypto.randomInt(1, 10);
        const b = crypto.randomInt(1, 10);
        const id = crypto.randomUUID();
        questions.set(id, { answer: a + b, expires: Date.now() + 5 * 60 * 1000 });
        res.set("Cache-Control", "no-store").json({ id, question: `What is ${a} + ${b}?` });
    });

    app.post("/api/auth/forgot-password", (req, res, next) => {
        const saved = questions.get(req.body?.captchaId);
        questions.delete(req.body?.captchaId);
        if (!saved || saved.expires < Date.now() || Number(req.body.captchaAnswer) !== saved.answer) {
            return res.status(400).json({ error: "Wrong answer to the robot check. Please try the new question." });
        }
        next();
    });
};