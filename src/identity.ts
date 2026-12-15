import { jidNormalizedUser, type WASocket } from "baileys";

const HIT_TTL_MS = 10 * 60_000;
const MISS_TTL_MS = 60_000;

interface Entry {
  value: string | null;
  at: number;
}

const cache = new Map<string, Entry>();

function lidMapping(sock: WASocket) {
  return sock.signalRepository?.lidMapping;
}

/**
 * Traduce entre @lid y @s.whatsapp.net. WhatsApp entrega el autor de un mensaje
 * en un formato y la lista de participantes del grupo en otro; sin traducir,
 * un admin (o el propio bot) no se reconoce como admin.
 */
async function counterpart(sock: WASocket, jid: string): Promise<string | null> {
  const hit = cache.get(jid);
  const ttl = hit?.value ? HIT_TTL_MS : MISS_TTL_MS;
  if (hit && Date.now() - hit.at < ttl) return hit.value;

  const mapping = lidMapping(sock);
  if (!mapping) return null;

  try {
    const value = jid.endsWith("@lid")
      ? await mapping.getPNForLID(jid)
      : await mapping.getLIDForPN(jid, { useUSync: false });

    const normalized = value ? jidNormalizedUser(value) : null;
    cache.set(jid, { value: normalized, at: Date.now() });
    return normalized;
  } catch {
    cache.set(jid, { value: null, at: Date.now() });
    return null;
  }
}

/** Devuelve las identidades dadas más su equivalente en el otro formato. */
export async function expandIdentities(sock: WASocket, ids: Iterable<string>): Promise<Set<string>> {
  const result = new Set<string>();
  const lookup: string[] = [];

  for (const id of ids) {
    if (!id) continue;
    const normalized = jidNormalizedUser(id);
    result.add(id);
    result.add(normalized);
    lookup.push(normalized);
  }

  await Promise.all(
    lookup.map(async (id) => {
      const other = await counterpart(sock, id);
      if (!other) return;
      result.add(other);
      result.add(jidNormalizedUser(other));
    }),
  );

  return result;
}

export function clearIdentityCache(): void {
  cache.clear();
}
