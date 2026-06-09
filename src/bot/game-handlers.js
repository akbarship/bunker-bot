import { registerHelpHandlers } from "./help-handlers.js";
import { registerLobbyHandlers } from "./lobby-handlers.js";
import { registerManagementHandlers } from "./management-handlers.js";
import { registerPlayerHandlers } from "./player-handlers.js";
import { registerRoundHandlers } from "./round-handlers.js";

export function registerGameHandlers(deps) {
  registerHelpHandlers(deps.bot);
  registerLobbyHandlers(deps);
  registerRoundHandlers(deps);
  registerPlayerHandlers(deps);
  registerManagementHandlers(deps);
}
