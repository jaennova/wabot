import { config, type BotProfile } from "../config.js";
import type { Command, CommandCategory } from "../types.js";

/** Categorías visibles en cada enfoque. */
export const PROFILE_CATEGORIES: Record<BotProfile, readonly CommandCategory[]> = {
  grupos: ["info", "grupo", "moderacion", "stickers", "utilidad"],
  personal: ["info", "stickers", "utilidad"],
  empresa: ["info", "utilidad"],
};

export function isCommandAllowed(command: Command, profile: BotProfile = config.profile): boolean {
  return PROFILE_CATEGORIES[profile].includes(command.category);
}

export function filterCommandsForProfile(
  commands: readonly Command[],
  profile: BotProfile = config.profile,
): Command[] {
  return commands.filter((command) => isCommandAllowed(command, profile));
}
