import { getContentType, jidNormalizedUser, type WAMessage } from "baileys";
import type { proto } from "baileys";

export const onlyDigits = (value: string | null | undefined): string => (value ?? "").replace(/\D/g, "");

export const phoneJid = (number: string): string => `${onlyDigits(number)}@s.whatsapp.net`;

export const isGroupJid = (jid: string): boolean => jid.endsWith("@g.us");

/**
 * Baileys v7 puede entregar al autor como @lid o como @s.whatsapp.net.
 * Devolvemos todas las formas conocidas para que la comparación de permisos
 * funcione sin importar cuál use WhatsApp en ese grupo.
 */
export function senderIds(msg: WAMessage): Set<string> {
  const ids = new Set<string>();
  const candidates = [msg.key.participant, msg.key.participantAlt, msg.key.remoteJid];

  for (const candidate of candidates) {
    if (!candidate) continue;
    ids.add(candidate);
    ids.add(jidNormalizedUser(candidate));
  }

  return ids;
}

function extractText(message: proto.IMessage | null | undefined): string | null {
  if (!message) return null;
  const type = getContentType(message);
  if (!type) return null;

  if (type === "conversation") {
    return typeof message.conversation === "string" ? message.conversation : null;
  }

  const content = message[type] as { text?: unknown; caption?: unknown } | undefined;
  const value = content?.text ?? content?.caption;
  return typeof value === "string" ? value : null;
}

/** contextInfo del mensaje, sin importar de qué tipo sea (texto, imagen, sticker...). */
export function contextInfoOf(msg: WAMessage): proto.IContextInfo | undefined {
  if (!msg.message) return undefined;
  const type = getContentType(msg.message);
  if (!type) return undefined;
  const content = msg.message[type] as { contextInfo?: proto.IContextInfo } | undefined;
  return content?.contextInfo ?? undefined;
}

export function textOf(msg: WAMessage): string | null {
  return extractText(msg.message);
}

/** Texto del mensaje citado, útil para comandos que responden a algo. */
export function quotedTextOf(msg: WAMessage): string | null {
  return extractText(contextInfoOf(msg)?.quotedMessage);
}

/** Nombre corto y estable para el log: +56911111111 si hay teléfono. */
export function formatUser(ids: Iterable<string>): string {
  const all = [...ids];
  const phone = all.find((id) => id.endsWith("@s.whatsapp.net"));
  if (phone) return `+${onlyDigits(phone)}`;
  const first = all[0];
  return first ? (first.split("@")[0] ?? first) : "desconocido";
}
