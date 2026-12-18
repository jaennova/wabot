import type { GroupMetadata, WAMessage, WASocket } from "baileys";
import { notifyOwner } from "./alerts.js";
import { audit } from "./audit.js";
import { config } from "./config.js";
import { groupLog, invalidateGroup } from "./groups.js";
import { isGroupAdmin, isOwner } from "./permissions.js";
import type { Logger } from "./logger.js";
import type { GroupSettings, Store } from "./store.js";

const LINK_PATTERN = /(https?:\/\/|www\.|chat\.whatsapp\.com\/|wa\.me\/)/i;

const flood = new Map<string, number[]>();
const warnedNoAdmin = new Map<string, number>();

export function hasLink(text: string): boolean {
  return LINK_PATTERN.test(text);
}

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function findBadword(text: string, badwords: readonly string[]): string | undefined {
  const normalized = normalizeText(text);
  return badwords.find((word) => word.trim() !== "" && normalized.includes(normalizeText(word)));
}

/** true si el usuario superó el límite de mensajes en la ventana. */
export function floodExceeded(key: string, now = Date.now()): boolean {
  const windowMs = config.antifloodWindowSeconds * 1000;
  const hits = (flood.get(key) ?? []).filter((at) => now - at < windowMs);
  hits.push(now);
  flood.set(key, hits);
  return hits.length > config.antifloodLimit;
}

export function resetFlood(): void {
  flood.clear();
  warnedNoAdmin.clear();
}

export interface ModerationInput {
  sock: WASocket;
  msg: WAMessage;
  jid: string;
  text: string;
  group: GroupMetadata;
  ids: Set<string>;
  botIds: Set<string>;
  ownerNumber: string;
  settings: GroupSettings;
  store: Store;
  log: Logger;
}

/**
 * Devuelve true si el mensaje fue interceptado (borrado, advertido o expulsado)
 * y no debe seguir al router de comandos.
 */
export async function moderate(input: ModerationInput): Promise<boolean> {
  const { sock, msg, jid, text, group, ids, botIds, ownerNumber, settings, store, log } = input;
  const groupInfo = groupLog(group);

  if (isOwner(ids, ownerNumber) || isGroupAdmin(group, ids)) return false;

  const userId = [...ids].find((id) => id.endsWith("@s.whatsapp.net")) ?? [...ids][0];
  if (!userId) return false;

  const reasons: string[] = [];

  if (settings.antilink && hasLink(text)) reasons.push("link");
  if (settings.antibadword) {
    const word = findBadword(text, settings.badwords);
    if (word) reasons.push(`palabra no permitida`);
  }
  if (settings.antiflood && floodExceeded(`${jid}|${userId}`)) reasons.push("demasiados mensajes seguidos");

  if (reasons.length === 0) return false;

  if (!isGroupAdmin(group, botIds)) {
    const last = warnedNoAdmin.get(jid) ?? 0;
    if (Date.now() - last > 10 * 60_000) {
      warnedNoAdmin.set(jid, Date.now());
      audit({ kind: "error", where: "moderacion", chat: jid, ...groupInfo, reason: "el bot no es admin, no puede borrar" });
      log.warn(`moderación activa en ${jid}${group.subject ? ` (${group.subject})` : ""} pero el bot no es admin`);
    }
    return false;
  }

  const messageId = msg.key.id;
  if (messageId) {
    await sock
      .sendMessage(jid, {
        delete: { remoteJid: jid, fromMe: false, id: messageId, participant: msg.key.participant ?? undefined },
      })
      .catch((error: unknown) => {
        log.warn("no pude borrar el mensaje:", error instanceof Error ? error.message : error);
      });
  }

  const total = await store.addWarning(jid, userId, 1);
  const mention = `@${userId.split("@")[0]}`;

  audit({
    kind: "action",
    command: "moderacion",
    chat: jid,
    ...groupInfo,
    user: userId,
    reasons: reasons.join(", "),
    warnings: total,
  });

  if (total >= settings.warnLimit) {
    try {
      await sock.groupParticipantsUpdate(jid, [userId], "remove");
      await store.resetWarnings(jid, userId);
      invalidateGroup(jid);
      await sock.sendMessage(jid, {
        text: `${mention} fue expulsado por llegar a ${settings.warnLimit} advertencias.`,
        mentions: [userId],
      });
      audit({ kind: "action", command: "moderacion", chat: jid, ...groupInfo, user: userId, result: "expulsado" });
      await notifyOwner(
        sock,
        store,
        `🛡️ *Moderación en ${group.subject ?? "el grupo"}*\n> Usuario: ${mention}\n> Motivo: ${reasons.join(", ")}\n> Resultado: expulsado (${settings.warnLimit} advertencias)`,
        log,
      );
    } catch (error) {
      log.warn("no pude expulsar:", error instanceof Error ? error.message : error);
    }
    return true;
  }

  await sock.sendMessage(jid, {
    text: `${mention} ${reasons.join(", ")}. Advertencia ${total}/${settings.warnLimit}.`,
    mentions: [userId],
  });
  await notifyOwner(
    sock,
    store,
    `🛡️ *Moderación en ${group.subject ?? "el grupo"}*\n> Usuario: ${mention}\n> Motivo: ${reasons.join(", ")}\n> Advertencia: ${total}/${settings.warnLimit}`,
    log,
  );

  return true;
}
