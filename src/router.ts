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

export function findCommand(commands: readonly Command[], name: string): Command | undefined {
  const needle = name.toLowerCase();
  return commands.find((command) => command.name === needle || command.aliases?.includes(needle));
}
