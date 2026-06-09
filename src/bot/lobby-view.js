import { formatLobby } from "../format.js";
import { HTML } from "./constants.js";
import { lobbyKeyboard } from "./keyboards.js";

function lobbyOptions(game, username) {
  if (game.joiningClosed || Date.now() >= game.lobbyEndsAt) {
    return { ...HTML, reply_markup: { inline_keyboard: [] } };
  }
  return { ...HTML, ...lobbyKeyboard(username, game.chatId) };
}

export async function refreshLobby(telegram, game, username) {
  const text = formatLobby(game);
  const options = lobbyOptions(game, username);

  if (game.lobbyMessageId) {
    try {
      await telegram.editMessageText(game.chatId, game.lobbyMessageId, undefined, text, options);
      return;
    } catch (error) {
      const description = error?.description ?? error?.response?.description ?? "";
      if (description.includes("message is not modified")) return;
    }
  }

  const message = await telegram.sendMessage(game.chatId, text, options);
  game.lobbyMessageId = message.message_id;
}

export async function refreshLobbySafely(telegram, game, username) {
  try {
    await refreshLobby(telegram, game, username);
  } catch (error) {
    console.error("Qabul kartasini yangilab bo'lmadi:", error);
  }
}
