import assert from "node:assert/strict";
import test from "node:test";
import { DeepSeekGameGenerator, validateGeneratedGame } from "../src/character-generator.js";
import { TRAIT_KEYS } from "../src/game.js";
import { selectTraitDecks } from "../src/trait-pools.js";

function character(number) {
  return Object.fromEntries(TRAIT_KEYS.map((key) => [key, `${key}: ${number}-variant`]));
}

function generated(count = 2) {
  return {
    catastrophe: {
      name: "Yangi falokat",
      description: "Yer yuzasida yangi xavfli falokat yuz berdi."
    },
    bunker: "Resurslari cheklangan yangi yerosti bunkeri.",
    characters: Array.from({ length: count }, (_, index) => character(index + 1))
  };
}

test("validates a complete game", () => {
  const game = validateGeneratedGame(generated(), 2);
  assert.equal(game.characters.length, 2);
  assert.deepEqual(Object.keys(game.characters[0]), TRAIT_KEYS);
});

test("generates an epilogue from survivors", async () => {
  const requests = [];
  const generator = new DeepSeekGameGenerator({
    apiKey: "test-key",
    fetchImpl: async (url, options) => {
      requests.push(JSON.parse(options.body));
      return {
        ok: true,
        json: async () => ({ choices: [{ message: { content: "Ular omon qolishdi." } }] })
      };
    }
  });

  const epilogue = await generator.generateEpilogue({
    catastrophe: { name: "Qurg'oqchilik", description: "Suv tugadi." },
    bunker: "Yerosti bunkeri",
    survivors: [{ name: "Ali", character: Object.fromEntries(TRAIT_KEYS.map((key) => [key, "x"])) }]
  });

  assert.equal(epilogue, "Ular omon qolishdi.");
  assert.match(requests[0].messages[1].content, /qisqa yakun/i);
});

test("rejects malformed, duplicate, and empty games", () => {
  assert.throws(() => validateGeneratedGame(generated(1), 2), /Aynan 2/);
  assert.throws(
    () => validateGeneratedGame({ ...generated(), characters: [character(1), character(1)] }, 2),
    /noyob/
  );
  assert.throws(
    () =>
      validateGeneratedGame(
        {
          ...generated(),
          characters: [
            { ...character(1), profession: "shifokor" },
            { ...character(2), profession: "doktor" }
          ]
        },
        2
      ),
    /profession/
  );
  assert.throws(
    () =>
      validateGeneratedGame(
        {
          ...generated(),
          characters: [
            { ...character(1), hobby: "shaxmat" },
            { ...character(2), hobby: "shaxmat" }
          ]
        },
        2
      ),
    /hobby/
  );
  assert.throws(
    () => validateGeneratedGame({ ...generated(1), bunker: "" }, 1),
    /to'ldirilishi kerak/
  );
});

test("selects unique local trait decks for every trait", () => {
  const decks = selectTraitDecks(20, () => 0.42);

  for (const key of TRAIT_KEYS) {
    assert.equal(decks[key].length, 20);
    assert.equal(new Set(decks[key]).size, 20);
  }
});

test("requests a fresh game from DeepSeek with Uzbek as default", async () => {
  const requests = [];
  const generator = new DeepSeekGameGenerator({
    apiKey: "test-key",
    fetchImpl: async (url, options) => {
      requests.push({ url, options, body: JSON.parse(options.body) });
      return {
        ok: true,
        json: async () => ({
          choices: [{ message: { content: JSON.stringify(generated(1)) } }]
        })
      };
    }
  });

  const game = await generator.generate(1);
  await generator.generate(1);
  const [request, secondRequest] = requests;

  assert.equal(request.url, "https://api.deepseek.com/chat/completions");
  assert.equal(request.body.model, "deepseek-v4-flash");
  assert.deepEqual(request.body.response_format, { type: "json_object" });
  assert.match(request.body.messages[1].content, /Odatiy holatda.*o'zbek tilida/);
  assert.match(request.body.messages[1].content, /trait deck majburiy/);
  assert.notEqual(request.body.messages[1].content, secondRequest.body.messages[1].content);
  assert.equal(request.options.headers.Authorization, "Bearer test-key");
  assert.equal(game.characters.length, 1);
});
