import { Telegraf } from "telegraf";
import { registerAdminPanel } from "./admin-panel.js";
import { registerCommands } from "./constants.js";
import { replyError } from "./context.js";
import { registerGameHandlers } from "./game-handlers.js";
import { createGameTimers } from "./timers.js";

function registerErrorBoundary(bot, store) {
  bot.use(async (ctx, next) => {
    try {
      await Promise.all([
        store.trackUser ? store.trackUser(ctx.from).catch(() => {}) : Promise.resolve(),
        store.trackGroup ? store.trackGroup(ctx.chat).catch(() => {}) : Promise.resolve()
      ]);
      await next();
    } catch (error) {
      try {
        await replyError(ctx, error);
      } catch (unexpectedError) {
        console.error("Xabarni qayta ishlash xatosi:", unexpectedError);
        if (!ctx.callbackQuery) {
          await ctx.reply("Xatolik yuz berdi. Qayta urinib ko'ring.").catch(() => {});
        }
      }
    }
  });
}

export function createBot(token, store, gameGenerator) {
  const bot = new Telegraf(token);
  let botUsername = "";
  const getBotUsername = () => botUsername;
  const timers = createGameTimers({ bot, store, gameGenerator, getBotUsername });

  registerErrorBoundary(bot, store);
  registerAdminPanel(bot, store);
  registerGameHandlers({ bot, store, gameGenerator, timers, getBotUsername });

  bot.catch((error) => {
    console.error("Telegraf qayta ishlamagan xato:", error);
  });

  bot.initialize = async () => {
    const me = await bot.telegram.getMe();
    botUsername = me.username;
    await registerCommands(bot.telegram);
    await timers.restore();
    await store.save();
  };

  return bot;
}
