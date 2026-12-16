import { assertUniqueCommands } from "../router.js";
import type { Command, CommandCategory } from "../types.js";

/**
 * Valida que cada comando esté en la categoría correcta y que ningún alias se
 * repita. Si algo está mal, el bot no arranca y el error dice cuál es el choque.
 */
export function defineCommands(
  groups: Partial<Record<CommandCategory, readonly Command[]>>,
): readonly Command[] {
  const all: Command[] = [];

  for (const [category, list] of Object.entries(groups) as [CommandCategory, readonly Command[]][]) {
    for (const command of list) {
      if (command.category !== category) {
        throw new Error(
          `el comando "${command.name}" declara categoría "${command.category}" pero está en el grupo "${category}"`,
        );
      }
      all.push(command);
    }
  }

  assertUniqueCommands(all);
  return all;
}
