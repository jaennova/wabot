import { getContentType, type proto, type WAMessage, type WASocket } from "baileys";
import pino from "pino";
import { contextInfoOf } from "./jid.js";

export type MediaKind = "image" | "video" | "sticker" | "document";

export interface MediaTarget {
  kind: MediaKind;
  /** Mensaje (propio o citado) que contiene la media para descargarla. */
  message: WAMessage;
}

const MEDIA_TYPES: Record<string, MediaKind> = {
  imageMessage: "image",
  videoMessage: "video",
  stickerMessage: "sticker",
  documentMessage: "document",
};

const WRAPPERS = [
  "ephemeralMessage",
  "viewOnceMessage",
  "viewOnceMessageV2",
  "viewOnceMessageV2Extension",
  "documentWithCaptionMessage",
  "editedMessage",
] as const;

/** Desenvuelve mensajes efímeros / de una sola vista para llegar al contenido. */
export function unwrapMessage(message: proto.IMessage): proto.IMessage {
  let current = message;

  for (let depth = 0; depth < 5; depth += 1) {
    let inner: proto.IMessage | undefined;
    for (const wrapper of WRAPPERS) {
      const value = (current as Record<string, unknown>)[wrapper] as { message?: proto.IMessage } | undefined;
      if (value?.message) {
        inner = value.message;
        break;
      }
    }
    if (!inner) break;
    current = inner;
  }

  return current;
}

function mediaOf(message: proto.IMessage | null | undefined): { kind: MediaKind; message: proto.IMessage } | null {
  if (!message) return null;
  const inner = unwrapMessage(message);
  const type = getContentType(inner);
  if (!type) return null;
  const kind = MEDIA_TYPES[type];
  if (!kind) return null;

  if (kind === "document") {
    const doc = inner.documentMessage;
    if (!doc?.mimetype?.startsWith("image/")) return null;
  }

  return { kind, message: inner };
}

/**
 * Busca media en el propio mensaje (imagen con caption) o en el mensaje citado.
 */
export function resolveMedia(msg: WAMessage): MediaTarget | null {
  const own = mediaOf(msg.message);
  if (own) {
    return {
      kind: own.kind,
      message: { ...msg, message: own.message },
    };
  }

  const info = contextInfoOf(msg);
  const quoted = mediaOf(info?.quotedMessage);
  if (!quoted) return null;

  return {
    kind: quoted.kind,
    message: {
      key: {
        remoteJid: msg.key.remoteJid,
        fromMe: false,
        id: info?.stanzaId ?? undefined,
        participant: info?.participant ?? undefined,
      },
      message: quoted.message,
    },
  };
}

const silent = pino({ level: "silent" });

export async function downloadMedia(sock: WASocket, target: MediaTarget): Promise<Buffer> {
  return sock.downloadMediaMessage(
    target.message,
    "buffer",
    {},
    { logger: silent, reuploadRequest: sock.updateMediaMessage.bind(sock) },
  );
}
