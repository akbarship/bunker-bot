import { ABSTAIN, ACTION_CARDS, alivePlayers, TRAIT_KEYS, TRAIT_LABELS } from "./game.js";

const STATE_LABELS = {
  lobby: "qabul",
  reveal: "xususiyatlarni ochish",
  voting: "ovoz berish",
  finished: "yakunlangan"
};

export function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function displayName(player) {
  return escapeHtml(player.name);
}

export function mention(player) {
  return `<a href="tg://user?id=${player.id}">${displayName(player)}</a>`;
}

export function formatCharacter(player) {
  const lines = TRAIT_KEYS.map(
    (key) => `${traitIcon(key)} <b>${TRAIT_LABELS[key]}:</b> ${escapeHtml(player.character[key])}`
  );
  return [`<b>🧬 Sizning maxfiy qahramoningiz</b>`, "", ...lines].join("\n");
}

export function formatLobby(game, now = Date.now()) {
  const joiningClosed = game.joiningClosed || now >= game.lobbyEndsAt;
  const timer = joiningClosed
    ? "⛔ O'yinchilarni qabul qilish tugadi"
    : "✅ Qo'shilish ochiq";
  return [
    `<b>🏚 Bunker · o'yinchilar: ${game.players.length}/20</b>`,
    timer,
    "",
    ...game.players.map((player, index) => {
      const host = player.id === game.hostId ? " 👑" : "";
      return `${index + 1}. ${mention(player)}${host}`;
    })
  ].join("\n");
}

export function formatPlayers(game) {
  const lines = game.players.map((player, index) => {
    const host = player.id === game.hostId ? " 👑" : "";
    const status =
      game.state === "lobby"
        ? player.dmReady
          ? "✅ tayyor"
          : "📩 botni ochishi kerak"
        : player.alive
          ? "🟢 o'yinda"
          : "🔴 chiqarilgan";
    return `${index + 1}. ${mention(player)}${host} — ${status}`;
  });
  return [`<b>👥 O'yinchilar: ${game.players.length}/20</b>`, "", ...lines].join("\n");
}

export function formatPublicProfile(player) {
  const lines = TRAIT_KEYS.map((key) => {
    const value = player.revealed.includes(key) ? escapeHtml(player.character[key]) : "🔒 yashirin";
    return `${traitIcon(key)} <b>${TRAIT_LABELS[key]}:</b> ${value}`;
  });
  return [`<b>🪪 ${displayName(player)}</b>`, "", ...lines].join("\n");
}

export function formatStatus(game) {
  if (game.state === "lobby") {
    return formatPlayers(game);
  }
  const survivors = alivePlayers(game);
  return [
    `<b>🎲 Raund ${game.round}</b> — ${STATE_LABELS[game.state] ?? game.state}`,
    `🏚 <b>Bunkerdagi joylar:</b> ${game.capacity}`,
    `🟢 <b>Qolgan o'yinchilar:</b> ${survivors.length}`,
    "",
    ...survivors.map((player) => `• ${mention(player)}`)
  ].join("\n");
}

export function formatVoteCounts(game, counts) {
  if (Object.keys(counts).length === 0) {
    return "Hech kim ovoz bermadi.";
  }
  return Object.entries(counts)
    .sort(([, left], [, right]) => right - left)
    .map(([id, count]) => {
      const player = game.players.find((candidate) => candidate.id === Number(id));
      return `🗳 ${displayName(player)}: <b>${count}</b>`;
    })
    .join("\n");
}

// Ochiq ovoz berishda kim kimga ovoz berganini ko'rsatadi.
export function formatBallots(game, ballots) {
  if (!ballots || ballots.length === 0) {
    return "Hech kim ovoz bermadi.";
  }
  return ballots
    .map(({ voterId, targetId }) => {
      const voter = game.players.find((candidate) => candidate.id === voterId);
      if (targetId === ABSTAIN) {
        return `🗳 ${displayName(voter)} → hech kim`;
      }
      const target = game.players.find((candidate) => candidate.id === Number(targetId));
      return `🗳 ${displayName(voter)} → ${displayName(target)}`;
    })
    .join("\n");
}

// Izg'igandan keyin to'liq qahramon kartasini ko'rsatadi ("vskrytie").
export function formatFullProfile(player) {
  const lines = TRAIT_KEYS.map(
    (key) => `${traitIcon(key)} <b>${TRAIT_LABELS[key]}:</b> ${escapeHtml(player.character[key])}`
  );
  return [`<b>📜 ${displayName(player)} — to'liq karta</b>`, "", ...lines].join("\n");
}

export function formatCards(player) {
  if (!player.cards || player.cards.length === 0) {
    return "Sizda harakat kartalari qolmagan.";
  }
  const lines = player.cards.map((key) => {
    const card = ACTION_CARDS[key];
    return `${cardIcon(key)} <b>${card.label}</b> — ${escapeHtml(card.desc)}`;
  });
  return [
    "<b>🎴 Sizning harakat kartalaringiz</b>",
    "",
    ...lines,
    "",
    "Kartani ishlatish uchun pastdagi tugmani bosing."
  ].join("\n");
}

function achievements(stats) {
  const badges = [];
  if ((stats.wins ?? 0) >= 1) badges.push("🏆 Omon qolgan");
  if ((stats.wins ?? 0) >= 5) badges.push("👑 Afsona");
  if ((stats.games ?? 0) >= 10) badges.push("🎖 Faxriy o'yinchi");
  if ((stats.eliminations ?? 0) >= 5) badges.push("💀 Tez-tez quvilgan");
  return badges;
}

export function formatStats(name, stats) {
  const safe = stats ?? { games: 0, wins: 0, eliminations: 0 };
  const badges = achievements(safe);
  return [
    `<b>📊 ${escapeHtml(name)} statistikasi</b>`,
    "",
    `🎮 O'yinlar: <b>${safe.games ?? 0}</b>`,
    `🏆 G'alabalar: <b>${safe.wins ?? 0}</b>`,
    `🚪 Chiqarilgan: <b>${safe.eliminations ?? 0}</b>`,
    badges.length ? `✨ Yutuqlar: ${badges.join(", ")}` : "✨ Yutuqlar: hali yo'q"
  ].join("\n");
}

export function formatLeaderboard(rows) {
  if (!rows || rows.length === 0) {
    return "📭 Hali statistika yo'q. Birinchi o'yinni o'ynang!";
  }
  const lines = rows.map((row, index) => {
    const medal = ["🥇", "🥈", "🥉"][index] ?? `${index + 1}.`;
    return `${medal} ${escapeHtml(row.name)} — ${row.wins} g'alaba / ${row.games} o'yin`;
  });
  return ["<b>🏆 Eng zo'r omon qolganlar</b>", "", ...lines].join("\n");
}

function traitIcon(key) {
  return {
    profession: "🧰",
    biology: "🧬",
    hobby: "🎯",
    baggage: "🎒",
    fact: "✨",
    psychology: "🧠"
  }[key] ?? "•";
}

function cardIcon(key) {
  return {
    scan: "🛰",
    immunity: "🛡",
    double: "✖️2"
  }[key] ?? "🎴";
}
