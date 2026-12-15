import { mkdirSync } from "node:fs";
import { appendFile, rename, stat } from "node:fs/promises";
import { join } from "node:path";
import { config } from "./config.js";
import { logger } from "./logger.js";

const MAX_BYTES = 1_000_000;
const CHECK_EVERY = 50;

export type AuditKind = "command" | "action" | "denied" | "participants" | "welcome" | "farewell" | "connection" | "error";

export interface AuditEvent {
  kind: AuditKind;
  [key: string]: unknown;
}

function format(value: unknown): string {
  if (value === undefined || value === null) return "-";
  if (Array.isArray(value)) return value.join(",");
  if (typeof value === "object") return JSON.stringify(value);
  const text = String(value);
  return /\s/.test(text) ? JSON.stringify(text) : text;
}

/**
 * Log legible en consola + una línea JSON por evento en data/actions.log.
 * El archivo rota a actions.log.1 al pasar 1 MB.
 */
function createAudit(dir: string): (event: AuditEvent) => void {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, "actions.log");
  let writes = 0;
  let queue: Promise<void> = Promise.resolve();

  const rotate = async (): Promise<void> => {
    writes += 1;
    if (writes % CHECK_EVERY !== 0) return;
    try {
      const info = await stat(file);
      if (info.size < MAX_BYTES) return;
      await rename(file, `${file}.1`);
    } catch {
      // el archivo todavía no existe o no se puede rotar: seguimos escribiendo
    }
  };

  return (event: AuditEvent): void => {
    const { kind, ...rest } = event;
    const summary = Object.entries(rest)
      .map(([key, value]) => `${key}=${format(value)}`)
      .join(" ");

    logger.info(summary ? `${kind} ${summary}` : kind);

    const line = JSON.stringify({ at: new Date().toISOString(), kind, ...rest });
    // Encadenamos las escrituras para que el archivo quede en orden.
    queue = queue.then(() => appendFile(file, `${line}\n`, "utf8")).catch(() => {});
    void rotate();
  };
}

export const audit = createAudit(config.dataDir);
