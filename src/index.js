import "dotenv/config";
import { createBot } from "./bot.js";
import { DeepSeekGameGenerator } from "./character-generator.js";
import { MongoGameStore } from "./mongo-store.js";

const token = process.env.BOT_TOKEN;
if (!token) {
  console.error("BOT_TOKEN ko'rsatilmagan.");
  process.exit(1);
}
if (!process.env.DEEPSEEK_API_KEY) {
  console.error("DEEPSEEK_API_KEY ko'rsatilmagan.");
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL ko'rsatilmagan.");
  process.exit(1);
}

const store = new MongoGameStore(process.env.DATABASE_URL, {
  dbName: process.env.DATABASE_NAME,
  adminIds: (process.env.ADMIN_IDS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
});
await store.load();
console.log("MongoDB ombori ulandi.");

const gameGenerator = new DeepSeekGameGenerator({
  apiKey: process.env.DEEPSEEK_API_KEY,
  baseUrl: process.env.DEEPSEEK_BASE_URL,
  model: process.env.DEEPSEEK_MODEL
});
const bot = createBot(token, store, gameGenerator);
await bot.initialize();

// Render kabi muhitlarda webhook rejimi ishlatiladi, lokalda esa polling.
const webhookDomain = process.env.WEBHOOK_DOMAIN ?? process.env.RENDER_EXTERNAL_HOSTNAME;
const launchOptions = webhookDomain
  ? { webhook: { domain: webhookDomain, port: Number(process.env.PORT ?? 10000) } }
  : {};
bot
  .launch(launchOptions, () => {
    console.log(webhookDomain ? `Bunker boti webhook rejimida ishga tushdi: ${webhookDomain}` : "Bunker boti polling rejimida ishga tushdi.");
  })
  .catch((error) => {
    console.error("Bot ishga tushmadi:", error);
    process.exit(1);
  });

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, async () => {
    await store.save();
    await store.close?.();
    bot.stop(signal);
  });
}
