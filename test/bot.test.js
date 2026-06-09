import assert from "node:assert/strict";
import test from "node:test";
import { hostOrAdminActorId } from "../src/bot/auth.js";
import { gameChatIdFromPayload, joinLobbyFromPayload } from "../src/bot.js";
import { createGame } from "../src/game.js";

test("parses game deep-link payload used by the join button", () => {
  assert.equal(gameChatIdFromPayload("game_-1003914041996"), "-1003914041996");
  assert.equal(gameChatIdFromPayload("game_123"), "123");
  assert.equal(gameChatIdFromPayload("wrong_-100"), null);
  assert.equal(gameChatIdFromPayload(""), null);
});

test("joins and readies a player from the lobby deep link", () => {
  const game = createGame({
    chatId: -100,
    title: "Guruh",
    host: { id: 1, name: "Boshlovchi" }
  });
  const store = { get: (chatId) => (String(chatId) === "-100" ? game : null) };

  const joined = joinLobbyFromPayload(store, "game_-100", { id: 2, name: "O'yinchi" });

  assert.equal(joined.player.id, 2);
  assert.equal(joined.player.dmReady, true);
  assert.equal(game.players.length, 2);
});

test("allows group admins to act with host privileges", async () => {
  const game = createGame({
    chatId: -100,
    title: "Guruh",
    host: { id: 1, name: "Boshlovchi" }
  });
  const ctx = {
    chat: { id: -100 },
    from: { id: 2 },
    telegram: {
      getChatMember: async () => ({ status: "administrator" })
    }
  };

  assert.equal(await hostOrAdminActorId(ctx, game), 1);
});

test("rejects regular members from host-only commands", async () => {
  const game = createGame({
    chatId: -100,
    title: "Guruh",
    host: { id: 1, name: "Boshlovchi" }
  });
  const ctx = {
    chat: { id: -100 },
    from: { id: 2 },
    telegram: {
      getChatMember: async () => ({ status: "member" })
    }
  };

  await assert.rejects(() => hostOrAdminActorId(ctx, game), /boshlovchi yoki guruh administratori/);
});
