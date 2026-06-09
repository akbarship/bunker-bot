import { GameError, authorizeGameDeletion, stopGame } from "../game.js";
import { hostOrAdminActorId } from "./auth.js";
import { HTML } from "./constants.js";
import { requireGroup } from "./context.js";

export function registerManagementHandlers({ bot, store, timers }) {
  bot.command("stopgame", async (ctx) => {
    requireGroup(ctx);
    const game = store.get(ctx.chat.id);
    if (!game) throw new GameError("Faol o'yin yo'q.", "NO_GAME");
    const actorId = await hostOrAdminActorId(ctx, game);
    timers.clearAll(game.chatId);
    stopGame(game, actorId);
    await store.save();
    await ctx.reply("🛑 O'yin yakunlandi.\nYangi o'yin ochish uchun /newgame yuboring.");
  });

  bot.command("deletegame", async (ctx) => {
    requireGroup(ctx);
    const game = store.get(ctx.chat.id);
    if (!game) throw new GameError("O'chirish uchun o'yin yo'q.", "NO_GAME");
    const actorId = await hostOrAdminActorId(ctx, game);
    authorizeGameDeletion(game, actorId);
    timers.clearAll(game.chatId);
    store.delete(ctx.chat.id);
    await store.save();

    if (game.lobbyMessageId) {
      await ctx.telegram
        .editMessageText(game.chatId, game.lobbyMessageId, undefined, "<b>🗑 O'yin o'chirildi</b>", HTML)
        .catch(() => {});
    }
    await ctx.reply("🗑 O'yin butunlay o'chirildi.\nYangi o'yin: /newgame");
  });
}
