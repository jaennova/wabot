export interface LogSummary {
  total: number;
  commands: Record<string, number>;
  actions: number;
  denied: number;
  errors: number;
}

export function summarizeLog(lines: readonly string[]): LogSummary {
  const summary: LogSummary = { total: 0, commands: {}, actions: 0, denied: 0, errors: 0 };

  for (const line of lines) {
    if (!line.trim()) continue;
    let entry: Record<string, unknown>;
    try {
      entry = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }

    const kind = entry.kind;
    if (kind === "command" && typeof entry.command === "string") {
      summary.total += 1;
      summary.commands[entry.command] = (summary.commands[entry.command] ?? 0) + 1;
    } else if (kind === "action") {
      summary.actions += 1;
    } else if (kind === "denied") {
      summary.denied += 1;
    } else if (kind === "error") {
      summary.errors += 1;
    }
  }

  return summary;
}

export function formatLogLine(line: string): string {
  try {
    const entry = JSON.parse(line) as Record<string, unknown>;
    const { at, kind, ...rest } = entry;
    const time = typeof at === "string" ? new Date(at).toLocaleTimeString("es", { hour12: false }) : "--:--:--";
    const details = Object.entries(rest)
      .map(([key, value]) => `${key}=${typeof value === "string" ? value : JSON.stringify(value)}`)
      .join(" ");
    return `${time} ${String(kind ?? "log")}${details ? ` ${details}` : ""}`;
  } catch {
    return line;
  }
}
