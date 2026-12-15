import { jidNormalizedUser, type GroupMetadata } from "baileys";
import { onlyDigits } from "./jid.js";
import type { Command, PermissionState } from "./types.js";

export function isOwner(ids: Set<string>, ownerNumber: string): boolean {
  if (!ownerNumber) return false;
  for (const id of ids) {
    if (onlyDigits(id) === ownerNumber) return true;
  }
  return false;
}

function matchesParticipant(participant: GroupMetadata["participants"][number], ids: Set<string>): boolean {
  const candidates = [participant.id, participant.lid, participant.phoneNumber];
  return candidates.some((candidate) => {
    if (!candidate) return false;
    return ids.has(candidate) || ids.has(jidNormalizedUser(candidate));
  });
}

export function isGroupAdmin(group: GroupMetadata | undefined, ids: Set<string>): boolean {
  if (!group) return false;
  return group.participants.some(
    (participant) =>
      (participant.admin === "admin" || participant.admin === "superadmin") && matchesParticipant(participant, ids),
  );
}

/** Mensaje de error si el autor no puede usar el comando, o null si puede. */
export function checkAccess(command: Command, state: PermissionState): string | null {
  if (command.groupOnly && !state.isGroup) {
    return "Este comando solo funciona en grupos.";
  }
  if (command.ownerOnly && !state.owner) {
    return "Solo el dueño del bot puede usar esto.";
  }
  if (command.adminOnly && !state.owner && !state.admin) {
    return "Necesitás ser administrador del grupo.";
  }
  if (command.botAdmin && !state.botAdmin) {
    return "Necesito ser administrador del grupo para hacer eso.";
  }
  return null;
}
