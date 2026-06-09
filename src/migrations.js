import { BUNKER_CAPACITY, DEFAULT_JOIN_MS } from "./game.js";

// Brings a persisted game up to date with the current rules, regardless of
// which backend it was loaded from.
export function migrateGame(game, now = Date.now()) {
  game.capacity = BUNKER_CAPACITY;
  game.anonymousVotes ??= true;
  game.revealEndsAt ??= null;
  game.pinnedMessageId ??= null;
  for (const player of game.players ?? []) {
    player.cards ??= [];
    player.immuneRound ??= 0;
    player.doubleVoteRound ??= 0;
  }
  if (game.state === "lobby") {
    game.starting = false;
    if (!game.lobbyEndsAt) {
      game.lobbyEndsAt = now + DEFAULT_JOIN_MS;
    }
    game.joiningClosed = Boolean(game.joiningClosed || now >= game.lobbyEndsAt);
  }
  return game;
}
