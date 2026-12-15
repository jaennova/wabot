import type { Command } from "./types.js";

export interface ParsedCommand {
  command: string;
  args: string[];
}

export function parseCommand(text: string, prefixes: readonly string[]): ParsedCommand | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  const prefix = prefixes.find((candidate) => trimmed.startsWith(candidate));
  if (!prefix) return null;

  const rest = trimmed.slice(prefix.length).trim();
  if (!rest) return null;

  const [rawName, ...args] = rest.split(/\s+/);
  if (!rawName) return null;

  return { command: rawName.toLowerCase(), args };
}

/** Todas las formas con las que se puede invocar un comando. */
export function commandNames(command: Command): string[] {
  return [command.name, command.english, ...(command.short ?? [])];
}

export function findCommand(commands: readonly Command[], name: string): Command | undefined {
  const needle = name.toLowerCase();
  return commands.find((command) => commandNames(command).some((candidate) => candidate.toLowerCase() === needle));
}

/** Lanza si dos comandos comparten nombre, inglés o abreviatura. */
export function assertUniqueCommands(commands: readonly Command[]): void {
  const seen = new Map<string, string>();

  for (const command of commands) {
    for (const name of commandNames(command)) {
      const key = name.toLowerCase();
      const owner = seen.get(key);
      if (owner && owner !== command.name) {
        throw new Error(`alias duplicado: "${key}" lo usan ${owner} y ${command.name}`);
      }
      seen.set(key, command.name);
    }
  }
}
