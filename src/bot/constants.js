export const HTML = { parse_mode: "HTML" };

export const GROUP_COMMANDS = [
  { command: "newgame", description: "O'yin yaratish" },
  { command: "begin", description: "O'yinni boshlash" },
  { command: "extend", description: "Qabul vaqtini uzaytirish" }
];

export const PRIVATE_COMMANDS = [
  { command: "profile", description: "Maxfiy qahramoningiz" },
  { command: "cards", description: "Harakat kartalaringiz" },
  { command: "admin", description: "Admin panel" }
];

export async function registerCommands(telegram) {
  await telegram.setMyCommands(GROUP_COMMANDS, { scope: { type: "all_group_chats" } });
  await telegram.setMyCommands(PRIVATE_COMMANDS, { scope: { type: "all_private_chats" } });
}
