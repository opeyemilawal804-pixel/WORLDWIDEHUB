// Search bar for the Global Map: your businesses first, then any place in the world.
document.addEventListener("submit", async event => {
    if (event.target.id !== "mapSearchForm") return;
    event.preventDefault();

    const map = window.worldwideHubMap;
    const status = document.getElementById("globalMapStatus");
    const text = document.getElementById("mapSearchInput").value.trim();
    if (!map || !text) return;

    const wanted = text.toLowerCase();
    const matches = [];
    map.eachLayer(layer => {
        const popup = layer.getLatLng && layer.getPopup && layer.getPopup();
        if (!popup) return;
        const box = document.createElement("div");
        box.innerHTML = popup.getContent();
        if (box.textContent.toLowerCase().includes(wanted)) matches.push(layer);
    });

    if (matches.length) {
        map.setView(matches[0].getLatLng(), 13);
        matches[0].openPopup();
        status.textContent = matches.length + " business(es) match your search.";
        return;
    }

    status.textContent = "Searching...";
    try {
        const response = await fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q="
            + encodeURIComponent(text));
        if (!response.ok) throw new Error("Search failed");
        const results = await response.json();
        if (!results.length) {
            status.textContent = "Nothing found. Try another name or place.";
            return;
        }
        map.setView([Number(results[0].lat), Number(results[0].lon)], 12);
        status.textContent = "Showing: " + results[0].display_name;
    } catch (error) {
        status.textContent = "Search is not working now. Please try again.";
    }
});