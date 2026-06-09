import { HTML } from "./constants.js";

export function registerHelpHandlers(bot) {
  bot.command("help", async (ctx) => {
    await ctx.reply(
      [
        "<b>🏚 Bunker qanday o'ynaladi?</b>",
        "",
        "1. 🎲 /newgame — yangi o'yin ochiladi",
        "2. 👥 O'yinchilar 2 daqiqa ichida qo'shiladi",
        "3. 🚀 /begin — o'yin boshlanadi",
        "4. 🎭 Har raundda bittadan xususiyat ochiladi",
        "5. 🗳 Ovoz berib kim chiqishini hal qilasiz",
        "6. 🏆 Bunker joylari sonicha qolganlar yutadi",
        "",
        "<b>⚙️ Foydali buyruqlar</b>",
        "👥 /players — o'yinchilar ro'yxati",
        "🧬 /profile — maxfiy qahramoningiz",
        "🎴 /cards — harakat kartalaringiz",
        "⏳ /extend [1-10] — qabul vaqtini uzaytirish",
        "💬 /discuss — muhokama taymeri",
        "📍 /status — o'yin holati",
        "🪪 /profiles — ochilgan xususiyatlar",
        "🗳 /vote [1-10] — ovoz berishni boshlash",
        "🙈 /votemode open|anon — ovoz rejimi",
        "✅ /endvote — ovozni yakunlash",
        "📊 /stats — shaxsiy statistika",
        "🏆 /leaderboard — reyting",
        "🛑 /stopgame — o'yinni to'xtatish",
        "🗑 /deletegame — o'yinni o'chirish",
        "",
        "<b>🎴 Maxsus kartalar</b>",
        "🛰 Skaner — birovning yashirin xususiyatini ochadi",
        "🛡 Bron — bu ovozda sizga qarshi ovozlar hisoblanmaydi",
        "✖️2 Ikki ovoz — ovozingiz ikki baravar sanaladi"
      ].join("\n"),
      HTML
    );
  });
}
