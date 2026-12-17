import type { WASocket } from "baileys";
import { audit } from "./audit.js";
import { groupLog, groupMetadata } from "./groups.js";
import type { Logger } from "./logger.js";
import type { Store } from "./store.js";

const UNIT_MS: Record<string, number> = {
  s: 1_000,
  seg: 1_000,
  segundo: 1_000,
  segundos: 1_000,
  m: 60_000,
  min: 60_000,
  minuto: 60_000,
  minutos: 60_000,
  h: 3_600_000,
  hora: 3_600_000,
  horas: 3_600_000,
  d: 86_400_000,
  dia: 86_400_000,
  dias: 86_400_000,
};

/** Convierte "10m", "2h30m", "1 dia" o "30 seg" en milisegundos. */
export function parseDuration(input: string): number | null {
  const normalized = input
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, "");
  if (!normalized) return null;

  const pattern = /(\d+)(segundos?|seg|minutos?|min|horas?|dias?|s|m|h|d)/g;
  let total = 0;
  let consumed = 0;

  for (const match of normalized.matchAll(pattern)) {
    const value = Number(match[1]);
    const unit = UNIT_MS[match[2] ?? ""];
    if (!Number.isFinite(value) || !unit) return null;
    total += value * unit;
    consumed += match[0].length;
  }

  if (consumed !== normalized.length || total <= 0) return null;
  return total;
}

export async function deliverDueReminders(sock: WASocket, store: Store, log: Logger): Promise<number> {
  const now = Date.now();
  const due = store.reminders().filter((reminder) => reminder.at <= now);
  let sent = 0;

  for (const reminder of due) {
    const inGroup = reminder.chat.endsWith("@g.us");
    const groupInfo = inGroup ? groupLog(await groupMetadata(sock, reminder.chat)) : {};
    const mention = reminder.user && inGroup ? `@${reminder.user.split("@")[0]} ` : "";
    const quote = reminder.text
      .split("\n")
      .map((line) => `> ${line}`)
      .join("\n");
    const text = `${mention}⏰ *Recordatorio*\n${quote}`;

    try {
      await sock.sendMessage(reminder.chat, {
        text,
        mentions: mention && reminder.user ? [reminder.user] : [],
      });
      audit({
        kind: "action",
        command: "recordatorio",
        chat: reminder.chat,
        ...groupInfo,
        user: reminder.user,
        text: reminder.text,
      });
      sent += 1;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      log.warn("no pude enviar el recordatorio:", reason);
      audit({ kind: "error", where: "recordatorio", chat: reminder.chat, ...groupInfo, reason });
    }

    await store.removeReminder(reminder.id);
  }

  return sent;
}
