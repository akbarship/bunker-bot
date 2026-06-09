export const TRAIT_LABELS = {
  profession: "Kasb",
  biology: "Biologiya",
  hobby: "Hobbi",
  baggage: "Yuk",
  fact: "Maxsus fakt",
  psychology: "Psixologiya"
};

export const TRAIT_KEYS = Object.keys(TRAIT_LABELS);
export const BUNKER_CAPACITY = 2;
export const DEFAULT_JOIN_MS = 120_000;
export const DEFAULT_VOTING_MS = 60_000;
export const DEFAULT_REVEAL_MS = 120_000;
export const ABSTAIN = 0;

// Maxsus harakat kartalari. Har bir o'yinchi o'yin boshida bittadan oladi.
export const ACTION_CARDS = {
  scan: {
    label: "Skaner",
    needsTarget: true,
    desc: "Tanlangan o'yinchining bitta yashirin xususiyatini hammaga ochib beradi."
  },
  immunity: {
    label: "Bron",
    needsTarget: false,
    desc: "Shu ovoz bosqichida sizga qarshi ovozlar hisoblanmaydi."
  },
  double: {
    label: "Ikki ovoz",
    needsTarget: false,
    desc: "Shu ovoz bosqichida sizning ovozingiz ikki baravar sanaladi."
  }
};

export const ACTION_CARD_KEYS = Object.keys(ACTION_CARDS);

export class GameError extends Error {
  constructor(message, code = "GAME_ERROR") {
    super(message);
    this.name = "GameError";
    this.code = code;
  }
}

function getPlayer(game, userId) {
  return game.players.find((player) => player.id === Number(userId));
}

function requirePlayer(game, userId) {
  const player = getPlayer(game, userId);
  if (!player) {
    throw new GameError("Siz bu o'yinda qatnashmayapsiz.", "NOT_PLAYER");
  }
  return player;
}

function requireAlivePlayer(game, userId) {
  const player = requirePlayer(game, userId);
  if (!player.alive) {
    throw new GameError("Siz bunkerdan chiqarilgansiz.", "NOT_ALIVE");
  }
  return player;
}

function requireHost(game, userId) {
  if (game.hostId !== Number(userId)) {
    throw new GameError("Buni faqat boshlovchi bajara oladi.", "NOT_HOST");
  }
}

function alivePlayersHaveRevealed(game) {
  return alivePlayers(game).every(
    (player) =>
      player.lastRevealRound === game.round ||
      TRAIT_KEYS.every((key) => player.revealed.includes(key))
  );
}

function allTraitsArePublic(game) {
  return alivePlayers(game).every((player) =>
    TRAIT_KEYS.every((key) => player.revealed.includes(key))
  );
}

function newPlayer(user) {
  return {
    id: Number(user.id),
    name: user.name,
    username: user.username ?? null,
    dmReady: false,
    alive: true,
    character: null,
    revealed: [],
    lastRevealRound: 0,
    cards: [],
    immuneRound: 0,
    doubleVoteRound: 0
  };
}

// Har bir o'yinchiga bittadan tasodifiy harakat kartasi tarqatadi.
export function dealActionCards(game, rng = Math.random) {
  let deck = [];
  for (const player of game.players) {
    if (deck.length === 0) {
      deck = shuffle([...ACTION_CARD_KEYS], rng);
    }
    const key = deck.pop();
    player.cards = [key];
  }
}

function shuffle(values, rng = Math.random) {
  for (let index = values.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(rng() * (index + 1));
    [values[index], values[swapIndex]] = [values[swapIndex], values[index]];
  }
  return values;
}

export function createGame({ chatId, title, host, now = Date.now() }) {
  return {
    chatId: String(chatId),
    title,
    hostId: Number(host.id),
    state: "lobby",
    starting: false,
    joiningClosed: false,
    lobbyEndsAt: now + DEFAULT_JOIN_MS,
    lobbyMessageId: null,
    pinnedMessageId: null,
    createdAt: new Date().toISOString(),
    capacity: null,
    catastrophe: null,
    bunker: null,
    round: 0,
    votes: {},
    votingEndsAt: null,
    revealEndsAt: null,
    anonymousVotes: true,
    players: [newPlayer(host)]
  };
}

