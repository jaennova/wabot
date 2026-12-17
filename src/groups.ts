import type { GroupMetadata, WASocket } from "baileys";

const TTL_MS = 60_000;
const cache = new Map<string, { at: number; value: GroupMetadata }>();

/**
 * groupMetadata golpea el servidor en cada llamada. Con comandos seguidos en
 * el mismo grupo eso se nota, así que cacheamos un minuto y forzamos refresco
 * después de cambiar participantes.
 */
export async function groupMetadata(sock: WASocket, jid: string, force = false): Promise<GroupMetadata | undefined> {
  const hit = cache.get(jid);
  if (!force && hit && Date.now() - hit.at < TTL_MS) return hit.value;

  try {
    const value = await sock.groupMetadata(jid);
    cache.set(jid, { at: Date.now(), value });
    return value;
  } catch {
    return hit?.value;
  }
}

export function invalidateGroup(jid: string): void {
  cache.delete(jid);
}

/** Campo `group` para los logs; se omite si no conocemos el nombre del grupo. */
export function groupLog(group: { subject?: string | null } | undefined): { group?: string } {
  const subject = group?.subject?.trim();
  return subject ? { group: subject } : {};
}

export function clearGroupCache(): void {
  cache.clear();
}
