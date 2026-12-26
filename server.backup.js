const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/status", (req, res) => {
    res.json({
        name: "WORLDWIDEHUB",
        status: "online",
        message: "Global Command Centre is running."
    });
});

app.listen(PORT, () => {
    console.log("--------------------------------------");
    console.log(" WORLDWIDEHUB GLOBAL COMMAND CENTRE");
    console.log("--------------------------------------");
    console.log(`Server running at http://localhost:${PORT}`);
});