export function joinGame(game, user, now = Date.now()) {
  if (game.state !== "lobby") {
    throw new GameError("O'yin allaqachon boshlangan.", "NOT_LOBBY");
  }
  if (game.starting) {
    throw new GameError("Qahramonlar yaratilmoqda. Qo'shilish yopiq.", "GAME_STARTING");
  }
  if (game.joiningClosed || now >= game.lobbyEndsAt) {
    game.joiningClosed = true;
    throw new GameError("Qo'shilish vaqti tugadi.", "JOINING_CLOSED");
  }
  const existing = getPlayer(game, user.id);
  if (existing) {
    existing.name = user.name;
    existing.username = user.username ?? null;
    return existing;
  }
  if (game.players.length >= 20) {
    throw new GameError("O'yinda maksimal 20 ta ishtirokchi bo'lishi mumkin.", "GAME_FULL");
  }
  const player = newPlayer(user);
  game.players.push(player);
  return player;
}

export function leaveGame(game, userId) {
  if (game.state !== "lobby") {
    throw new GameError("O'yin boshlanganidan keyin chiqib bo'lmaydi.", "NOT_LOBBY");
  }
  if (game.starting) {
    throw new GameError("Qahramonlar yaratilmoqda. Kuting.", "GAME_STARTING");
  }
  const player = requirePlayer(game, userId);
  game.players = game.players.filter((candidate) => candidate.id !== player.id);
  if (player.id === game.hostId && game.players.length > 0) {
    game.hostId = game.players[0].id;
  }
  return player;
}

export function markDmReady(game, userId) {
  const player = requirePlayer(game, userId);
  player.dmReady = true;
  return player;
}

export function validateGameStart(game, userId) {
  requireHost(game, userId);
  if (game.state !== "lobby") {
    throw new GameError("O'yin allaqachon boshlangan.", "NOT_LOBBY");
  }
  if (game.starting) {
    throw new GameError("Qahramonlar yaratilmoqda.", "GAME_STARTING");
  }
  if (game.players.length < 4) {
    throw new GameError("O'yin uchun kamida 4 ta ishtirokchi kerak.", "TOO_FEW_PLAYERS");
  }
  const notReady = game.players.filter((player) => !player.dmReady);
  if (notReady.length > 0) {
    throw new GameError(
      `Avval botni shaxsiy chatda ochishi kerak: ${notReady.map((player) => player.name).join(", ")}`,
      "DM_NOT_READY"
    );
  }
}

export function prepareGameStart(game, userId) {
  validateGameStart(game, userId);
  game.starting = true;
  game.joiningClosed = true;
  game.capacity = BUNKER_CAPACITY;
  return game.capacity;
}

export function cancelGameStart(game, now = Date.now()) {
  if (game.state === "lobby") {
    game.starting = false;
    game.joiningClosed = now >= game.lobbyEndsAt;
  }
}

export function closeLobbyJoining(game, now = Date.now()) {
  if (game.state !== "lobby" || game.starting || now < game.lobbyEndsAt) {
    return false;
  }
  game.joiningClosed = true;
  return true;
}

export function extendLobbyJoining(game, durationMs = DEFAULT_JOIN_MS, now = Date.now()) {
  if (game.state !== "lobby") {
    throw new GameError("Qabul vaqti faqat lobby bosqichida uzaytiriladi.", "NOT_LOBBY");
  }
  if (game.starting) {
    throw new GameError("Qahramonlar yaratilmoqda. Qabul vaqtini uzaytirib bo'lmaydi.", "GAME_STARTING");
  }
  game.joiningClosed = false;
  game.lobbyEndsAt = Math.max(now, game.lobbyEndsAt ?? now) + durationMs;
  return game.lobbyEndsAt;
}

export function startGame(game, userId, generated) {
  requireHost(game, userId);
  if (game.state !== "lobby" || !game.starting) {
    throw new GameError("Avval qahramonlarni yaratishni boshlang.", "NOT_STARTING");
  }
  if (
    !generated?.catastrophe ||
    !generated?.bunker ||
    !Array.isArray(generated.characters) ||
    generated.characters.length !== game.players.length
  ) {
    throw new GameError("To'liq o'yin yaratilmadi.", "INVALID_GENERATION");
  }

  game.catastrophe = generated.catastrophe;
  game.bunker = generated.bunker;
  game.capacity = BUNKER_CAPACITY;
  game.players.forEach((player, index) => {
    player.character = generated.characters[index];
    player.alive = true;
    player.revealed = [];
    player.lastRevealRound = 0;
    player.immuneRound = 0;
    player.doubleVoteRound = 0;
  });
  dealActionCards(game);
  game.round = 1;
  game.votes = {};
  game.votingEndsAt = null;
  game.starting = false;
  openReveal(game);
  return game;
}

function openVoting(game, durationMs = DEFAULT_VOTING_MS, now = Date.now()) {
  game.state = "voting";
  game.votes = {};
  game.votingEndsAt = now + durationMs;
  game.revealEndsAt = null;
}

