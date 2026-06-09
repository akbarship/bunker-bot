import { ACTION_CARDS, GameError, findPlayer, playActionCard } from "../game.js";
import {
  escapeHtml,
  formatCards,
  formatCharacter,
  formatLeaderboard,
  formatPublicProfile,
  formatStats,
  formatStatus
} from "../format.js";
import { announceCard } from "./announcements.js";
import { HTML } from "./constants.js";
import { requireGroup, requirePrivate } from "./context.js";
import { cardsKeyboard, cardTargetKeyboard } from "./keyboards.js";

function activeGameForUser(store, userId) {
  const games = store
    .gamesForUser(userId)
    .filter((game) => game.state === "reveal" || game.state === "voting");
  if (games.length === 0) {
    throw new GameError("Hozir faol o'yiningiz yo'q.", "NO_GAME");
  }
  return games[0];
}

export function registerPlayerHandlers({ bot, store }) {
  bot.command("profile", async (ctx) => {
    requirePrivate(ctx);
    const games = store
      .gamesForUser(ctx.from.id)
      .filter((game) => game.state !== "finished" && findPlayer(game, ctx.from.id)?.character);
    if (games.length === 0) {
      throw new GameError("Faol o'yinda qahramoningiz yo'q.", "NO_PROFILE");
    }
    for (const game of games) {
      await ctx.reply(
        `<b>${escapeHtml(game.title)}</b>\n${formatCharacter(findPlayer(game, ctx.from.id))}`,
        HTML
      );
    }
  });

  bot.command("cards", async (ctx) => {
    requirePrivate(ctx);
    const games = store
      .gamesForUser(ctx.from.id)
      .filter((game) => game.state === "reveal" || game.state === "voting");
    if (games.length === 0) {
      throw new GameError("Faol o'yinda kartalaringiz yo'q.", "NO_CARDS");
    }
    for (const game of games) {
      const player = findPlayer(game, ctx.from.id);
      if (!player?.alive) continue;
      if (!player.cards || player.cards.length === 0) {
        await ctx.reply(`<b>${escapeHtml(game.title)}</b>\n${formatCards(player)}`, HTML);
        continue;
      }
      await ctx.reply(`<b>${escapeHtml(game.title)}</b>\n${formatCards(player)}`, {
        ...HTML,
        ...cardsKeyboard(player)
      });
    }
  });

  bot.action(/^card:([a-z]+)$/, async (ctx) => {
    const cardType = ctx.match[1];
    const card = ACTION_CARDS[cardType];
    if (!card) throw new GameError("Noma'lum karta.", "UNKNOWN_CARD");
    const game = activeGameForUser(store, ctx.from.id);
    if (card.needsTarget) {
      await ctx.answerCbQuery();
      await ctx.reply(`🎯 <b>${card.label}</b>\nKimga ishlatasiz?`, {
        ...HTML,
        ...cardTargetKeyboard(game, cardType, ctx.from.id)
      });
      return;
    }
    const info = playActionCard(game, ctx.from.id, cardType);
    await store.save();
    await ctx.answerCbQuery("✅ Karta ishlatildi");
    await announceCard(ctx.telegram, game, info);
  });

  bot.action(/^carduse:([a-z]+):(\d+)$/, async (ctx) => {
    const cardType = ctx.match[1];
    const targetId = Number(ctx.match[2]);
    const game = activeGameForUser(store, ctx.from.id);
    const info = playActionCard(game, ctx.from.id, cardType, targetId);
    await store.save();
    await ctx.answerCbQuery("✅ Karta ishlatildi");
    await announceCard(ctx.telegram, game, info);
  });

  bot.command("stats", async (ctx) => {
    const stats = store.getStats(ctx.from.id);
    const name = [ctx.from.first_name, ctx.from.last_name].filter(Boolean).join(" ");
    await ctx.reply(formatStats(name, stats), HTML);
  });

  bot.command("leaderboard", async (ctx) => {
    await ctx.reply(formatLeaderboard(store.topPlayers(10)), HTML);
  });

  bot.command("status", async (ctx) => {
    requireGroup(ctx);
    const game = store.get(ctx.chat.id);
    if (!game) throw new GameError("Faol o'yin yo'q.", "NO_GAME");
    await ctx.reply(formatStatus(game), HTML);
  });

  bot.command("profiles", async (ctx) => {
    requireGroup(ctx);
    const game = store.get(ctx.chat.id);
    if (!game || game.state === "lobby") {
      throw new GameError("Boshlangan o'yin yo'q.", "NO_GAME");
    }
    for (const player of game.players) {
      await ctx.reply(formatPublicProfile(player), HTML);
    }
  });
}
