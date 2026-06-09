import { joinGame, markDmReady } from "../game.js";

export function gameChatIdFromPayload(payload) {
  const match = /^game_(-?\d+)$/.exec(payload ?? "");
  return match?.[1] ?? null;
}

export function joinLobbyFromPayload(store, payload, user) {
  const chatId = gameChatIdFromPayload(payload);
  const game = chatId ? store.get(chatId) : null;
  if (!game || game.state !== "lobby") return null;

  const player = joinGame(game, user);
  markDmReady(game, player.id);
  return { game, player };
}
