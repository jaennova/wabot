import type { WASocket } from "baileys";
import { audit } from "./audit.js";
import { groupLog, groupMetadata, invalidateGroup } from "./groups.js";
import type { Logger } from "./logger.js";
import { deliverDueReminders } from "./reminders.js";
import { isClosedAt, minutesOfDay, parseTime } from "./schedule.js";
import type { Store } from "./store.js";

export type ScheduleDecision = "close" | "open" | null;

/**
 * Decide si hay que cerrar o abrir el grupo comparando el estado que corresponde
 * a la hora actual con el último aplicado. Así no se pisa un cierre manual hecho
 * dentro de la misma ventana.
 */
export function nextScheduleAction(
  schedule: { close: string; open: string },
  nowMinutes: number,
  lastApplied: "closed" | "open" | undefined,
): ScheduleDecision {
  const closeMinutes = parseTime(schedule.close);
  const openMinutes = parseTime(schedule.open);
  if (closeMinutes === null || openMinutes === null || closeMinutes === openMinutes) return null;

  const desired = isClosedAt(nowMinutes, closeMinutes, openMinutes) ? "closed" : "open";
  if (lastApplied === desired) return null;
  return desired === "closed" ? "close" : "open";
}

const FAILURE_COOLDOWN_MS = 10 * 60_000;

export function startScheduler(
  getSocket: () => WASocket | undefined,
  store: Store,
  log: Logger,
  intervalMs = 30_000,
): () => void {
  const applied = new Map<string, "closed" | "open">();
  const failures = new Map<string, number>();
  let running = false;

  const tick = async (): Promise<void> => {
    if (running) return;
    running = true;
    try {
      const sock = getSocket();
      if (!sock?.user) return;

      await deliverDueReminders(sock, store, log);

      const now = minutesOfDay(new Date());

      for (const [jid, settings] of store.entries()) {
        if (!settings.schedule) continue;

        const action = nextScheduleAction(settings.schedule, now, applied.get(jid));
        if (!action) continue;

        const failureKey = `${jid}|${action}`;
        const failedAt = failures.get(failureKey) ?? 0;
        if (Date.now() - failedAt < FAILURE_COOLDOWN_MS) continue;

        const groupInfo = groupLog(await groupMetadata(sock, jid));

        try {
          await sock.groupSettingUpdate(jid, action === "close" ? "announcement" : "not_announcement");
          invalidateGroup(jid);
          applied.set(jid, action === "close" ? "closed" : "open");
          failures.delete(failureKey);
          audit({
            kind: "action",
            command: "horario",
            chat: jid,
            ...groupInfo,
            result: action === "close" ? "cerrado" : "abierto",
          });
        } catch (error) {
          failures.set(failureKey, Date.now());
          const reason = error instanceof Error ? error.message : String(error);
          log.warn(`no pude aplicar el horario en ${jid}:`, reason);
          audit({ kind: "error", where: "horario", chat: jid, ...groupInfo, reason });
        }
      }
    } finally {
      running = false;
    }
  };

  const timer = setInterval(() => {
    void tick();
  }, intervalMs);
  timer.unref();
  void tick();

  return () => clearInterval(timer);
}
