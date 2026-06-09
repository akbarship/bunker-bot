import {
  GameError,
  cancelGameStart,
  createGame,
  extendLobbyJoining,
  findPlayer,
  joinGame,
  leaveGame,
  markDmReady,
  prepareGameStart,
  startGame
} from "../game.js";
import { escapeHtml, formatCards, formatCharacter, formatPlayers } from "../format.js";
import { announceRound } from "./announcements.js";
import { hostOrAdminActorId } from "./auth.js";
import { HTML } from "./constants.js";
import { requireGroup, requirePrivate, userFromContext } from "./context.js";
import { joinLobbyFromPayload } from "./lobby.js";
import { refreshLobby, refreshLobbySafely } from "./lobby-view.js";
import { pinImportantMessage } from "./pins.js";

export function registerLobbyHandlers({ bot, store, gameGenerator, timers, getBotUsername }) {
  bot.start(async (ctx) => {
    requirePrivate(ctx);
    const joined = joinLobbyFromPayload(store, ctx.payload, userFromContext(ctx));
    if (joined) {
      await store.save();
      await refreshLobbySafely(ctx.telegram, joined.game, getBotUsername());
      await store.save();
    }

    const games = store.gamesForUser(ctx.from.id).filter((game) => game.state !== "finished");
    for (const game of games) {
      const player = findPlayer(game, ctx.from.id);
      if (game.state === "lobby") {
        markDmReady(game, ctx.from.id);
        await refreshLobbySafely(ctx.telegram, game, getBotUsername());
      }
      if (player.character) {
        await ctx.reply(formatCharacter(player), HTML);
      }
    }

    if (games.length > 0) {
      await store.save();
      await ctx.reply("✅ Shaxsiy chat tayyor. Endi guruhga qayting.");
    } else {
      await ctx.reply("🏚 Bunker o'ynash uchun meni guruhga qo'shing.\nQoidalar: /help", {
        reply_markup: {
          inline_keyboard: [
            [{ text: "➕ Guruhga qo'shish", url: `https://t.me/${getBotUsername()}?startgroup=true` }]
          ]
        }
      });
    }
  });

  bot.command("newgame", async (ctx) => {
    requireGroup(ctx);
    const existing = store.get(ctx.chat.id);
    if (existing && existing.state !== "finished") {
      throw new GameError("Bu guruhda faol o'yin mavjud.", "GAME_EXISTS");
    }
    const game = createGame({
      chatId: ctx.chat.id,
      title: ctx.chat.title,
      host: userFromContext(ctx)
    });
    store.set(game);
    try {
      await ctx.telegram.sendMessage(
        game.hostId,
        `🎲 Siz <b>${escapeHtml(ctx.chat.title)}</b> guruhidagi yangi "Bunker" o'yinining boshlovchisisiz.\n\nO'yinchilar tayyor bo'lgach guruhda /begin yuboring.`,
        HTML
      );
      game.players[0].dmReady = true;
    } catch {
      game.players[0].dmReady = false;
    }
    await store.save();
    await refreshLobby(ctx.telegram, game, getBotUsername());
    await store.save();
    timers.scheduleLobbyTimer(game);
  });

  bot.command("join", async (ctx) => {
    requireGroup(ctx);
    const game = store.get(ctx.chat.id);
    if (!game) {
      throw new GameError("Hali o'yin yo'q. Uni /newgame buyrug'i bilan yarating.", "NO_GAME");
    }
    const player = joinGame(game, userFromContext(ctx));
    await store.save();
    try {
      await ctx.telegram.sendMessage(
        player.id,
        `✅ Siz <b>${escapeHtml(ctx.chat.title)}</b> guruhidagi "Bunker" o'yiniga qo'shildingiz.\nGuruhga qayting va boshlanishini kuting.`,
        HTML
      );
      player.dmReady = true;
    } catch {
      player.dmReady = false;
    }
    await store.save();
    await refreshLobbySafely(ctx.telegram, game, getBotUsername());
    await store.save();
  });

  bot.command("leave", async (ctx) => {
    requireGroup(ctx);
    const game = store.get(ctx.chat.id);
    if (!game) throw new GameError("Faol o'yin yo'q.", "NO_GAME");
    leaveGame(game, ctx.from.id);
    if (game.players.length === 0) {
      timers.clearLobbyTimer(game.chatId);
      store.delete(ctx.chat.id);
      if (game.lobbyMessageId) {
        await ctx.telegram
          .editMessageText(game.chatId, game.lobbyMessageId, undefined, "<b>🛑 O'yin yopildi</b>", HTML)
          .catch(() => {});
      }
    } else {
      await refreshLobby(ctx.telegram, game, getBotUsername());
    }
    await store.save();
  });

  bot.command("players", async (ctx) => {
    requireGroup(ctx);
    const game = store.get(ctx.chat.id);
    if (!game) throw new GameError("Faol o'yin yo'q.", "NO_GAME");
    await ctx.reply(formatPlayers(game), HTML);
  });

  bot.command("begin", async (ctx) => {
    requireGroup(ctx);
    const game = store.get(ctx.chat.id);
    if (!game) throw new GameError("Faol o'yin yo'q.", "NO_GAME");
    const actorId = await hostOrAdminActorId(ctx, game);
    prepareGameStart(game, actorId);
    timers.clearLobbyTimer(game.chatId);
    await store.save();
    await ctx.reply("🧬 Qahramonlar yaratilmoqda...\nFalokat, bunker va maxfiy kartalar tayyorlanmoqda.");

    try {
      const generated = await gameGenerator.generate(game.players.length);
      startGame(game, actorId, generated);
      await store.save();
    } catch (error) {
      cancelGameStart(game);
      await store.save();
      timers.scheduleLobbyTimer(game);
      console.error("DeepSeek orqali o'yin yaratib bo'lmadi:", error);
      throw new GameError(
        "⚠️ Yangi o'yin yaratib bo'lmadi. /begin buyrug'ini qayta yuboring.",
        "GENERATION_FAILED"
      );
    }
    await refreshLobbySafely(ctx.telegram, game, getBotUsername());

    const deliveryFailed = [];
    for (const player of game.players) {
      try {
        await ctx.telegram.sendMessage(player.id, formatCharacter(player), HTML);
        await ctx.telegram.sendMessage(player.id, formatCards(player), HTML);
      } catch {
        deliveryFailed.push(player.name);
      }
    }
    if (deliveryFailed.length > 0) {
      await ctx.reply(
        `⚠️ Kartalarni yuborib bo'lmadi: ${deliveryFailed.join(", ")}.\nBu o'yinchilar botni ochib, /profile buyrug'idan foydalanishi mumkin.`
      );
    }
    const gameInfoMessage = await ctx.reply(
      [
        `<b>☢️ ${escapeHtml(game.catastrophe.name)}</b>`,
        `<i>${escapeHtml(game.catastrophe.description)}</i>`,
        "",
        `🏚 <b>Bunker:</b> ${escapeHtml(game.bunker)}`,
        `🚪 <b>Joylar:</b> ${game.capacity} / ${game.players.length}`
      ]
        .filter(Boolean)
        .join("\n"),
      HTML
    );
    await pinImportantMessage(ctx.telegram, game, gameInfoMessage.message_id);
    await announceRound(ctx, game);
    timers.scheduleRevealTimer(game);
  });

  bot.command("extend", async (ctx) => {
    requireGroup(ctx);
    const game = store.get(ctx.chat.id);
    if (!game) throw new GameError("Faol o'yin yo'q.", "NO_GAME");
    await hostOrAdminActorId(ctx, game);
    const minutesText = ctx.message.text.split(/\s+/)[1];
    const minutes = minutesText === undefined ? 2 : Number(minutesText);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 10) {
      throw new GameError("Qabul vaqtini 1 dan 10 daqiqagacha uzaytiring. Masalan: /extend 3", "BAD_TIMER");
    }
    const endsAt = extendLobbyJoining(game, minutes * 60_000);
    await store.save();
    await refreshLobby(ctx.telegram, game, getBotUsername());
    timers.scheduleLobbyTimer(game);
    const minutesLeft = Math.max(1, Math.ceil((endsAt - Date.now()) / 60_000));
    await ctx.reply(`⏳ Qabul vaqti uzaytirildi.\nTaxminan <b>${minutesLeft} daqiqa</b> qoldi.`, HTML);
  });
}
