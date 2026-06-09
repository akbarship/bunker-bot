import assert from "node:assert/strict";
import test from "node:test";
import { formatLobby } from "../src/format.js";
import { createGame, joinGame } from "../src/game.js";

test("formats a compact lobby and adds joined player names", () => {
  const game = createGame({
    chatId: -100,
    title: "Guruh",
    host: { id: 1, name: "Boshlovchi" },
    now: 1_000
  });

  assert.equal(
    formatLobby(game, 1_000),
    "<b>🏚 Bunker · o'yinchilar: 1/20</b>\n✅ Qo'shilish ochiq\n\n1. <a href=\"tg://user?id=1\">Boshlovchi</a> 👑"
  );

  joinGame(game, { id: 2, name: "Yangi o'yinchi" }, 1_000);
  assert.match(formatLobby(game, 1_000), /Bunker · o'yinchilar: 2\/20/);
  assert.match(formatLobby(game, 1_000), /2\. <a href="tg:\/\/user\?id=2">Yangi o'yinchi<\/a>/);
  assert.doesNotMatch(formatLobby(game, 1_000), /Qo'shilish uchun|kamida 4/);

  game.joiningClosed = true;
  assert.match(formatLobby(game, 1_000), /O'yinchilarni qabul qilish tugadi/);
});
