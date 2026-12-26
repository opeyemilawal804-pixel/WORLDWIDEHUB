const path = require("path");
const Database = require("libsql");

// Uses Turso when its keys are set, otherwise the local file.
module.exports = function openDatabase() {
    const url = process.env.TURSO_DATABASE_URL;
    if (url) {
        return new Database(url, { authToken: process.env.TURSO_AUTH_TOKEN });
    }
    return new Database(path.join(__dirname, "data", "worldwidehub.db"));
};