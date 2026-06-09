import { Markup } from "telegraf";
import { GameError } from "../game.js";
import { escapeHtml } from "../format.js";

const sessions = new Map();

const SCOPES = {
  groups: "guruhlarga",
  users: "foydalanuvchilarga",
  all: "hammasiga"
};

const BROADCAST_DELAY_MS = 90;
const MAX_RATE_LIMIT_RETRIES = 3;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function retryAfterMs(error) {
  const retryAfter =
    error?.parameters?.retry_after ??
    error?.response?.parameters?.retry_after ??
    error?.response?.body?.parameters?.retry_after;
  return Number.isFinite(Number(retryAfter)) ? Number(retryAfter) * 1000 : null;
}

function adminKeyboard() {
  return Markup.inlineKeyboard(
    [
      [Markup.button.callback("📊 Statistika", "admin:stats")],
      [Markup.button.callback("📣 Xabar yuborish", "admin:broadcast")],
      [Markup.button.callback("➕ Admin qo'shish", "admin:add")]
    ]
  );
}

function backKeyboard() {
  return Markup.inlineKeyboard([[Markup.button.callback("⬅️ Asosiy menyu", "admin:menu")]]);
}

function broadcastKeyboard() {
  return Markup.inlineKeyboard(
    [
      [Markup.button.callback("👥 Faqat guruhlar", "admin:send:groups")],
      [Markup.button.callback("👤 Faqat userlar", "admin:send:users")],
      [Markup.button.callback("🌐 Hammaga", "admin:send:all")],
      [Markup.button.callback("⬅️ Asosiy menyu", "admin:menu")]
    ]
  );
}

function cancelKeyboard() {
  return Markup.inlineKeyboard([
    [Markup.button.callback("Bekor qilish", "admin:cancel")],
    [Markup.button.callback("⬅️ Asosiy menyu", "admin:menu")]
  ]);
}

async function requirePrivateAdmin(ctx, store) {
  if (ctx.chat?.type !== "private") {
    throw new GameError("Admin panel faqat shaxsiy chatda ishlaydi.", "PRIVATE_ONLY");
  }
  if (!(await store.isBotAdmin(ctx.from.id))) {
    throw new GameError("🔒 Sizda admin panelga kirish huquqi yo'q.", "NOT_BOT_ADMIN");
  }
}

function panelText() {
  return [
    "<b>🛠 Admin panel</b>",
    "",
    "Kerakli bo'limni tanlang.",
    "📊 Statistika, 📣 broadcast yoki ➕ admin qo'shish."
  ].join("\n");
}

async function deletePanelMessage(ctx) {
  if (!ctx.callbackQuery?.message) return;
  try {
    await ctx.deleteMessage();
  } catch {
    // The message may already be gone or too old to delete.
  }
}

async function replyPanel(ctx, text, keyboard) {
  await deletePanelMessage(ctx);
  await ctx.reply(text, { parse_mode: "HTML", ...keyboard });
}

function formatAdminStats(stats) {
  return [
    "<b>📊 Bot statistikasi</b>",
    "",
    `🎮 Jami tugagan o'yinlar: <b>${stats.playedGames}</b>`,
    `📅 Bugun tugagan o'yinlar: <b>${stats.gamesPlayedToday}</b>`,
    `👤 Userlar: <b>${stats.users}</b>`,
    `👥 Guruhlar: <b>${stats.groups}</b>`,
    `🟢 Faol userlar (24 soat): <b>${stats.activeUsers}</b>`,
    `🛡 Adminlar: <b>${stats.admins}</b>`
  ].join("\n");
}

function parseAdminInput(text) {
  const match = /^(\d+)(?:\s+(.+))?$/.exec(text.trim());
  if (!match) return null;
  return {
    id: Number(match[1]),
    name: match[2]?.trim() || `Admin ${match[1]}`,
    username: null
  };
}

async function copyBroadcast(ctx, store, scope, message) {
  const targets = await store.broadcastTargets(scope);
  let sent = 0;
  let failed = 0;
  let rateLimited = 0;

  for (const target of targets) {
    const delivered = await copyWithRateLimit(ctx, target._id, message);
    if (delivered.sent) {
      sent += 1;
    } else {
      failed += 1;
    }
    rateLimited += delivered.rateLimited;
    await sleep(BROADCAST_DELAY_MS);
  }

  return { total: targets.length, sent, failed, rateLimited };
}

async function copyWithRateLimit(ctx, targetId, message) {
  let rateLimited = 0;
  for (let attempt = 0; attempt <= MAX_RATE_LIMIT_RETRIES; attempt += 1) {
    try {
      await ctx.telegram.copyMessage(targetId, ctx.chat.id, message.message_id);
      return { sent: true, rateLimited };
    } catch (error) {
      const waitMs = retryAfterMs(error);
      if (!waitMs || attempt === MAX_RATE_LIMIT_RETRIES) {
        return { sent: false, rateLimited };
      }
      rateLimited += 1;
      await sleep(waitMs + 250);
    }
  }
  return { sent: false, rateLimited };
}

