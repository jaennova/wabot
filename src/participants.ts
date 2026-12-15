import type { GroupParticipant, ParticipantAction, WASocket } from "baileys";
import { groupMetadata, invalidateGroup } from "./groups.js";
import type { Logger } from "./logger.js";
import type { Store } from "./store.js";

export interface ParticipantUpdate {
  id: string;
  participants: GroupParticipant[];
  action: ParticipantAction;
}

function mention(participant: GroupParticipant): string {
  return `@${participant.id.split("@")[0]}`;
}

export async function handleParticipants(
  sock: WASocket,
  update: ParticipantUpdate,
  store: Store,
  log: Logger,
): Promise<void> {
  invalidateGroup(update.id);

  const { welcome } = store.group(update.id);
  if (update.action !== "add" || !welcome) return;

  const group = await groupMetadata(sock, update.id, true);
  const subject = group?.subject ?? "el grupo";
  const mentions = update.participants.map((participant) => participant.id);

  const text = [`Bienvenido ${update.participants.map(mention).join(", ")} a *${subject}*.`].join("\n");

  try {
    await sock.sendMessage(update.id, { text, mentions });
  } catch (error) {
    log.error("no pude enviar la bienvenida:", error instanceof Error ? error.message : error);
  }
}
