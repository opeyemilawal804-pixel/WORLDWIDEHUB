const clock = document.getElementById("clock");

function updateClock() {
    if (!clock) return;
    clock.textContent = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Africa/Lagos",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false
    }).format(new Date());
}

updateClock();
setInterval(updateClock, 1000);

const assistantButton = document.getElementById("assistantButton");

if (assistantButton) {
    assistantButton.addEventListener("click", () => {
        alert("WORLDWIDEHUB AI Assistant is coming soon.");
    });
}

document.querySelectorAll("nav a").forEach(link => {
    link.addEventListener("click", event => {
        event.preventDefault();
        document.querySelectorAll("nav a").forEach(item => {
            item.classList.remove("active");
        });
        link.classList.add("active");
    });
});

console.log("WORLDWIDEHUB Command Centre loaded successfully.");
