import { randomUUID } from "node:crypto";
import { jsonrepair } from "jsonrepair";
import { TRAIT_KEYS } from "./game.js";
import { selectTraitDecks } from "./trait-pools.js";

const MAX_TEXT_LENGTH = 110;

function validText(value, field) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`"${field}" maydoni to'ldirilishi kerak.`);
  }
  return value.trim().slice(0, MAX_TEXT_LENGTH);
}

function validateCharacter(character) {
  if (!character || typeof character !== "object" || Array.isArray(character)) {
    throw new Error("Qahramon obyekt bo'lishi kerak.");
  }
  return Object.fromEntries(
    TRAIT_KEYS.map((key) => [key, validText(character[key], key)])
  );
}

function assertUniqueTraitValues(characters, key) {
  const values = characters.map((character) => normalizeTraitValue(key, character[key]));
  if (new Set(values).size !== values.length) {
    throw new Error(`Barcha qahramonlarda "${key}" maydoni noyob bo'lishi kerak.`);
  }
}

function applyTraitDecks(value, traitDecks) {
  if (!traitDecks) return value;
  return {
    ...value,
    characters: value.characters.map((character, index) => ({
      ...character,
      ...Object.fromEntries(TRAIT_KEYS.map((key) => [key, traitDecks[key][index]]))
    }))
  };
}

function normalizeTraitValue(key, value) {
  const normalized = value.toLowerCase().replace(/\s+/g, " ").trim();
  if (key === "profession" && /\b(shifokor|doktor|doctor|vrach)\b/i.test(normalized)) {
    return "shifokor";
  }
  return normalized;
}

export function validateGeneratedGame(value, count) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("DeepSeek o'yin obyektini qaytarmadi.");
  }
  if (!Array.isArray(value.characters) || value.characters.length !== count) {
    throw new Error(`Aynan ${count} ta qahramon kerak.`);
  }

  const characters = value.characters.map(validateCharacter);
  const fingerprints = new Set(
    characters.map((character) =>
      TRAIT_KEYS.map((key) => character[key].toLowerCase()).join("|")
    )
  );
  if (fingerprints.size !== count) {
    throw new Error("Barcha qahramonlar noyob bo'lishi kerak.");
  }
  for (const key of TRAIT_KEYS) {
    assertUniqueTraitValues(characters, key);
  }

  return {
    catastrophe: {
      name: validText(value.catastrophe?.name, "catastrophe.name"),
      description: validText(value.catastrophe?.description, "catastrophe.description")
    },
    bunker: validText(value.bunker, "bunker"),
    characters
  };
}

