import assert from "node:assert/strict";
import test from "node:test";
import {
  ACTION_CARD_KEYS,
  BUNKER_CAPACITY,
  DEFAULT_JOIN_MS,
  DEFAULT_VOTING_MS,
  GameError,
  TRAIT_KEYS,
  authorizeGameDeletion,
  beginVoting,
  cancelGameStart,
  castVote,
  closeLobbyJoining,
  closeRevealPhase,
  closeVoting,
  createGame,
  dealActionCards,
  extendLobbyJoining,
  gameStatsDeltas,
  joinGame,
  leaveGame,
  markDmReady,
  playActionCard,
  prepareGameStart,
  revealTrait,
  setVoteMode,
  startGame
} from "../src/game.js";

function user(id) {
  return { id, name: `O'yinchi ${id}`, username: `player${id}` };
}

function generatedGame(count) {
  return {
    catastrophe: {
      name: "Yangi falokat",
      description: "Yer yuzasi ko'p yillar davomida xavfli bo'lib qoldi."
    },
    bunker: "Suv va oziq-ovqat zaxirasi bor yerosti bunkeri.",
    characters: Array.from({ length: count }, (_, index) =>
      Object.fromEntries(TRAIT_KEYS.map((key) => [key, `${index + 1}-o'yinchining ${key} xususiyati`]))
    )
  };
}

function lobby(size = 4) {
  const game = createGame({ chatId: -100, title: "Sinov guruhi", host: user(1) });
  for (let id = 2; id <= size; id += 1) {
    joinGame(game, user(id));
  }
  return game;
}

function readyAll(game) {
  for (const player of game.players) {
    markDmReady(game, player.id);
  }
}

function startReadyGame(game) {
  readyAll(game);
  prepareGameStart(game, game.hostId);
  startGame(game, game.hostId, generatedGame(game.players.length));
}

function revealForEveryone(game, trait = "profession") {
  for (const player of game.players.filter((candidate) => candidate.alive)) {
    revealTrait(game, player.id, trait);
  }
}

// Birinchi (tanishuv) raundni o'tkazadi — unda ovoz berilmaydi.
function skipIntroRound(game) {
  revealForEveryone(game, "profession");
}

test("creates a lobby and transfers host when the host leaves", () => {
  const game = lobby();
  leaveGame(game, 1);

  assert.equal(game.hostId, 2);
  assert.equal(game.players.length, 3);
  assert.throws(() => leaveGame(game, 99), GameError);
});

test("closes joining after two minutes", () => {
  const game = createGame({
    chatId: -100,
    title: "Sinov guruhi",
    host: user(1),
    now: 1_000
  });

  assert.equal(game.lobbyEndsAt, 1_000 + DEFAULT_JOIN_MS);
  joinGame(game, user(2), game.lobbyEndsAt - 1);
  assert.equal(closeLobbyJoining(game, game.lobbyEndsAt - 1), false);
  assert.equal(closeLobbyJoining(game, game.lobbyEndsAt), true);
  assert.throws(() => joinGame(game, user(3), game.lobbyEndsAt), /vaqti tugadi/);
});

test("extends lobby joining time", () => {
  const game = createGame({
    chatId: -100,
    title: "Sinov guruhi",
    host: user(1),
    now: 1_000
  });

  const endsAt = extendLobbyJoining(game, 60_000, 30_000);

  assert.equal(endsAt, 1_000 + DEFAULT_JOIN_MS + 60_000);
  assert.equal(game.joiningClosed, false);
});

test("allows only the host to authorize game deletion", () => {
  const game = lobby();
  assert.throws(() => authorizeGameDeletion(game, 2), /boshlovchi/);
  assert.doesNotThrow(() => authorizeGameDeletion(game, 1));
});

test("requires four DM-ready players before generation", () => {
  const game = lobby();
  assert.throws(() => prepareGameStart(game, 2), /boshlovchi/);
  assert.throws(() => prepareGameStart(game, 1), /shaxsiy chatda/);

  readyAll(game);
  const capacity = prepareGameStart(game, 1);
  assert.equal(capacity, BUNKER_CAPACITY);
  assert.equal(game.starting, true);
});

