import assert from "node:assert/strict";
import test from "node:test";
import { createGame } from "../src/game.js";
import { MongoGameStore } from "../src/mongo-store.js";

// These tests need a real MongoDB. Provide one via TEST_MONGODB_URI, e.g.
//   docker run -d -p 27017:27017 mongo:7
//   TEST_MONGODB_URI=mongodb://localhost:27017/bunker-test npm test
const connectionString = process.env.TEST_MONGODB_URI;
const describe = connectionString ? test : test.skip;

describe("persists, reloads, and deletes games in MongoDB", async () => {
  const store = new MongoGameStore(connectionString);
  await store.load();
  store.allGames().forEach((game) => store.delete(game.chatId));
  await store.save();

  store.set(createGame({ chatId: -100, title: "Mongo group", host: { id: 1, name: "Host" } }));
  await store.save();

  const reloaded = new MongoGameStore(connectionString);
  await reloaded.load();
  assert.equal(reloaded.get(-100).title, "Mongo group");
  assert.equal(reloaded.get(-100).capacity, 2);
  assert.equal(reloaded.gamesForUser(1).length, 1);

  await reloaded.recordStats([
    { userId: 1, name: "Host", games: 1, wins: 1, eliminations: 0 }
  ]);
  assert.equal(reloaded.getStats(1).wins, 1);

  reloaded.delete(-100);
  await reloaded.save();

  const afterDelete = new MongoGameStore(connectionString);
  await afterDelete.load();
  assert.equal(afterDelete.get(-100), null);

  await store.close();
  await reloaded.close();
  await afterDelete.close();
});
