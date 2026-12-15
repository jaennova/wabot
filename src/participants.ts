import type { GroupParticipant, ParticipantAction, WASocket } from "baileys";
import { audit } from "./audit.js";
import { groupMetadata, invalidateGroup } from "./groups.js";
import { onlyDigits } from "./jid.js";
import type { Logger } from "./logger.js";
import type { Store } from "./store.js";
import { defaultFarewell, defaultWelcome, renderTemplate } from "./template.js";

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

function handle(participant: GroupParticipant): string {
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

  const settings = store.group(update.id);
  const announceWelcome = update.action === "add" && settings.welcome;
  const announceFarewell = update.action === "remove" && settings.farewell;
  if (!announceWelcome && !announceFarewell) return;

  const group = await groupMetadata(sock, update.id, true);
  const subject = group?.subject ?? "el grupo";
  const members = group?.participants.length ?? 0;

  const template = announceWelcome
    ? (settings.welcomeText ?? defaultWelcome)
    : (settings.farewellText ?? defaultFarewell);

  const lines = update.participants.map((participant) =>
    renderTemplate(template, { user: handle(participant), group: subject, members }),
  );
  const mentions = update.participants.map((participant) => participant.id);

  try {
    await sock.sendMessage(update.id, { text: lines.join("\n"), mentions });
    audit({
      kind: announceWelcome ? "welcome" : "farewell",
      chat: update.id,
      users: update.participants.map(phone).join(","),
    });
  } catch (error) {
    log.error("no pude enviar el mensaje de bienvenida/despedida:", error instanceof Error ? error.message : error);
    audit({
      kind: "error",
      where: announceWelcome ? "welcome" : "farewell",
      chat: update.id,
      reason: error instanceof Error ? error.message : String(error),
    });
  }
}
