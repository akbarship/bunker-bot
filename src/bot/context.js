import { GameError } from "../game.js";

export function userFromContext(ctx) {
  return {
    id: ctx.from.id,
    name: [ctx.from.first_name, ctx.from.last_name].filter(Boolean).join(" "),
    username: ctx.from.username
  };
}

export function requireGroup(ctx) {
  if (ctx.chat?.type !== "group" && ctx.chat?.type !== "supergroup") {
    throw new GameError("Bu buyruqni guruhda ishlating.", "GROUP_ONLY");
  }
}

export function requirePrivate(ctx) {
  if (ctx.chat?.type !== "private") {
    throw new GameError("Bu buyruqni bot bilan shaxsiy chatda ishlating.", "PRIVATE_ONLY");
  }
}

export async function replyError(ctx, error) {
  if (!(error instanceof GameError)) {
    throw error;
  }
  if (ctx.callbackQuery) {
    await ctx.answerCbQuery(error.message, { show_alert: true });
  } else {
    await ctx.reply(error.message);
  }
}
