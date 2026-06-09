import { Markup } from "telegraf";
import { ACTION_CARDS, TRAIT_KEYS, TRAIT_LABELS, alivePlayers } from "../game.js";

export function revealKeyboard() {
  return Markup.inlineKeyboard(
    TRAIT_KEYS.map((key) => Markup.button.callback(TRAIT_LABELS[key], `reveal:${key}`)),
    { columns: 2 }
  );
}

export function votingKeyboard(game) {
  return Markup.inlineKeyboard(
    [
      ...alivePlayers(game).map((player) =>
        Markup.button.callback(player.name.slice(0, 28), `vote:${player.id}`)
      ),
      Markup.button.callback("Hech kim", "vote:0")
    ],
    { columns: 2 }
  );
}

export function cardsKeyboard(player) {
  return Markup.inlineKeyboard(
    player.cards.map((key) => Markup.button.callback(ACTION_CARDS[key].label, `card:${key}`)),
    { columns: 2 }
  );
}

export function cardTargetKeyboard(game, cardType, userId) {
  return Markup.inlineKeyboard(
    alivePlayers(game)
      .filter((player) => player.id !== Number(userId))
      .map((player) => Markup.button.callback(player.name.slice(0, 28), `carduse:${cardType}:${player.id}`)),
    { columns: 2 }
  );
}

export function lobbyKeyboard(username, chatId) {
  return Markup.inlineKeyboard([
    Markup.button.url("Qo'shilish", `https://t.me/${username}?start=game_${chatId}`)
  ]);
}