export function parseModelJson(text) {
  // Ba'zan model JSONni markdown bloki ichida qaytaradi
  const cleaned = text
    .replace(/^\s*```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    // Model ba'zan buzuq JSON qaytaradi (qochirilmagan qo'shtirnoqlar,
    // xom boshqaruv belgilari va h.k.) - jsonrepair shularni tuzatadi
    return JSON.parse(jsonrepair(cleaned));
  }
}

function generationPrompt(count, traitDecks) {
  const fixedTraits = Array.from({ length: count }, (_, index) =>
    Object.fromEntries(TRAIT_KEYS.map((key) => [key, traitDecks[key][index]]))
  );
  return [
    `${count} nafar o'yinchi uchun yangi "Bunker" o'yinini yarat.`,
    "Odatiy holatda o'yinchilar uchun barcha matnni o'zbek tilida yoz.",
    "Agar o'yin konteksti yoki so'rov boshqa tilni aniq talab qilsa, o'sha tildan foydalanish mumkin.",
    "Har bir yaratishda yangi falokat, yangi bunker va yangi noyob qahramonlar bo'lishi kerak.",
    "Qahramonlar muvozanatli bo'lsin: har birining foydali va bahsli tomonlari bo'lsin, hech kim mukammal yoki foydasiz bo'lmasin.",
    "Hech bir qahramonda kasb takrorlanmasin: masalan bitta shifokor bo'lsa, boshqa qahramonda shifokor yoki doktor bo'lmasin.",
    "Bitta qahramonning maydonlari bir-biriga mos kelishi shart emas: ba'zan kutilmagan yoki qarama-qarshi kombinatsiyalar bo'lsin (masalan, 75 yoshli bokschi, suvdan qo'rqadigan dengizchi, vegetarian qassob).",
    "Juda kam hollarda (taxminan har 20 maydondan bittasida) ozgina qora yumor, so'z o'yini yoki grotesk qo'sh (masalan: \"tobut yasovchi — mijozlari hech qachon shikoyat qilmagan\" yoki yuk sifatida \"o'z haykalchasi\"). Qolgan maydonlar oddiy bo'lsin.",
    "MUHIM: faqat kundalik hayotda ishlatiladigan oddiy, qisqa va keng tarqalgan o'zbek so'zlarini ishlat.",
    "Kam uchraydigan, kitobiy, eskirgan yoki o'zing o'ylab topgan so'zlarni ishlatma. Har bir so'z to'g'ri yozilgan bo'lsin.",
    "Qahramon xususiyatlari: 1-3 ta qisqa so'z. Falokat tavsifi va bunker: bitta qisqa jumla (8 so'zdan oshmasin).",
    "\"biology\" maydoni: yosh + jins + salomatlik holati birga (masalan: \"34 yosh, erkak, sog'lom\" yoki \"19 yosh, ayol, astma bilan\").",
    "Har bir qahramon uchun yosh, jins va salomatlikni har xil va qiziqarli qil: yosh chaqaloqdan keksagacha, jins har xil, salomatlik turli (sog'lom, surunkali kasallik, homilador, nogironlik, ajoyib jismoniy kuch va h.k.).",
    "\"psychology\" maydoni: xarakter + fobiya birga (masalan: \"tinch va sabrli, lekin balandlikdan qo'rqadi\" yoki \"jahldor, yopiq joydan qo'rqadi\").",
    "Quyidagi oldindan aralashtirilgan trait deck majburiy: har bir qahramon aynan shu qiymatlarni ishlatsin, ularni o'zgartirma.",
    JSON.stringify(fixedTraits),
    "Faqat aynan shu tuzilishdagi JSON qaytar:",
    '{"catastrophe":{"name":"...","description":"..."},"bunker":"...","characters":[{"profession":"...","biology":"...","hobby":"...","baggage":"...","fact":"...","psychology":"..."}]}',
    `characters massivida aynan ${count} ta obyekt bo'lishi va har bir obyekt barcha maydonlarni o'z ichiga olishi kerak.`,
    `Ushbu yaratishning noyob identifikatori: ${randomUUID()}`
  ].join("\n");
}

export class DeepSeekGameGenerator {
  constructor({
    apiKey,
    baseUrl = "https://api.deepseek.com",
    model = "deepseek-v4-flash",
    timeoutMs = 90000,
    fetchImpl = globalThis.fetch
  }) {
    this.apiKey = apiKey;
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.model = model;
    this.timeoutMs = timeoutMs;
    this.fetch = fetchImpl;
  }

  get enabled() {
    return Boolean(this.apiKey);
  }

  async generate(count, attempts = 3) {
    if (!this.enabled) {
      throw new Error("DEEPSEEK_API_KEY ko'rsatilmagan.");
    }

    let lastError;
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      try {
        return await this.#requestGame(count);
      } catch (error) {
        lastError = error;
        console.warn(
          `DeepSeek ${attempt}/${attempts}-urinish muvaffaqiyatsiz: ${error.message}`
        );
      }
    }
    throw lastError;
  }

  async #requestGame(count) {
    const traitDecks = selectTraitDecks(count);
    const response = await this.fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: this.model,
        messages: [
          {
            role: "system",
            content:
              "Sen Bunker o'yinining boshlovchisisan. Yangi va muvozanatli o'yinlar yarat, odatiy holatda o'zbek tilida yoz va faqat yaroqli JSON bilan javob ber."
          },
          { role: "user", content: generationPrompt(count, traitDecks) }
        ],
        response_format: { type: "json_object" },
        thinking: { type: "disabled" },
        temperature: 1.0,
        max_tokens: Math.max(3000, count * 500)
      }),
      signal: AbortSignal.timeout(this.timeoutMs)
    });

    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const message = payload?.error?.message ?? `HTTP ${response.status}`;
      throw new Error(`DeepSeek xatosi: ${message}`);
    }

    const content = payload?.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error("DeepSeek bo'sh javob qaytardi.");
    }
    const parsed = typeof content === "string" ? parseModelJson(content) : content;
    return validateGeneratedGame(applyTraitDecks(parsed, traitDecks), count);
  }

  // O'yin oxirida omon qolganlar haqida juda qisqa yakun yozadi.
  async generateEpilogue({ catastrophe, bunker, survivors }) {
    if (!this.enabled) {
      throw new Error("DEEPSEEK_API_KEY ko'rsatilmagan.");
    }
    const prompt = [
      "Quyidagi \"Bunker\" o'yini yakunlandi. Omon qolganlar haqida juda qisqa yakun yoz.",
      "Ko'pi bilan 2 jumla, o'zbek tilida, kinematik ohangda. Ular bunkerda omon qola oladimi yoki yo'qmi - qahramonlar xususiyatlariga qarab hal qil.",
      "Faqat oddiy, qisqa va keng tarqalgan o'zbek so'zlarini ishlat. Kam uchraydigan yoki o'ylab topilgan so'zlarni ishlatma.",
      `Falokat: ${catastrophe?.name ?? ""} — ${catastrophe?.description ?? ""}`,
      `Bunker: ${bunker ?? ""}`,
      "Omon qolganlar:",
      ...survivors.map(
        (player, index) =>
          `${index + 1}. ${player.name}: ${TRAIT_KEYS.map((key) => `${key}=${player.character?.[key] ?? "?"}`).join(", ")}`
      ),
      "Faqat hikoya matnini qaytar, sarlavha yoki JSON kerak emas."
    ]
      .filter(Boolean)
      .join("\n");

    const response = await this.fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: this.model,
        messages: [
          {
            role: "system",
            content:
              "Sen Bunker o'yinining boshlovchisisan. Juda qisqa, qiziqarli va kinematik yakunlar yoz, odatiy holatda o'zbek tilida."
          },
          { role: "user", content: prompt }
        ],
        thinking: { type: "disabled" },
        temperature: 1.0,
        max_tokens: 200
      }),
      signal: AbortSignal.timeout(this.timeoutMs)
    });

    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const message = payload?.error?.message ?? `HTTP ${response.status}`;
      throw new Error(`DeepSeek xatosi: ${message}`);
    }
    const content = payload?.choices?.[0]?.message?.content;
    if (!content || typeof content !== "string") {
      throw new Error("DeepSeek bo'sh yakun qaytardi.");
    }
    return content.trim();
  }
}
