import { audit } from "./audit.js";
import { notifyOwner } from "./alerts.js";
import { filterCommandsForProfile } from "./commands/availability.js";
import { commands } from "./commands/index.js";
import { config } from "./config.js";
import { activeSocket, shutdown, startConnection } from "./connection.js";
import { handleMessage } from "./handler.js";
import { createLogger } from "./logger.js";
import { handleParticipants } from "./participants.js";
import { assertUniqueCommands } from "./router.js";
import { startScheduler } from "./scheduler.js";
import { Store } from "./store.js";

const log = createLogger(config.botName, "info");

assertUniqueCommands(commands);
const activeCommands = filterCommandsForProfile(commands);

/**
 * Baileys reentrega mensajes después de reconectar y WhatsApp reintenta el
 * webhook. Sin esto, un mismo comando se ejecuta dos veces (o tres).
 */
const seen = new Map<string, number>();

function isDuplicate(id: string | null | undefined): boolean {
  if (!id) return false;

  const now = Date.now();
  for (const [key, at] of seen) {
    if (now - at > 120_000) seen.delete(key);
  }

  if (seen.has(id)) return true;
  seen.set(id, now);
  return false;
}

async function main(): Promise<void> {
  const store = new Store("data");
  await store.load();

  log.info(`prefijos: ${config.prefixes.join(" ")} · enfoque: ${config.profile} (${activeCommands.length} comandos)`);
  if (!config.ownerNumber) {
    log.warn("OWNER_NUMBER está vacío: los comandos de dueño quedan deshabilitados");
  }

  const stop = async (): Promise<void> => {
    log.info("cerrando...");
    await store.flush();
    shutdown();
    process.exit(0);
  };

  process.on("SIGINT", () => void stop());
  process.on("SIGTERM", () => void stop());

  startScheduler(activeSocket, store, log);

  await startConnection({
    onMessage: async (sock, msg) => {
      if (isDuplicate(msg.key.id)) return;
      await handleMessage({
        sock,
        msg,
        commands: activeCommands,
        prefixes: config.prefixes,
        ownerNumber: config.ownerNumber,
        store,
        log,
      });
    },
    onParticipants: (sock, update) => handleParticipants(sock, update, store, log),
    onReconnected: async (sock) => {
      audit({ kind: "connection", status: "reconnected", user: sock.user?.id ?? "desconocido" });
      await notifyOwner(
        sock,
        store,
        "🔌 *Alerta de conexión*\n> El bot se reconectó después de una desconexión.",
        log,
      );
    },
    onCall: async (sock, calls) => {
      if (!store.global().anticall) return;
      for (const call of calls) {
        if (call.status !== "offer") continue;
        try {
          await sock.rejectCall(call.id, call.from);
          audit({ kind: "action", command: "anticall", user: call.from, callId: call.id });
        } catch (error) {
          log.warn("no pude rechazar la llamada:", error instanceof Error ? error.message : error);
        }
      }
    },
  });
}

await main();
