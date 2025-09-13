// =============================
//  Professional BTC Monitor API
// =============================
import express from "express";
import fetch from "node-fetch";
import dotenv from "dotenv";
import { initDB } from "./db.js";
import cron from "node-cron";
import TelegramBot from "node-telegram-bot-api";

dotenv.config();
const app = express();
const PORT = process.env.PORT || 3000;

// Validate required environment variables
['TELEGRAM_TOKEN', 'TELEGRAM_CHAT_ID'].forEach((key) => {
    if (!process.env[key]) {
        console.error(`❌ Missing required environment variable: ${key}`);
        process.exit(1);
    }
});

app.use(express.static("public"));

// Telegram Bot
const bot = new TelegramBot(process.env.TELEGRAM_TOKEN, { polling: true });
const chatId = process.env.TELEGRAM_CHAT_ID;
bot.sendMessage(chatId, "✅ Bot sudah online dan siap kirim laporan!");

// Kirim pesan jika server akan mati
function notifyShutdown(signal) {
    bot.sendMessage(chatId, `⚠️ Server BTC Monitor dimatikan (${signal}).`).then(() => {
        process.exit(0);
    }).catch(() => {
        process.exit(0);
    });
}
process.on('SIGINT', () => notifyShutdown('SIGINT'));
process.on('SIGTERM', () => notifyShutdown('SIGTERM'));

// Database setup
const db = await initDB();
// Pastikan hanya kolom BTC yang ada di tabel prices
await db.exec(`
    CREATE TABLE IF NOT EXISTS prices (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        timestamp TEXT,
        btc REAL
    )
`);

// Helper: Save BTC price
async function saveBTCPrice(btc) {
    const now = new Date().toISOString();
    await db.run(
        "INSERT INTO prices (timestamp, btc) VALUES (?, ?)",
        [now, btc]
    );
}

// Helper: Calculate percentage change
function calcChange(open, close) {
    if (open == null || close == null || isNaN(open) || isNaN(close) || open === 0) return null;
    return ((close - open) / open * 100).toFixed(2);
}

// Helper: Get report data for a period
async function getReport(period) {
    let today = new Date().toISOString().split("T")[0];
    switch (period) {
        case "day":
            return db.all(`SELECT * FROM prices WHERE date(timestamp) = ?`, [today]);
        case "week":
            return db.all(`SELECT * FROM prices WHERE strftime('%W', timestamp) = strftime('%W','now')`);
        case "month":
            return db.all(`SELECT * FROM prices WHERE strftime('%m', timestamp) = strftime('%m','now')`);
        case "year":
            return db.all(`SELECT * FROM prices WHERE strftime('%Y', timestamp) = strftime('%Y','now')`);
        default:
            return [];
    }
}

// Helper: Send Telegram report
async function sendReport(period, label) {
    try {
        const rows = await getReport(period);
        if (rows.length > 1) {
            const open = rows[0], close = rows[rows.length - 1];
            const btcChange = calcChange(open.btc, close.btc);

            let msg = `📊 Laporan ${label}\n`;
            if (btcChange !== null) msg += `BTC: $${Number(close.btc).toLocaleString()} (${btcChange > 0 ? "⬆" : "⬇"} ${btcChange}%)\n`;

            await bot.sendMessage(chatId, msg);
        }
    } catch (err) {
        console.error("❌ Failed to send report:", err);
    }
}

// ========== API ROUTES ========== //

// Get BTC price and save to DB
app.get("/api/btc", async (req, res) => {
    try {
        const fiat = req.query.fiat || "usd";
        const response = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=${fiat}`);
        const data = await response.json();
        const btcPrice = data.bitcoin?.[fiat] || null;
        res.json(data);
        if (btcPrice) {
            await saveBTCPrice(btcPrice);
        }
    } catch (err) {
        res.status(500).json({ error: "Gagal ambil BTC" });
    }
});

// ========== TELEGRAM COMMANDS ========== //
bot.onText(/\/laporan_harian/, () => sendReport("day", "Harian"));
bot.onText(/\/laporan_mingguan/, () => sendReport("week", "Mingguan"));
bot.onText(/\/laporan_bulanan/, () => sendReport("month", "Bulanan"));
bot.onText(/\/laporan_tahunan/, () => sendReport("year", "Tahunan"));

// ========== CRON SCHEDULES ========== //
cron.schedule("0 21 * * *", () => sendReport("day", "Harian"));
cron.schedule("0 21 * * 0", () => sendReport("week", "Mingguan"));
cron.schedule("0 21 1 * *", () => sendReport("month", "Bulanan"));
cron.schedule("0 21 1 1 *", () => sendReport("year", "Tahunan"));

// ========== START SERVER ========== //
app.listen(PORT, () => console.log(`🚀 Server jalan di http://localhost:${PORT}`));
