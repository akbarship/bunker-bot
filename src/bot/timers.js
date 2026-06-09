import {
  DEFAULT_JOIN_MS,
  DEFAULT_VOTING_MS,
  closeLobbyJoining,
  closeRevealPhase,
  closeVoting
} from "../game.js";
import { publishRevealTimeout, publishVoteResult } from "./announcements.js";
import { refreshLobbySafely } from "./lobby-view.js";

export function createGameTimers({ bot, store, gameGenerator, getBotUsername }) {
  const lobbyTimers = new Map();
  const votingTimers = new Map();
  const revealTimers = new Map();

  function clearLobbyTimer(chatId) {
    const timer = lobbyTimers.get(String(chatId));
    if (timer) {
      clearTimeout(timer);
      lobbyTimers.delete(String(chatId));
    }
  }

  function scheduleLobbyTimer(game) {
    clearLobbyTimer(game.chatId);
    if (game.state !== "lobby" || game.starting || game.joiningClosed) return;

    game.lobbyEndsAt ??= Date.now() + DEFAULT_JOIN_MS;
    const timer = setTimeout(async () => {
      lobbyTimers.delete(String(game.chatId));
      const current = store.get(game.chatId);
      if (!current || !closeLobbyJoining(current)) return;

      try {
        await expireLobby(current);
      } catch (error) {
        console.error("O'yinchilarni qabul qilish taymeri xatosi:", error);
      }
    }, Math.max(0, game.lobbyEndsAt - Date.now()));
    timer.unref();
    lobbyTimers.set(String(game.chatId), timer);
  }

  async function expireLobby(game) {
    store.delete(game.chatId);
    await store.save();
    await refreshLobbySafely(bot.telegram, game, getBotUsername());
    try {
      await bot.telegram.sendMessage(
        game.chatId,
        "⏳ Qabul vaqti tugadi.\nO'yin boshlanmagani uchun bekor qilindi.\n\nYangi o'yin: /newgame"
      );
    } catch (error) {
      console.error("Bekor qilish xabarini yuborib bo'lmadi:", error);
    }
  }

  function clearVotingTimer(chatId) {
    const timer = votingTimers.get(String(chatId));
    if (timer) {
      clearTimeout(timer);
      votingTimers.delete(String(chatId));
    }
  }

  function scheduleVotingTimer(game) {
    clearVotingTimer(game.chatId);
    if (game.state !== "voting") return;

    game.votingEndsAt ??= Date.now() + DEFAULT_VOTING_MS;
    const delay = Math.max(0, game.votingEndsAt - Date.now());

    if (delay > 12_000) {
      const warn = setTimeout(() => {
        const current = store.get(game.chatId);
        if (!current || current.state !== "voting") return;
        bot.telegram
          .sendMessage(game.chatId, "⏳ <b>10 soniya qoldi!</b>\nOvozingizni berishga ulgurib qoling.", {
            parse_mode: "HTML"
          })
          .catch(() => {});
      }, delay - 10_000);
      warn.unref();
    }

    const timer = setTimeout(async () => {
      votingTimers.delete(String(game.chatId));
      const current = store.get(game.chatId);
      if (!current || current.state !== "voting") return;

      try {
        const result = closeVoting(current);
        await store.save();
        await publishVoteResult({ telegram: bot.telegram }, current, result, { gameGenerator, store });
        scheduleVotingTimer(current);
        scheduleRevealTimer(current);
      } catch (error) {
        console.error("Ovoz berish taymeri xatosi:", error);
      }
    }, delay);
    timer.unref();
    votingTimers.set(String(game.chatId), timer);
  }

  function clearRevealTimer(chatId) {
    const timer = revealTimers.get(String(chatId));
    if (timer) {
      clearTimeout(timer);
      revealTimers.delete(String(chatId));
    }
  }

  function scheduleRevealTimer(game) {
    clearRevealTimer(game.chatId);
    if (game.state !== "reveal") return;

    const timer = setTimeout(async () => {
      revealTimers.delete(String(game.chatId));
      const current = store.get(game.chatId);
      if (!current || current.state !== "reveal") return;

      try {
        const result = closeRevealPhase(current);
        await store.save();
        await publishRevealTimeout({ telegram: bot.telegram }, current, result, {
          gameGenerator,
          store
        });
        scheduleVotingTimer(current);
        scheduleRevealTimer(current);
      } catch (error) {
        console.error("Xususiyat ochish taymeri xatosi:", error);
      }
    }, Math.max(0, game.revealEndsAt - Date.now()));
    timer.unref();
    revealTimers.set(String(game.chatId), timer);
  }

  function clearAll(chatId) {
    clearLobbyTimer(chatId);
    clearVotingTimer(chatId);
    clearRevealTimer(chatId);
  }

  async function restore() {
    for (const game of store.allGames()) {
      if (closeLobbyJoining(game)) {
        await expireLobby(game);
        continue;
      }
      scheduleLobbyTimer(game);
      scheduleVotingTimer(game);
      scheduleRevealTimer(game);
      if (game.state === "lobby") {
        await refreshLobbySafely(bot.telegram, game, getBotUsername());
      }
    }
  }

  return {
    clearLobbyTimer,
    clearVotingTimer,
    clearRevealTimer,
    clearAll,
    expireLobby,
    scheduleLobbyTimer,
    scheduleVotingTimer,
    scheduleRevealTimer,
    restore
  };
}
