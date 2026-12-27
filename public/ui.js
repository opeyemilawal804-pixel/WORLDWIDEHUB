// Tap a number card on the Command Centre to open that section.
document.addEventListener("click", event => {
    const card = event.target.closest(".stat-card");
    if (!card) return;
    const text = card.textContent.toLowerCase();
    const name = ["Businesses", "Marketplace", "Orders", "Finance"].find(n =>
        text.includes(n.toLowerCase()) || (n === "Finance" && text.includes("revenue")));
    const item = [...document.querySelectorAll("aside a, aside button, nav a, nav button")]
        .find(el => name && el.textContent.includes(name));
    if (item) item.click();
});