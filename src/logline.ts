export interface LogEvent {
  kind: string;
  [key: string]: unknown;
}

function formatValue(value: unknown): string {
  if (value === undefined || value === null) return "-";
  if (Array.isArray(value)) return value.join(",");
  if (typeof value === "object") return JSON.stringify(value);
  const text = String(value);
  return /\s/.test(text) ? JSON.stringify(text) : text;
}

/**
 * Línea legible para consola. El nombre del grupo va primero como `GRUPO=...`
 * y en los comandos no se repite la palabra `command` (el campo `command=...`
 * ya lo indica).
 */
export function formatAuditEvent(event: LogEvent): string {
  const { kind, group, ...rest } = event;
  const parts: string[] = [];
  const groupName = typeof group === "string" ? group.trim() : "";
  if (groupName) parts.push(`GRUPO=${formatValue(groupName)}`);

  for (const [key, value] of Object.entries(rest)) {
    parts.push(`${key}=${formatValue(value)}`);
  }

  const label = kind === "command" ? "" : kind;
  return [label, parts.join(" ")].filter(Boolean).join(" ");
}
