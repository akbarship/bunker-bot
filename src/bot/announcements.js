import {
  ACTION_CARDS,
  DEFAULT_REVEAL_MS,
  TRAIT_LABELS,
  alivePlayers,
  gameStatsDeltas
} from "../game.js";
import {
  escapeHtml,
  formatBallots,
  formatFullProfile,
  formatVoteCounts,
  mention
} from "../format.js";
import { HTML } from "./constants.js";
import { revealKeyboard, votingKeyboard } from "./keyboards.js";
import { pinImportantMessage } from "./pins.js";

async function reactDrama(telegram, chatId, messageId, emoji) {
  try {
    await telegram.setMessageReaction(chatId, messageId, [{ type: "emoji", emoji }]);
  } catch {
    // Reactions are decorative; failures should not break gameplay.
  }
}

export async function announceRound(ctx, game) {
  const endsAt = game.revealEndsAt ?? Date.now() + DEFAULT_REVEAL_MS;
  const minutes = Math.max(1, Math.round((endsAt - Date.now()) / 60_000));
  const message = await ctx.telegram.sendMessage(
    game.chatId,
    [
      `<b>🎭 Raund ${game.round}: xususiyat ochish</b>`,
      ...(game.round === 1 ? ["🤝 Tanishuv raundi — bu raundda ovoz berilmaydi."] : []),
      "",
      "Bitta xususiyatingizni tanlab oching.",
      `⏳ Vaqt: <b>${minutes} daqiqa</b>`,
      "⚠️ Vaqtida ochmaganlar bunkerdan chiqariladi."
    ].join("\n"),
    { ...HTML, ...revealKeyboard() }
  );
  await pinImportantMessage(ctx.telegram, game, message.message_id);
}

export async function announceVoting(ctx, game) {
  const seconds = Math.max(1, Math.ceil((game.votingEndsAt - Date.now()) / 1000));
  const players = alivePlayers(game);
  const message = await ctx.telegram.sendMessage(
    game.chatId,
    [
      "<b>🗳 Ovoz berish boshlandi</b>",
      `Kim bunkerdan chiqadi? Taymer: <b>${seconds} soniya</b>.`,
      "",
      "<b>🟢 O'yinda qolganlar:</b>",
      ...players.map((player, index) => `${index + 1}. ${mention(player)}`)
    ].join("\n"),
    { ...HTML, ...votingKeyboard(game) }
  );
  await pinImportantMessage(ctx.telegram, game, message.message_id);
}

export async function announceCard(telegram, game, info) {
  const card = ACTION_CARDS[info.card];
  let text = `${mention(info.player)} «${card.label}» kartasini ishlatdi.`;
  if (info.card === "scan") {
    text = `🛰 ${mention(info.player)} «${card.label}» ishlatdi: ${mention(info.target)} ning <b>${TRAIT_LABELS[info.trait]}</b> xususiyati ochildi — ${escapeHtml(info.value)}`;
  } else if (info.card === "immunity") {
    text = `🛡 ${mention(info.player)} «${card.label}» ishlatdi — bu raundda unga qarshi ovozlar hisoblanmaydi.`;
  } else if (info.card === "double") {
    text = `✖️2 ${mention(info.player)} «${card.label}» ishlatdi — uning ovozi ikki baravar sanaladi.`;
  }
  const message = await telegram.sendMessage(game.chatId, text, HTML);
  await pinImportantMessage(telegram, game, message.message_id);
}

export async function publishVoteResult(ctx, game, result, deps = {}) {
  let outcome = "🤝 Durang. Bu raundda hech kim chiqarilmadi.";
  if (result.eliminated) {
    outcome = `🚪 ${mention(result.eliminated)} bunkerni tark etadi.`;
  } else if (!result.tie) {
    outcome = "✅ Hech kim chiqarilmadi.";
  }

  const tally = game.anonymousVotes
    ? formatVoteCounts(game, result.counts)
    : formatBallots(game, result.ballots);

  const message = await ctx.telegram.sendMessage(
    game.chatId,
    [`<b>📌 Ovoz berish natijasi</b>`, "", tally, "", outcome].join("\n"),
    HTML
  );

  if (result.eliminated) {
    await reactDrama(ctx.telegram, game.chatId, message.message_id, "💀");
    await ctx.telegram.sendMessage(game.chatId, formatFullProfile(result.eliminated), HTML);
  }

  if (result.finished) {
    await announceWinners(ctx, game, result.winners, deps);
  } else if (game.state === "voting") {
    await announceVoting(ctx, game);
  } else {
    await announceRound(ctx, game);
  }
}

export async function publishRevealTimeout(ctx, game, result, deps = {}) {
  if (result.eliminated.length > 0) {
    await ctx.telegram.sendMessage(
      game.chatId,
      [
        "<b>⏳ Vaqt tugadi!</b>",
        "Xususiyatini ochmaganlar bunkerdan chiqariladi:",
        ...result.eliminated.map((player) => `• ${mention(player)}`)
      ].join("\n"),
      HTML
    );
    for (const player of result.eliminated) {
      await ctx.telegram.sendMessage(game.chatId, formatFullProfile(player), HTML).catch(() => {});
    }
  }

  if (result.finished) {
    await announceWinners(ctx, game, result.winners, deps);
  } else if (game.state === "voting") {
    await announceVoting(ctx, game);
  } else {
    await announceRound(ctx, game);
  }
}

async function announceWinners(ctx, game, winners, deps = {}) {
  const { gameGenerator, store } = deps;
  await ctx.telegram.sendMessage(
    game.chatId,
    ["<b>🏚 Bunker yopildi. G'oliblar:</b>", "", ...winners.map((player) => `🏆 ${mention(player)}`)].join(
      "\n"
    ),
    HTML
  );
  await publishEpilogue(ctx, game, gameGenerator);
  if (store?.recordStats) {
    try {
      await store.recordStats(gameStatsDeltas(game));
    } catch (error) {
      console.error("Statistikani saqlab bo'lmadi:", error);
    }
  }
}

async function publishEpilogue(ctx, game, gameGenerator) {
  if (!gameGenerator?.enabled) return;
  try {
    const epilogue = await gameGenerator.generateEpilogue({
      catastrophe: game.catastrophe,
      bunker: game.bunker,
      survivors: alivePlayers(game)
    });
    const message = await ctx.telegram.sendMessage(
      game.chatId,
      [`<b>🎬 Yakun</b>`, "", escapeHtml(epilogue)].join("\n"),
      HTML
    );
    await reactDrama(ctx.telegram, game.chatId, message.message_id, "🔥");
  } catch (error) {
    console.error("Epilogni yaratib bo'lmadi:", error);
  }
}
