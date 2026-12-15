import type { Command, CommandCategory } from "../types.js";

const categories: readonly CommandCategory[] = ["info", "grupo", "moderacion", "stickers", "utilidad"];

const labels: Record<CommandCategory, string> = {
  info: "Información",
  grupo: "Grupos",
  moderacion: "Moderación",
  stickers: "Stickers",
  utilidad: "Utilidades",
};

export const menu: Command = {
  name: "menu",
  english: "help",
  short: ["h"],
  description: "Muestra los comandos",
  usage: "[categoría]",
  category: "info",
  run: async ({ reply, commands, prefix, isGroup, args }) => {
    const filter = (args[0] ?? "").toLowerCase();
    const selected = filter
      ? categories.filter((category) => category === filter || labels[category].toLowerCase().startsWith(filter))
      : categories;

    if (selected.length === 0) {
      await reply(`No conozco esa categoría. Probá: ${categories.join(", ")}.`);
      return;
    }

    const lines: string[] = ["*Comandos*", ""];

    for (const category of selected) {
      const items = commands
        .filter((command) => command.category === category)
        .filter((command) => isGroup || !command.groupOnly)
        .sort((a, b) => a.name.localeCompare(b.name));

      if (items.length === 0) continue;

      lines.push(`*${labels[category]}*`);
      for (const command of items) {
        const aliases = [command.english, ...(command.short ?? [])]
          .filter((alias) => alias !== command.name)
          .map((alias) => `${prefix}${alias}`)
          .join(", ");
        const usage = command.usage ? ` ${command.usage}` : "";
        lines.push(`• ${prefix}${command.name}${aliases ? ` (${aliases})` : ""}${usage} — ${command.description}`);
      }
      lines.push("");
    }

    lines.push(`Prefijos: ${prefix}`);
    await reply(lines.join("\n").trim());
  },
};
