import mongoose from "mongoose";
import { migrateGame } from "./migrations.js";

const { Schema } = mongoose;

function model(name, schema) {
  return mongoose.models[name] ?? mongoose.model(name, schema);
}

const gameSchema = new Schema(
  {
    _id: String,
    data: { type: Schema.Types.Mixed, required: true },
    updatedAt: { type: Date, default: Date.now }
  },
  { collection: "games", versionKey: false }
);

const playerStatsSchema = new Schema(
  {
    _id: String,
    name: String,
    games: { type: Number, default: 0 },
    wins: { type: Number, default: 0 },
    eliminations: { type: Number, default: 0 }
  },
  { collection: "player_stats", versionKey: false }
);

const contactSchema = new Schema(
  {
    _id: String,
    type: { type: String, enum: ["user", "group"], required: true },
    title: String,
    name: String,
    username: String,
    activeAt: { type: Date, default: Date.now },
    createdAt: { type: Date, default: Date.now }
  },
  { collection: "bot_contacts", versionKey: false }
);

const botAdminSchema = new Schema(
  {
    _id: String,
    name: String,
    username: String,
    addedBy: String,
    addedAt: { type: Date, default: Date.now }
  },
  { collection: "bot_admins", versionKey: false }
);

const appStatsSchema = new Schema(
  {
    _id: { type: String, default: "global" },
    completedGames: { type: Number, default: 0 },
    updatedAt: { type: Date, default: Date.now }
  },
  { collection: "app_stats", versionKey: false }
);

const gameCompletionSchema = new Schema(
  {
    completedAt: { type: Date, default: Date.now }
  },
  { collection: "game_completions", versionKey: false }
);

const GameModel = model("StoredGame", gameSchema);
const PlayerStatsModel = model("PlayerStats", playerStatsSchema);
const ContactModel = model("BotContact", contactSchema);
const BotAdminModel = model("BotAdmin", botAdminSchema);
const AppStatsModel = model("AppStats", appStatsSchema);
const GameCompletionModel = model("GameCompletion", gameCompletionSchema);

// Mongoose-backed game store. The bot mutates game objects in memory and calls
// save() after meaningful changes; Mongoose handles the backing collections and
// admin/analytics documents.
export class MongoGameStore {
  constructor(uri, { dbName, adminIds = [] } = {}) {
    this.uri = uri;
    this.dbName = dbName;
    this.seedAdminIds = adminIds.map(String).filter(Boolean);
    this.games = {};
    this.stats = {};
    this.deletedGameIds = new Set();
    this.writeQueue = Promise.resolve();
  }

  async load() {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(this.uri, this.dbName ? { dbName: this.dbName } : {});
    }
    await Promise.all([
      GameModel.createIndexes(),
      PlayerStatsModel.createIndexes(),
      ContactModel.createIndexes(),
      BotAdminModel.createIndexes(),
      AppStatsModel.createIndexes(),
      GameCompletionModel.createIndexes()
    ]);
    await this.#seedAdmins();

    this.games = {};
    this.deletedGameIds.clear();
    for (const row of await GameModel.find({}).lean()) {
      const game = row.data;
      migrateGame(game);
      this.games[String(game.chatId)] = game;
    }

