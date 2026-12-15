import type { GroupParticipant, ParticipantAction, WASocket } from "baileys";
import { audit } from "./audit.js";
import { groupMetadata, invalidateGroup } from "./groups.js";
import { onlyDigits } from "./jid.js";
import type { Logger } from "./logger.js";
import type { Store } from "./store.js";

export interface ParticipantUpdate {
  id: string;
  participants: GroupParticipant[];
  action: ParticipantAction;
}

const actionLabel: Record<ParticipantAction, string> = {
  add: "entró",
  remove: "salió",
  promote: "ascendido",
  demote: "degradado",
  modify: "modificado",
};

function mention(participant: GroupParticipant): string {
  return `@${participant.id.split("@")[0]}`;
}

function phone(participant: GroupParticipant): string {
  return participant.phoneNumber ? `+${onlyDigits(participant.phoneNumber)}` : participant.id;
}

export async function handleParticipants(
  sock: WASocket,
  update: ParticipantUpdate,
  store: Store,
  log: Logger,
): Promise<void> {
  invalidateGroup(update.id);

  audit({
    kind: "participants",
    action: actionLabel[update.action],
    chat: update.id,
    users: update.participants.map(phone).join(","),
  });

  const { welcome } = store.group(update.id);
  if (update.action !== "add" || !welcome) return;

  const group = await groupMetadata(sock, update.id, true);
  const subject = group?.subject ?? "el grupo";
  const mentions = update.participants.map((participant) => participant.id);

  const text = [`Bienvenido ${update.participants.map(mention).join(", ")} a *${subject}*.`].join("\n");

  try {
    await sock.sendMessage(update.id, { text, mentions });
    audit({ kind: "welcome", chat: update.id, users: update.participants.map(phone).join(",") });
  } catch (error) {
    log.error("no pude enviar la bienvenida:", error instanceof Error ? error.message : error);
    audit({ kind: "error", where: "welcome", chat: update.id, reason: error instanceof Error ? error.message : String(error) });
  }
}