function openReveal(game, now = Date.now()) {
  game.state = "reveal";
  game.votingEndsAt = null;
  game.revealEndsAt = now + DEFAULT_REVEAL_MS;
}

// Xususiyat ochish bosqichidan keyingi bosqichni tanlaydi. Birinchi raund
// tanishuv raundi: ovoz berilmaydi, darhol ikkinchi raund boshlanadi.
function advanceAfterReveal(game, now = Date.now()) {
  if (game.round === 1) {
    game.round += 1;
    openReveal(game, now);
    return false;
  }
  openVoting(game, DEFAULT_VOTING_MS, now);
  return true;
}

export function revealTrait(game, userId, trait, now = Date.now()) {
  if (game.state !== "reveal") {
    throw new GameError("Hozir xususiyatlarni ochib bo'lmaydi.", "NOT_REVEAL_PHASE");
  }
  if (!TRAIT_KEYS.includes(trait)) {
    throw new GameError("Noma'lum xususiyat.", "UNKNOWN_TRAIT");
  }
  const player = requireAlivePlayer(game, userId);
  if (player.lastRevealRound === game.round) {
    throw new GameError("Bu raundda xususiyatni allaqachon ochgansiz.", "ALREADY_REVEALED");
  }
  if (player.revealed.includes(trait)) {
    throw new GameError("Bu xususiyat allaqachon ochilgan.", "TRAIT_REVEALED");
  }

  player.revealed.push(trait);
  player.lastRevealRound = game.round;
  let votingStarted = false;
  let roundAdvanced = false;
  if (alivePlayersHaveRevealed(game)) {
    votingStarted = advanceAfterReveal(game, now);
    roundAdvanced = !votingStarted;
  }
  return { player, trait, value: player.character[trait], votingStarted, roundAdvanced };
}

export function beginVoting(game, userId, durationMs = DEFAULT_VOTING_MS, now = Date.now()) {
  requireHost(game, userId);
  if (game.state !== "reveal") {
    throw new GameError("Hozir ovoz berishni boshlab bo'lmaydi.", "NOT_REVEAL_PHASE");
  }
  if (game.round === 1) {
    throw new GameError(
      "Birinchi raund tanishuv raundi — ovoz berish ikkinchi raunddan boshlanadi.",
      "FIRST_ROUND_NO_VOTE"
    );
  }
  openVoting(game, durationMs, now);
}

export function setVoteMode(game, userId, anonymous) {
  requireHost(game, userId);
  game.anonymousVotes = Boolean(anonymous);
  return game.anonymousVotes;
}

// Harakat kartasini ishlatadi. scan ochiq xususiyat ochadi, immunity/double
// joriy ovoz bosqichiga ta'sir qiladi.
export function playActionCard(game, userId, cardType, targetId = null) {
  if (game.state !== "reveal" && game.state !== "voting") {
    throw new GameError("Hozir karta ishlatib bo'lmaydi.", "NOT_PLAYABLE");
  }
  const card = ACTION_CARDS[cardType];
  if (!card) {
    throw new GameError("Noma'lum karta.", "UNKNOWN_CARD");
  }
  const player = requireAlivePlayer(game, userId);
  if (!player.cards.includes(cardType)) {
    throw new GameError("Sizda bunday karta yo'q.", "NO_CARD");
  }
  if ((cardType === "immunity" || cardType === "double") && game.state !== "voting") {
    throw new GameError("Bu kartani faqat ovoz bosqichida ishlating.", "VOTING_ONLY");
  }

  let info = { card: cardType };
  if (cardType === "scan") {
    const target = requireAlivePlayer(game, targetId);
    if (target.id === player.id) {
      throw new GameError("O'zingizni skaner qila olmaysiz.", "SELF_SCAN");
    }
    const hidden = TRAIT_KEYS.filter((key) => !target.revealed.includes(key));
    if (hidden.length === 0) {
      throw new GameError("Bu o'yinchining barcha xususiyatlari ochiq.", "ALL_REVEALED");
    }
    const trait = hidden[0];
    target.revealed.push(trait);
    info = { card: cardType, target, trait, value: target.character[trait] };
  } else if (cardType === "immunity") {
    player.immuneRound = game.round;
    info = { card: cardType };
  } else if (cardType === "double") {
    player.doubleVoteRound = game.round;
    info = { card: cardType };
  }

  player.cards = player.cards.filter((key) => key !== cardType);
  return { player, ...info };
}

