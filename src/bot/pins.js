export async function pinImportantMessage(telegram, game, messageId) {
  if (!messageId) return;
  if (game.pinnedMessageId && game.pinnedMessageId !== messageId) {
    try {
      await telegram.unpinChatMessage(game.chatId, game.pinnedMessageId);
    } catch {
      // The message may have been unpinned manually or be unavailable.
    }
  }

  try {
    await telegram.pinChatMessage(game.chatId, messageId, { disable_notification: true });
    game.pinnedMessageId = messageId;
  } catch (error) {
    console.error("Muhim xabarni pin qilib bo'lmadi:", error);
  }
}
