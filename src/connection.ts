import {
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  makeWASocket,
  useMultiFileAuthState,
  type WASocket,
  type WAMessage,
} from "baileys";
import pino from "pino";
import qrcode from "qrcode-terminal";
import { config, usePairingCode } from "./config.js";
import { logger } from "./logger.js";
import type { ParticipantUpdate } from "./participants.js";

export interface ConnectionHandlers {
  onMessage: (sock: WASocket, msg: WAMessage) => Promise<void>;
  onParticipants: (sock: WASocket, update: ParticipantUpdate) => Promise<void>;
}

const MAX_BACKOFF_MS = 30_000;

let shuttingDown = false;
let attempts = 0;
let active: WASocket | undefined;

export function shutdown(): void {
  shuttingDown = true;
  active?.end(undefined);
  active = undefined;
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
    try {
      await handlers.onParticipants(sock, update);
    } catch (error) {
      logger.error("error en evento de participantes:", error instanceof Error ? error.message : error);
    }
  });

  let pairingRequested = false;

  sock.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      logger.info("Escaneá este QR desde WhatsApp > Dispositivos vinculados:");
      qrcode.generate(qr, { small: true });
    }

    if (connection === "connecting" && usePairingCode && !sock.authState.creds.registered && !pairingRequested) {
      pairingRequested = true;
      try {
        const code = await sock.requestPairingCode(config.pairingNumber);
        logger.info(`Código de vinculación: ${code.slice(0, 4)}-${code.slice(4)}`);
        logger.info("WhatsApp > Dispositivos vinculados > Vincular con número de teléfono");
      } catch (error) {
        pairingRequested = false;
        logger.warn("no pude pedir el código de vinculación, uso QR:", error instanceof Error ? error.message : error);
      }
    }

    if (connection === "open") {
      attempts = 0;
      logger.info(`conectado como ${sock.user?.id ?? "desconocido"}`);
    }

    if (connection !== "close" || shuttingDown) return;

    const statusCode = (lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode;

    if (statusCode === DisconnectReason.loggedOut) {
      logger.error("la sesión se cerró desde el teléfono. Borrá la carpeta de sesión y volvé a vincular.");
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
