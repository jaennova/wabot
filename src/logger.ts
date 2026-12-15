import { config } from "./config.js";

type Level = "debug" | "info" | "warn" | "error";

const priority: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

export interface Logger {
  debug: (...args: unknown[]) => void;
  info: (...args: unknown[]) => void;
  warn: (...args: unknown[]) => void;
  error: (...args: unknown[]) => void;
}

const asLevel = (value: string): Level =>
  value === "debug" || value === "info" || value === "warn" || value === "error" ? value : "info";

export function createLogger(name: string, level: string = "info"): Logger {
  const min = priority[asLevel(level)];

  const write = (current: Level, args: unknown[]): void => {
    if (priority[current] < min) return;
    const time = new Date().toISOString().slice(11, 19);
    const tag = current.toUpperCase().padEnd(5);
    const sink = current === "debug" ? console.log : console[current];
    sink(`${time} ${tag} [${name}]`, ...args);
  };

  return {
    debug: (...args) => write("debug", args),
    info: (...args) => write("info", args),
    warn: (...args) => write("warn", args),
    error: (...args) => write("error", args),
  };
}

export const logger = createLogger(config.botName, config.logLevel);
