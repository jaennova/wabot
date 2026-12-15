import type { Command, CommandCategory } from "../types.js";

const categoryOrder: readonly CommandCategory[] = ["info", "grupo", "moderacion", "stickers"];

const categoryLabel: Record<CommandCategory, string> = {
  info: "Información",
  grupo: "Grupos",
  moderacion: "Moderación",
  stickers: "Stickers",
};

export const menu: Command = {
  name: "menu",
  aliases: ["help", "ayuda"],
  description: "Muestra los comandos disponibles",
  category: "info",
  run: async ({ reply, commands, prefix, isGroup }) => {
    const lines: string[] = ["*Comandos*", ""];

    for (const category of categoryOrder) {
      const items = commands
        .filter((command) => command.category === category)
        .filter((command) => isGroup || !command.groupOnly)
        .sort((a, b) => a.name.localeCompare(b.name));

      if (items.length === 0) continue;

      lines.push(`*${categoryLabel[category]}*`);
      for (const command of items) {
        const usage = command.usage ? ` ${command.usage}` : "";
        lines.push(`• ${prefix}${command.name}${usage} — ${command.description}`);
      }
      lines.push("");
    }

    lines.push(`Prefijos: ${prefix}`);
    await reply(lines.join("\n").trim());
  },
};
