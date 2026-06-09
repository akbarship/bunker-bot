import { HTML } from "./constants.js";

export function registerHelpHandlers(bot) {
  bot.command("help", async (ctx) => {
    await ctx.reply(
      [
        "<b>Qanday o'ynaladi</b>",
        "1. Boshlovchi o'yin yaratadi: /newgame",
        "2. O'yinchilarda «Qo'shilish» tugmasini bosish uchun 2 daqiqa bor",
        "3. Boshlovchi yoki guruh administratori o'yinni boshlaydi: /begin",
        "4. Har bir raundda o'yinchilar tugma orqali bittadan xususiyatini ochadi",
        "5. Shundan so'ng hamma kimni chiqarish uchun ovoz beradi",
        "6. Bunkerdagi joylar sonicha qolgan o'yinchilar g'olib bo'ladi",
        "",
        "<b>Foydali buyruqlar</b>",
        "/players — o'yinchilar ro'yxati",
        "/profile — shaxsiy chatdagi maxfiy qahramoningiz",
        "/cards — harakat kartalaringiz (shaxsiy chatda)",
        "/extend [1-10] — qabul vaqtini uzaytirish",
        "/discuss — muhokama taymerini ochish",
        "/status — o'yin holati",
        "/profiles — ochilgan xususiyatlar",
        "/vote — 1 daqiqalik taymer bilan ovoz berishni boshlash",
        "/vote 2 — 2 daqiqalik taymer bilan ovoz berishni boshlash",
        "/votemode open|anon — ochiq yoki anonim ovoz, boshlovchi/admin",
        "/endvote — ovoz berishni darhol yakunlash, boshlovchi/admin",
        "/stats — shaxsiy statistikangiz",
        "/leaderboard — eng zo'r o'yinchilar",
        "/stopgame — o'yinni to'xtatish, boshlovchi/admin",
        "/deletegame — o'yinni butunlay o'chirish, boshlovchi/admin",
        "",
        "<b>Maxsus kartalar</b>",
        "🛰 Skaner — birovning yashirin xususiyatini ochadi",
        "🛡 Bron — bu ovozda sizga qarshi ovozlar hisoblanmaydi",
        "✖️2 Ikki ovoz — ovozingiz ikki baravar sanaladi"
      ].join("\n"),
      HTML
    );
  });
}