test("locks and unlocks the lobby during generation", () => {
  const game = lobby();
  readyAll(game);
  prepareGameStart(game, 1);

  assert.throws(() => joinGame(game, user(5)), /Qo'shilish yopiq/);
  assert.throws(() => leaveGame(game, 4), /Kuting/);

  cancelGameStart(game);
  joinGame(game, user(5));
  assert.equal(game.players.length, 5);
});

test("starts only with a complete generated game", () => {
  const game = lobby();
  readyAll(game);
  prepareGameStart(game, 1);
  assert.throws(() => startGame(game, 1, null), /To'liq o'yin/);

  startGame(game, 1, generatedGame(4));
  assert.equal(game.state, "reveal");
  assert.equal(game.round, 1);
  assert.equal(game.capacity, BUNKER_CAPACITY);
  assert.equal(game.catastrophe.name, "Yangi falokat");
  assert.ok(game.players.every((player) => TRAIT_KEYS.every((key) => player.character[key])));
});

test("runs reveal, vote, elimination, and winner lifecycle", () => {
  const game = lobby();
  startReadyGame(game);

  revealTrait(game, 1, "profession");
  assert.throws(() => revealTrait(game, 1, "biology"), /allaqachon ochgansiz/);
  for (const id of [2, 3, 4]) {
    revealTrait(game, id, "profession");
  }
  // Birinchi raund tanishuv raundi: ovoz berilmaydi, darhol 2-raund boshlanadi
  assert.equal(game.state, "reveal");
  assert.equal(game.round, 2);

  revealForEveryone(game, "biology");
  assert.equal(game.state, "voting");

  castVote(game, 1, 4);
  castVote(game, 2, 4);
  castVote(game, 3, 4);
  assert.equal(castVote(game, 4, 1).complete, true);

  const firstResult = closeVoting(game);
  assert.equal(firstResult.eliminated.id, 4);
  assert.equal(game.state, "reveal");
  assert.equal(game.round, 3);

  revealForEveryone(game, "hobby");
  castVote(game, 1, 3);
  castVote(game, 2, 3);
  castVote(game, 3, 1);
  const finalResult = closeVoting(game);

  assert.equal(finalResult.eliminated.id, 3);
  assert.equal(finalResult.finished, true);
  assert.deepEqual(
    finalResult.winners.map((player) => player.id),
    [1, 2]
  );
  assert.equal(game.state, "finished");
});

test("allows the host to start and close voting early", () => {
  const game = lobby();
  startReadyGame(game);

  assert.throws(() => beginVoting(game, 2), /boshlovchi/);
  assert.throws(() => beginVoting(game, 1), /tanishuv raundi/);
  skipIntroRound(game);
  beginVoting(game, 1, 120_000, 1_000);
  assert.equal(game.votingEndsAt, 121_000);
  castVote(game, 1, 2);
  const result = closeVoting(game, 1, true);

  assert.equal(result.eliminated.id, 2);
  assert.equal(game.round, 3);
});

test("automatic voting uses a one-minute timer", () => {
  const game = lobby();
  startReadyGame(game);
  for (const id of [1, 2, 3, 4]) {
    revealTrait(game, id, "profession", 5_000);
  }
  for (const id of [1, 2, 3]) {
    revealTrait(game, id, "biology", 5_000);
  }
  revealTrait(game, 4, "biology", 5_000);

  assert.equal(game.state, "voting");
  assert.equal(game.votingEndsAt, 5_000 + DEFAULT_VOTING_MS);
  closeVoting(game, game.hostId, true);
  assert.equal(game.votingEndsAt, null);
});

test("always uses two bunker seats for larger games", () => {
  const game = lobby(8);
  startReadyGame(game);
  assert.equal(game.capacity, 2);
});

test("a tied vote excludes nobody", () => {
  const game = lobby();
  startReadyGame(game);
  skipIntroRound(game);
  beginVoting(game, 1);

  castVote(game, 1, 2);
  castVote(game, 2, 1);
  castVote(game, 3, 4);
  castVote(game, 4, 3);
  const result = closeVoting(game);

  assert.equal(result.tie, true);
  assert.equal(result.eliminated, null);
  assert.equal(game.players.filter((player) => player.alive).length, 4);
});

test("lets a player abstain without counting toward any target", () => {
  const game = lobby();
  startReadyGame(game);
  skipIntroRound(game);
  beginVoting(game, 1);

  const abstain = castVote(game, 1, 0);
  assert.equal(abstain.abstain, true);
  assert.equal(abstain.target, null);

  castVote(game, 2, 3);
  castVote(game, 3, 2);
  const last = castVote(game, 4, 3);
  assert.equal(last.complete, true);

  const result = closeVoting(game);
  assert.equal(result.counts[0], undefined);
  assert.equal(result.eliminated.id, 3);
});

test("lets a player change vote but prevents repeating the same vote", () => {
  const game = lobby();
  startReadyGame(game);
  skipIntroRound(game);
  beginVoting(game, 1);

  castVote(game, 1, 2);
  assert.throws(() => castVote(game, 1, 2), /allaqachon ovoz/);
  castVote(game, 1, 3);
  assert.equal(game.votes["1"], 3);

  castVote(game, 2, 0);
  assert.throws(() => castVote(game, 2, 0), /allaqachon hech kim/);
  castVote(game, 2, 3);
  assert.equal(game.votes["2"], 3);
});

test("eliminates nobody when everyone abstains", () => {
  const game = lobby();
  startReadyGame(game);
  skipIntroRound(game);
  beginVoting(game, 1);

  for (const id of [1, 2, 3, 4]) {
    castVote(game, id, 0);
  }
  const result = closeVoting(game);

  assert.equal(result.eliminated, null);
  assert.equal(result.tie, false);
  assert.equal(game.players.filter((player) => player.alive).length, 4);
});

test("prevents self-votes and excluded players from voting", () => {
  const game = lobby(5);
  startReadyGame(game);
  skipIntroRound(game);
  beginVoting(game, 1);

  assert.throws(() => castVote(game, 1, 1), /O'zingizga/);
  for (const id of [1, 2, 3, 4]) {
    castVote(game, id, 5);
  }
  castVote(game, 5, 1);
  closeVoting(game);
  beginVoting(game, 1);

  assert.throws(() => castVote(game, 5, 1), /chiqarilgansiz/);
  assert.throws(() => castVote(game, 1, 5), /chiqarilgansiz/);
});

test("moves directly to voting after every trait is public", () => {
  const game = lobby();
  startReadyGame(game);

  revealForEveryone(game, TRAIT_KEYS[0]); // tanishuv raundi, ovoz berilmaydi
  for (const trait of TRAIT_KEYS.slice(1)) {
    revealForEveryone(game, trait);
    castVote(game, 1, 2);
    castVote(game, 2, 1);
    castVote(game, 3, 4);
    castVote(game, 4, 3);
    closeVoting(game);
  }

  assert.equal(game.round, TRAIT_KEYS.length + 1);
  assert.equal(game.state, "voting");
});

test("reveal phase opens with a deadline", () => {
  const game = lobby();
  startReadyGame(game);
  assert.equal(game.state, "reveal");
  assert.ok(game.revealEndsAt > Date.now());
});

test("closeRevealPhase eliminates players who did not reveal in time", () => {
  const game = lobby(5);
  startReadyGame(game);
  revealTrait(game, 1, "profession");
  revealTrait(game, 2, "profession");
  revealTrait(game, 3, "profession");

  const result = closeRevealPhase(game);

  assert.deepEqual(
    result.eliminated.map((player) => player.id),
    [4, 5]
  );
  assert.equal(result.finished, false);
  // Birinchi raunddan keyin ovoz berilmaydi — yangi raund boshlanadi
  assert.equal(game.state, "reveal");
  assert.equal(game.round, 2);
  assert.ok(game.players.find((player) => player.id === 4).alive === false);
});

test("closeRevealPhase finishes the game when too few players remain", () => {
  const game = lobby();
  startReadyGame(game);
  revealTrait(game, 1, "profession");
  revealTrait(game, 2, "profession");

  const result = closeRevealPhase(game);

  assert.equal(result.finished, true);
  assert.deepEqual(
    result.winners.map((player) => player.id),
    [1, 2]
  );
  assert.equal(game.state, "finished");
});

test("closeRevealPhase is a no-op outside the reveal phase", () => {
  const game = lobby();
  startReadyGame(game);
  skipIntroRound(game);
  revealForEveryone(game, "biology");
  assert.equal(game.state, "voting");
  assert.equal(closeRevealPhase(game), null);
});

test("deals one action card to every player on start", () => {
  const game = lobby();
  startReadyGame(game);
  assert.ok(game.players.every((player) => player.cards.length === 1));
  assert.ok(game.players.every((player) => ACTION_CARD_KEYS.includes(player.cards[0])));
});

test("dealActionCards cycles through the action deck before repeating cards", () => {
  const game = lobby();
  startReadyGame(game);
  dealActionCards(game, () => 0);
  const dealt = game.players.map((player) => player.cards[0]);
  assert.equal(new Set(dealt.slice(0, ACTION_CARD_KEYS.length)).size, ACTION_CARD_KEYS.length);
});

test("immunity card ignores votes against the holder", () => {
  const game = lobby();
  startReadyGame(game);
  skipIntroRound(game);
  beginVoting(game, 1);

  const target = game.players.find((player) => player.id === 2);
  target.cards = ["immunity"];
  playActionCard(game, 2, "immunity");

  castVote(game, 1, 2);
  castVote(game, 3, 2);
  castVote(game, 4, 2);
  castVote(game, 2, 0);
  const result = closeVoting(game);

  assert.equal(result.eliminated, null);
  assert.equal(result.counts[2], undefined);
});

test("double-vote card weights a ballot twice", () => {
  const game = lobby();
  startReadyGame(game);
  skipIntroRound(game);
  beginVoting(game, 1);

  const voter = game.players.find((player) => player.id === 1);
  voter.cards = ["double"];
  playActionCard(game, 1, "double");

  castVote(game, 1, 2); // double => 2 ovoz player2'ga
  castVote(game, 3, 2);
  castVote(game, 2, 1);
  castVote(game, 4, 1);
  const result = closeVoting(game);

  assert.equal(result.counts[2], 3);
  assert.equal(result.eliminated.id, 2);
});

test("scan card reveals a hidden trait of the target", () => {
  const game = lobby();
  startReadyGame(game);

  const scanner = game.players.find((player) => player.id === 1);
  scanner.cards = ["scan"];
  const info = playActionCard(game, 1, "scan", 2);

  const target = game.players.find((player) => player.id === 2);
  assert.equal(info.trait, TRAIT_KEYS[0]);
  assert.ok(target.revealed.includes(TRAIT_KEYS[0]));
  assert.equal(info.value, target.character[TRAIT_KEYS[0]]);
});

test("a used card cannot be played again", () => {
  const game = lobby();
  startReadyGame(game);
  skipIntroRound(game);
  beginVoting(game, 1);
  const voter = game.players.find((player) => player.id === 1);
  voter.cards = ["double"];
  playActionCard(game, 1, "double");
  assert.throws(() => playActionCard(game, 1, "double"), /karta yo'q/);
});

test("only the host can change the vote mode", () => {
  const game = lobby();
  startReadyGame(game);
  assert.equal(game.anonymousVotes, true);
  setVoteMode(game, game.hostId, false);
  assert.equal(game.anonymousVotes, false);
  assert.throws(() => setVoteMode(game, 2, true), /boshlovchi/);
});

test("closeVoting returns ballots for open voting", () => {
  const game = lobby();
  startReadyGame(game);
  skipIntroRound(game);
  beginVoting(game, 1);
  castVote(game, 1, 2);
  castVote(game, 2, 1);
  castVote(game, 3, 2);
  castVote(game, 4, 2);
  const result = closeVoting(game);
  assert.equal(result.ballots.length, 4);
  assert.ok(result.ballots.some((ballot) => ballot.voterId === 1 && ballot.targetId === 2));
});

test("gameStatsDeltas reports wins and eliminations", () => {
  const game = lobby();
  startReadyGame(game);

  skipIntroRound(game);
  revealForEveryone(game, "biology");
  castVote(game, 1, 4);
  castVote(game, 2, 4);
  castVote(game, 3, 4);
  castVote(game, 4, 1);
  closeVoting(game);

  revealForEveryone(game, "hobby");
  castVote(game, 1, 3);
  castVote(game, 2, 3);
  castVote(game, 3, 1);
  const final = closeVoting(game);

  assert.equal(final.finished, true);
  const deltas = gameStatsDeltas(game);
  assert.equal(deltas.length, 4);
  assert.equal(deltas.reduce((sum, delta) => sum + delta.wins, 0), 2);
  assert.equal(deltas.reduce((sum, delta) => sum + delta.eliminations, 0), 2);
});