export function castVote(game, voterId, targetId) {
  if (game.state !== "voting") {
    throw new GameError("Hozir ovoz berish ketmayapti.", "NOT_VOTING");
  }
  const voter = requireAlivePlayer(game, voterId);
  const previousVote = game.votes[String(voter.id)];
  if (targetId === ABSTAIN) {
    if (previousVote === ABSTAIN) {
      throw new GameError("Siz allaqachon hech kimga ovoz bermaslikni tanlagansiz.", "SAME_VOTE");
    }
    game.votes[String(voter.id)] = ABSTAIN;
    return {
      voter,
      target: null,
      abstain: true,
      complete: Object.keys(game.votes).length === alivePlayers(game).length
    };
  }
  const target = requireAlivePlayer(game, targetId);
  if (voter.id === target.id) {
    throw new GameError("O'zingizga ovoz bera olmaysiz.", "SELF_VOTE");
  }
  if (previousVote === target.id) {
    throw new GameError("Siz bu o'yinchiga allaqachon ovoz bergansiz.", "SAME_VOTE");
  }
  game.votes[String(voter.id)] = target.id;
  return {
    voter,
    target,
    abstain: false,
    complete: Object.keys(game.votes).length === alivePlayers(game).length
  };
}

export function closeVoting(game, userId = null, force = false) {
  if (game.state !== "voting") {
    throw new GameError("Hozir ovoz berish ketmayapti.", "NOT_VOTING");
  }
  if (force) {
    requireHost(game, userId);
  }

  const ballots = Object.entries(game.votes).map(([voterId, targetId]) => ({
    voterId: Number(voterId),
    targetId
  }));

  const counts = {};
  for (const { voterId, targetId } of ballots) {
    if (targetId === ABSTAIN) continue;
    const target = getPlayer(game, targetId);
    if (target?.immuneRound === game.round) continue; // bron: kelgan ovozlar hisobga olinmaydi
    const voter = getPlayer(game, voterId);
    const weight = voter?.doubleVoteRound === game.round ? 2 : 1;
    counts[targetId] = (counts[targetId] ?? 0) + weight;
  }
  const highest = Math.max(0, ...Object.values(counts));
  const leaders = Object.entries(counts)
    .filter(([, count]) => count === highest)
    .map(([targetId]) => Number(targetId));

  let eliminated = null;
  if (highest > 0 && leaders.length === 1) {
    eliminated = requireAlivePlayer(game, leaders[0]);
    eliminated.alive = false;
  }

  const survivors = alivePlayers(game);
  const finished = survivors.length <= game.capacity;
  if (finished) {
    game.state = "finished";
    game.votingEndsAt = null;
  } else {
    game.round += 1;
    game.votes = {};
    if (allTraitsArePublic(game)) {
      openVoting(game);
    } else {
      openReveal(game);
    }
  }

  return {
    eliminated,
    tie: leaders.length > 1,
    counts,
    ballots,
    finished,
    winners: finished ? survivors : []
  };
}

// Xususiyat ochish vaqti tugaganda chaqiriladi: bu raundda xususiyat
// ochmagan (va hali yashirin xususiyati bor) o'yinchilar chiqariladi,
// qolganlar ovoz berishga o'tadi.
export function closeRevealPhase(game, now = Date.now()) {
  if (game.state !== "reveal") {
    return null;
  }
  const eliminated = alivePlayers(game).filter(
    (player) =>
      player.lastRevealRound !== game.round &&
      !TRAIT_KEYS.every((key) => player.revealed.includes(key))
  );
  for (const player of eliminated) {
    player.alive = false;
  }

  const survivors = alivePlayers(game);
  const finished = survivors.length <= game.capacity;
  if (finished) {
    game.state = "finished";
    game.votingEndsAt = null;
    game.revealEndsAt = null;
  } else {
    advanceAfterReveal(game, now);
  }
  return { eliminated, finished, winners: finished ? survivors : [] };
}

// O'yin tugaganda har bir ishtirokchi uchun statistika o'zgarishini qaytaradi.
export function gameStatsDeltas(game) {
  return game.players.map((player) => ({
    userId: player.id,
    name: player.name,
    games: 1,
    wins: player.alive ? 1 : 0,
    eliminations: player.alive ? 0 : 1
  }));
}

export function stopGame(game, userId) {
  requireHost(game, userId);
  game.state = "finished";
  game.votingEndsAt = null;
}

export function authorizeGameDeletion(game, userId) {
  requireHost(game, userId);
}

export function findPlayer(game, userId) {
  return getPlayer(game, userId);
}

export function alivePlayers(game) {
  return game.players.filter((player) => player.alive);
}