    this.stats = {};
    for (const row of await PlayerStatsModel.find({}).lean()) {
      this.stats[String(row._id)] = {
        userId: Number(row._id),
        name: row.name ?? null,
        games: row.games ?? 0,
        wins: row.wins ?? 0,
        eliminations: row.eliminations ?? 0
      };
    }
  }

  async #seedAdmins() {
    for (const id of this.seedAdminIds) {
      await BotAdminModel.updateOne(
        { _id: id },
        { $setOnInsert: { name: "Seed admin", addedBy: "env", addedAt: new Date() } },
        { upsert: true }
      );
    }
  }

  get(chatId) {
    return this.games[String(chatId)] ?? null;
  }

  set(game) {
    this.games[String(game.chatId)] = game;
    this.deletedGameIds.delete(String(game.chatId));
    return game;
  }

  delete(chatId) {
    const id = String(chatId);
    delete this.games[id];
    this.deletedGameIds.add(id);
  }

  gamesForUser(userId) {
    return Object.values(this.games).filter((game) =>
      game.players.some((player) => player.id === Number(userId))
    );
  }

  allGames() {
    return Object.values(this.games);
  }

  getStats(userId) {
    return this.stats[String(userId)] ?? null;
  }

  topPlayers(limit = 10) {
    return Object.values(this.stats)
      .sort((left, right) => right.wins - left.wins || right.games - left.games)
      .slice(0, limit);
  }

  async recordStats(deltas) {
    for (const delta of deltas) {
      const id = String(delta.userId);
      const update = {
        $inc: {
          games: delta.games ?? 0,
          wins: delta.wins ?? 0,
          eliminations: delta.eliminations ?? 0
        }
      };
      if (delta.name) update.$set = { name: delta.name };

      const row = await PlayerStatsModel.findOneAndUpdate({ _id: id }, update, {
        new: true,
        upsert: true
      }).lean();
      this.stats[id] = {
        userId: Number(id),
        name: row.name ?? null,
        games: row.games ?? 0,
        wins: row.wins ?? 0,
        eliminations: row.eliminations ?? 0
      };
    }
    await AppStatsModel.updateOne(
      { _id: "global" },
      { $inc: { completedGames: 1 }, $set: { updatedAt: new Date() } },
      { upsert: true }
    );
    await GameCompletionModel.create({ completedAt: new Date() });
  }

  async trackUser(user) {
    if (!user?.id) return;
    await ContactModel.updateOne(
      { _id: String(user.id) },
      {
        $set: {
          type: "user",
          name: [user.first_name, user.last_name].filter(Boolean).join(" "),
          username: user.username ?? null,
          activeAt: new Date()
        },
        $setOnInsert: { createdAt: new Date() }
      },
      { upsert: true }
    );
  }

  async trackGroup(chat) {
    if (!chat?.id || (chat.type !== "group" && chat.type !== "supergroup")) return;
    await ContactModel.updateOne(
      { _id: String(chat.id) },
      {
        $set: {
          type: "group",
          title: chat.title ?? String(chat.id),
          activeAt: new Date()
        },
        $setOnInsert: { createdAt: new Date() }
      },
      { upsert: true }
    );
  }

  async isBotAdmin(userId) {
    if (!userId) return false;
    return Boolean(await BotAdminModel.exists({ _id: String(userId) }));
  }

  async addBotAdmin(user, addedBy) {
    const id = String(user.id);
    const row = await BotAdminModel.findOneAndUpdate(
      { _id: id },
      {
        $set: {
          name: user.name ?? "",
          username: user.username ?? null,
          addedBy: addedBy ? String(addedBy) : null,
          addedAt: new Date()
        }
      },
      { new: true, upsert: true }
    ).lean();
    return {
      id: Number(row._id),
      name: row.name,
      username: row.username,
      addedBy: row.addedBy,
      addedAt: row.addedAt
    };
  }

  async adminStats() {
    const sinceToday = new Date();
    sinceToday.setHours(0, 0, 0, 0);
    const activeSince = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [appStats, gamesPlayedToday, users, groups, activeUsers, admins] = await Promise.all([
      AppStatsModel.findById("global").lean(),
      GameCompletionModel.countDocuments({ completedAt: { $gte: sinceToday } }),
      ContactModel.countDocuments({ type: "user" }),
      ContactModel.countDocuments({ type: "group" }),
      ContactModel.countDocuments({ type: "user", activeAt: { $gte: activeSince } }),
      BotAdminModel.countDocuments({})
    ]);

    return {
      playedGames: appStats?.completedGames ?? 0,
      gamesPlayedToday,
      users,
      groups,
      activeUsers,
      admins
    };
  }

  async broadcastTargets(scope) {
    const query =
      scope === "groups"
        ? { type: "group" }
        : scope === "users"
          ? { type: "user" }
          : { type: { $in: ["user", "group"] } };
    return ContactModel.find(query).sort({ activeAt: -1 }).lean();
  }

  save() {
    const snapshot = Object.values(this.games).map((game) => ({
      _id: String(game.chatId),
      data: JSON.parse(JSON.stringify(game)),
      updatedAt: new Date()
    }));
    const deletedIds = [...this.deletedGameIds];

    this.writeQueue = this.writeQueue
      .catch(() => {})
      .then(async () => {
        await this.#persist(snapshot, deletedIds);
        for (const id of deletedIds) this.deletedGameIds.delete(id);
      });
    return this.writeQueue;
  }

  async #persist(snapshot, deletedIds) {
    if (snapshot.length > 0) {
      await GameModel.bulkWrite(
        snapshot.map((entry) => ({
          replaceOne: {
            filter: { _id: entry._id },
            replacement: entry,
            upsert: true
          }
        }))
      );
    }
    if (deletedIds.length > 0) {
      await GameModel.deleteMany({ _id: { $in: deletedIds } });
    }
  }

  async close() {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
}
