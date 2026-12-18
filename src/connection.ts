import {
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  makeWASocket,
  useMultiFileAuthState,
  type WACallEvent,
  type WASocket,
  type WAMessage,
} from "baileys";
import pino from "pino";
import qrcode from "qrcode-terminal";
import { config, usePairingCode } from "./config.js";
import { audit } from "./audit.js";
import { invalidateGroup } from "./groups.js";
import { logger } from "./logger.js";
import type { ParticipantUpdate } from "./participants.js";

export interface ConnectionHandlers {
  onMessage: (sock: WASocket, msg: WAMessage) => Promise<void>;
  onParticipants: (sock: WASocket, update: ParticipantUpdate) => Promise<void>;
  onCall: (sock: WASocket, calls: WACallEvent[]) => Promise<void>;
  /** Se llama cuando el bot vuelve a conectarse después de una desconexión. */
  onReconnected?: (sock: WASocket) => Promise<void>;
}

const MAX_BACKOFF_MS = 30_000;

let shuttingDown = false;
let attempts = 0;
let hasConnected = false;
let active: WASocket | undefined;

export function shutdown(): void {
  shuttingDown = true;
  active?.end(undefined);
  active = undefined;
}

/** Socket activo; cambia después de cada reconexión. */
export function activeSocket(): WASocket | undefined {
  return active;
}

export async function startConnection(handlers: ConnectionHandlers): Promise<void> {
  const { state, saveCreds } = await useMultiFileAuthState(config.sessionDir);
  const { version } = await fetchLatestBaileysVersion();

  const silent = pino({ level: "silent" });

  const sock = makeWASocket({
    version,
    logger: silent,
    auth: { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, silent) },
    markOnlineOnConnect: false,
    syncFullHistory: false,
  });
  active = sock;

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;
    for (const message of messages) {
      try {
        await handlers.onMessage(sock, message);
      } catch (error) {
        logger.error("error procesando mensaje:", error instanceof Error ? error.message : error);
      }
    }
  });

  sock.ev.on("group-participants.update", async (update) => {
    invalidateGroup(update.id);
    try {
      await handlers.onParticipants(sock, update);
    } catch (error) {
      logger.error("error en evento de participantes:", error instanceof Error ? error.message : error);
    }
  });

  // Cambios de nombre, descripción o ajustes del grupo invalidan la metadata cacheada.
  sock.ev.on("groups.update", (updates) => {
    for (const update of updates) {
      if (update.id) invalidateGroup(update.id);
    }
  });

  sock.ev.on("call", async (calls) => {
    try {
      await handlers.onCall(sock, calls);
    } catch (error) {
      logger.error("error en evento de llamada:", error instanceof Error ? error.message : error);
    }
  });

  let pairingRequested = false;

  sock.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect, qr } = update;

    // El QR llega cuando el socket ya está listo para autenticar; recién ahí
    // se puede pedir el código de vinculación. Pedirlo antes falla.
    if (qr) {
      const wantsCode = usePairingCode && !sock.authState.creds.registered;

      if (!wantsCode) {
        logger.info("Escanea este QR desde WhatsApp > Dispositivos vinculados:");
        qrcode.generate(qr, { small: true });
      } else if (!pairingRequested) {
        pairingRequested = true;
        try {
          const code = await sock.requestPairingCode(config.pairingNumber);
          logger.info(`Código de vinculación: ${code.slice(0, 4)}-${code.slice(4)}`);
          logger.info("WhatsApp > Dispositivos vinculados > Vincular con número de teléfono");
        } catch (error) {
          pairingRequested = false;
          logger.warn("no pude pedir el código, uso QR:", error instanceof Error ? error.message : error);
          qrcode.generate(qr, { small: true });
        }
      }
    }

    if (connection === "open") {
      attempts = 0;
      const reconnected = hasConnected;
      hasConnected = true;
      logger.info(`conectado como ${sock.user?.id ?? "desconocido"}`);
      audit({ kind: "connection", status: "open", user: sock.user?.id ?? "desconocido" });
      if (reconnected && handlers.onReconnected) {
        try {
          await handlers.onReconnected(sock);
        } catch (error) {
          logger.warn("error en aviso de reconexión:", error instanceof Error ? error.message : error);
        }
      }
    }

    if (connection !== "close" || shuttingDown) return;

    const statusCode = (lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode;
    audit({ kind: "connection", status: "close", code: statusCode ?? "sin código" });

    if (statusCode === DisconnectReason.loggedOut) {
      logger.error("la sesión se cerró desde el teléfono. Borra la carpeta de sesión y vuelve a vincular.");
      process.exit(0);
    }

    const delay = Math.min(MAX_BACKOFF_MS, 1_000 * 2 ** attempts);
    attempts += 1;
    logger.warn(`desconectado (${statusCode ?? "sin código"}). Reintento en ${Math.round(delay / 1000)}s`);

    setTimeout(() => {
      if (!shuttingDown) void startConnection(handlers);
    }, delay);
  });
}
