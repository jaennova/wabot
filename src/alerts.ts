import type { WASocket } from "baileys";
import { config } from "./config.js";
import { phoneJid } from "./jid.js";
import type { Logger } from "./logger.js";
import type { Store } from "./store.js";

/** Manda un aviso al privado del dueño si las alertas están activas. */
export async function notifyOwner(sock: WASocket, store: Store, text: string, log: Logger): Promise<boolean> {
  if (!store.global().alerts || !config.ownerNumber) return false;

  try {
    await sock.sendMessage(phoneJid(config.ownerNumber), { text });
    return true;
  } catch (error) {
    log.warn("no pude avisar al dueño:", error instanceof Error ? error.message : error);
    return false;
  }
}
