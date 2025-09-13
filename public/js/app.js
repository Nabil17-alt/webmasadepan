let btcChart;
let btcHistory = [], timeLabels = [];

function initCharts() {
    const ctxBTC = document.getElementById("btcChart").getContext("2d");
    btcChart = new Chart(ctxBTC, {
        type: "line",
        data: { labels: timeLabels, datasets: [{ label: "BTC", data: btcHistory, borderColor: "#06b6d4", backgroundColor: "rgba(6,182,212,0.1)", fill: true, tension: 0.3 }] },
        options: { responsive: true, plugins: { legend: { display: false } } }
    });
}

async function fetchPrices() {
    try {
        const fiat = "usd";
        const btcRes = await fetch(`/api/btc?fiat=${fiat}`);
        const btcData = await btcRes.json();
        const btcPrice = btcData.bitcoin[fiat];
        document.getElementById("btc-price").textContent = "$" + btcPrice.toLocaleString();
        document.getElementById("btcTime").textContent = new Date().toLocaleTimeString();
        document.getElementById("btcSource").textContent = "CoinGecko";

        const now = new Date().toLocaleTimeString();
        if (!timeLabels.includes(now)) timeLabels.push(now);
        btcHistory.push(btcPrice);

        if (timeLabels.length > 20) {
            timeLabels.shift(); btcHistory.shift();
        }

        btcChart.update();
    } catch (err) { console.error("Fetch error:", err); }
}

initCharts();
fetchPrices();
setInterval(fetchPrices, 1000);