export function registerAdminPanel(bot, store) {
  bot.command("admin", async (ctx) => {
    await requirePrivateAdmin(ctx, store);
    sessions.delete(ctx.from.id);
    await ctx.reply(panelText(), { parse_mode: "HTML", ...adminKeyboard() });
  });

  bot.action("admin:menu", async (ctx) => {
    await requirePrivateAdmin(ctx, store);
    sessions.delete(ctx.from.id);
    await ctx.answerCbQuery();
    await replyPanel(ctx, panelText(), adminKeyboard());
  });

  bot.action("admin:stats", async (ctx) => {
    await requirePrivateAdmin(ctx, store);
    await ctx.answerCbQuery();
    await replyPanel(ctx, formatAdminStats(await store.adminStats()), backKeyboard());
  });

  bot.action("admin:broadcast", async (ctx) => {
    await requirePrivateAdmin(ctx, store);
    sessions.set(ctx.from.id, { step: "choose_broadcast_scope" });
    await ctx.answerCbQuery();
    await replyPanel(ctx, "<b>📣 Broadcast manzili</b>\nKimga xabar yuboramiz?", broadcastKeyboard());
  });

  bot.action(/^admin:send:(groups|users|all)$/, async (ctx) => {
    await requirePrivateAdmin(ctx, store);
    const scope = ctx.match[1];
    sessions.set(ctx.from.id, { step: "broadcast_message", scope });
    await ctx.answerCbQuery();
    await replyPanel(
      ctx,
      [
        `<b>📣 Xabarni yuboring</b>`,
        "",
        `Qabul qiluvchilar: <b>${SCOPES[scope]}</b>`,
        "Matn, rasm, video yoki boshqa bitta xabar yuboring. Bot uni aynan nusxalaydi."
      ].join("\n"),
      cancelKeyboard()
    );
  });

  bot.action("admin:add", async (ctx) => {
    await requirePrivateAdmin(ctx, store);
    sessions.set(ctx.from.id, { step: "add_admin" });
    await ctx.answerCbQuery();
    await replyPanel(
      ctx,
      [
        "<b>➕ Admin qo'shish</b>",
        "",
        "Yangi admin Telegram ID sini yuboring.",
        "Masalan: <code>123456789 Ali</code>"
      ].join("\n"),
      cancelKeyboard()
    );
  });

  bot.action("admin:cancel", async (ctx) => {
    await requirePrivateAdmin(ctx, store);
    sessions.delete(ctx.from.id);
    await ctx.answerCbQuery("Bekor qilindi");
    await replyPanel(ctx, panelText(), adminKeyboard());
  });

  bot.on("message", async (ctx, next) => {
    const session = sessions.get(ctx.from.id);
    if (!session || ctx.chat?.type !== "private") {
      return next();
    }
    await requirePrivateAdmin(ctx, store);

    if (session.step === "broadcast_message") {
      sessions.delete(ctx.from.id);
      const result = await copyBroadcast(ctx, store, session.scope, ctx.message);
      await ctx.reply(
        [
          "<b>✅ Broadcast yakunlandi</b>",
          "",
          `🎯 Tanlangan: <b>${SCOPES[session.scope]}</b>`,
          `📬 Topildi: <b>${result.total}</b>`,
          `✅ Yuborildi: <b>${result.sent}</b>`,
          `⚠️ Yetmadi: <b>${result.failed}</b>`,
          `⏱ Telegram kutishlari: <b>${result.rateLimited}</b>`
        ].join("\n"),
        { parse_mode: "HTML", ...backKeyboard() }
      );
      return;
    }

    if (session.step === "add_admin") {
      if (!("text" in ctx.message)) {
        await ctx.reply("Admin ID ni matn qilib yuboring. Masalan: <code>123456789 Ali</code>", {
          parse_mode: "HTML",
          ...cancelKeyboard()
        });
        return;
      }
      const admin = parseAdminInput(ctx.message.text);
      if (!admin) {
        await ctx.reply("Admin ID noto'g'ri. Masalan: <code>123456789 Ali</code>", {
          parse_mode: "HTML",
          ...cancelKeyboard()
        });
        return;
      }
      sessions.delete(ctx.from.id);
      const saved = await store.addBotAdmin(admin, ctx.from.id);
      await ctx.reply(
        [
          "<b>✅ Admin qo'shildi</b>",
          "",
          `🛡 ID: <code>${saved.id}</code>`,
          `👤 Ism: ${escapeHtml(saved.name)}`
        ].join("\n"),
        { parse_mode: "HTML", ...backKeyboard() }
      );
      return;
    }

    return next();
  });
}
