import {
  GameError,
  TRAIT_LABELS,
  beginVoting,
  castVote,
  closeVoting,
  revealTrait,
  setVoteMode
} from "../game.js";
import { escapeHtml, mention } from "../format.js";
import { announceRound, announceVoting, publishVoteResult } from "./announcements.js";
import { hostOrAdminActorId } from "./auth.js";
import { HTML } from "./constants.js";
import { requireGroup } from "./context.js";

export function registerRoundHandlers({ bot, store, gameGenerator, timers }) {
  bot.command("reveal", async (ctx) => {
    requireGroup(ctx);
    const game = store.get(ctx.chat.id);
    if (!game) throw new GameError("Faol o'yin yo'q.", "NO_GAME");
    const trait = ctx.message.text.split(/\s+/)[1]?.toLowerCase();
    if (!trait) {
      throw new GameError("Raund xabari ostidagi tugma orqali xususiyatni tanlang.", "MISSING_TRAIT");
    }
    const result = revealTrait(game, ctx.from.id, trait);
    await store.save();
    await ctx.reply(`${mention(result.player)} ochdi:\n${traitLine(result)}`, HTML);
    await continueAfterReveal(ctx, game, result, timers);
  });

  bot.action(/^reveal:(.+)$/, async (ctx) => {
    requireGroup(ctx);
    const game = store.get(ctx.chat.id);
    if (!game) throw new GameError("Faol o'yin yo'q.", "NO_GAME");
    const result = revealTrait(game, ctx.from.id, ctx.match[1]);
    await store.save();
    await ctx.answerCbQuery("✅ Xususiyat ochildi");
    await ctx.reply(`${mention(result.player)} ochdi:\n${traitLine(result)}`, HTML);
    await continueAfterReveal(ctx, game, result, timers);
  });

  bot.command("vote", async (ctx) => {
    requireGroup(ctx);
    const game = store.get(ctx.chat.id);
    if (!game) throw new GameError("Faol o'yin yo'q.", "NO_GAME");
    const minutesText = ctx.message.text.split(/\s+/)[1];
    const minutes = minutesText === undefined ? 1 : Number(minutesText);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 10) {
      throw new GameError("Taymerni 1 dan 10 daqiqagacha belgilang. Masalan: /vote 2", "BAD_TIMER");
    }
    const actorId = await hostOrAdminActorId(ctx, game);
    beginVoting(game, actorId, minutes * 60_000);
    timers.clearRevealTimer(game.chatId);
    await store.save();
    await announceVoting(ctx, game);
    timers.scheduleVotingTimer(game);
  });

  bot.action(/^vote:(\d+)$/, async (ctx) => {
    requireGroup(ctx);
    const game = store.get(ctx.chat.id);
    if (!game) throw new GameError("Faol o'yin yo'q.", "NO_GAME");
    const result = castVote(game, ctx.from.id, Number(ctx.match[1]));
    await store.save();
    await ctx.answerCbQuery(
      result.abstain ? "✅ Ovoz qabul qilindi: hech kim" : `✅ Ovoz qabul qilindi: ${result.target.name}`
    );
    if (result.complete) {
      timers.clearVotingTimer(game.chatId);
      const voteResult = closeVoting(game);
      await store.save();
      await publishVoteResult(ctx, game, voteResult, { gameGenerator, store });
      timers.scheduleVotingTimer(game);
      timers.scheduleRevealTimer(game);
    }
  });

  bot.command("endvote", async (ctx) => {
    requireGroup(ctx);
    const game = store.get(ctx.chat.id);
    if (!game) throw new GameError("Faol o'yin yo'q.", "NO_GAME");
    const actorId = await hostOrAdminActorId(ctx, game);
    timers.clearVotingTimer(game.chatId);
    const result = closeVoting(game, actorId, true);
    await store.save();
    await publishVoteResult(ctx, game, result, { gameGenerator, store });
    timers.scheduleVotingTimer(game);
    timers.scheduleRevealTimer(game);
  });

  bot.command("votemode", async (ctx) => {
    requireGroup(ctx);
    const game = store.get(ctx.chat.id);
    if (!game) throw new GameError("Faol o'yin yo'q.", "NO_GAME");
    const arg = ctx.message.text.split(/\s+/)[1]?.toLowerCase();
    if (arg !== "open" && arg !== "anon") {
      throw new GameError("Foydalanish: /votemode open yoki /votemode anon", "BAD_MODE");
    }
    const anonymous = arg === "anon";
    const actorId = await hostOrAdminActorId(ctx, game);
    setVoteMode(game, actorId, anonymous);
    await store.save();
    await ctx.reply(
      anonymous
        ? "🙈 Ovoz berish endi anonim."
        : "👀 Ovoz berish endi ochiq — kim kimga ovoz bergani ko'rinadi."
    );
  });

  bot.command("discuss", async (ctx) => {
    requireGroup(ctx);
    const game = store.get(ctx.chat.id);
    if (!game) throw new GameError("Faol o'yin yo'q.", "NO_GAME");
    const minutesText = ctx.message.text.split(/\s+/)[1];
    const minutes = minutesText === undefined ? 1 : Number(minutesText);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 5) {
      throw new GameError("Muhokama taymerini 1-5 daqiqa belgilang.", "BAD_TIMER");
    }
    await ctx.reply(
      `💬 <b>Muhokama boshlandi</b>\n⏳ Vaqt: <b>${minutes} daqiqa</b>\nFikringizni guruhda yozing.`,
      HTML
    );
  });
}

function traitLine(result) {
  return `🎭 <b>${TRAIT_LABELS[result.trait]}:</b> ${escapeHtml(result.value)}`;
}

async function continueAfterReveal(ctx, game, result, timers) {
  if (result.votingStarted) {
    timers.clearRevealTimer(game.chatId);
    await announceVoting(ctx, game);
    timers.scheduleVotingTimer(game);
  } else if (result.roundAdvanced) {
    await announceRound(ctx, game);
    timers.scheduleRevealTimer(game);
  }
}
