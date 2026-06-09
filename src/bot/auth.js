import { GameError } from "../game.js";

const ADMIN_STATUSES = new Set(["administrator", "creator"]);

export async function hostOrAdminActorId(ctx, game) {
  if (game.hostId === Number(ctx.from.id)) {
    return ctx.from.id;
  }

  try {
    const member = await ctx.telegram.getChatMember(ctx.chat.id, ctx.from.id);
    if (ADMIN_STATUSES.has(member.status)) {
      return game.hostId;
    }
  } catch (error) {
    console.error("Telegram admin huquqini tekshirib bo'lmadi:", error);
  }

  throw new GameError("Buni faqat boshlovchi yoki guruh administratori bajara oladi.", "NOT_PRIVILEGED");
}
