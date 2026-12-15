import { commands } from "./commands/index.js";
import { config } from "./config.js";
import { shutdown, startConnection } from "./connection.js";
import { handleMessage } from "./handler.js";
import { createLogger } from "./logger.js";
import { handleParticipants } from "./participants.js";
import { Store } from "./store.js";

const log = createLogger(config.botName, config.logLevel);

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
  const store = new Store(config.dataDir);
  await store.load();

  log.info(`prefijos: ${config.prefixes.join(" ")}`);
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

  await startConnection({
    onMessage: async (sock, msg) => {
      if (isDuplicate(msg.key.id)) return;
      await handleMessage({
        sock,
        msg,
        commands,
        prefixes: config.prefixes,
        ownerNumber: config.ownerNumber,
        log,
      });
    },
    onParticipants: (sock, update) => handleParticipants(sock, update, store, log),
  });
}

await main();
