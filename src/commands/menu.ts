import type { Command, CommandCategory } from "../types.js";

interface CategoryInfo {
  id: CommandCategory;
  label: string;
  emoji: string;
  keywords: readonly string[];
}

const categories: readonly CategoryInfo[] = [
  { id: "info", label: "Información", emoji: "ℹ️", keywords: ["info", "informacion", "information"] },
  { id: "grupo", label: "Grupos", emoji: "👥", keywords: ["grupo", "grupos", "group", "groups"] },
  { id: "moderacion", label: "Moderación", emoji: "🛡️", keywords: ["moderacion", "moderation", "mod"] },
  { id: "stickers", label: "Stickers", emoji: "🎨", keywords: ["stickers", "sticker", "figuritas"] },
  { id: "utilidad", label: "Utilidades", emoji: "🧰", keywords: ["utilidad", "utilidades", "utility", "utiles"] },
];

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function selectCategories(filter: string): CategoryInfo[] {
  if (!filter) return [...categories];
  const needle = normalize(filter);
  return categories.filter(
    (category) =>
      normalize(category.label).startsWith(needle) ||
      category.keywords.some((keyword) => keyword.startsWith(needle)),
  );
}

export interface MenuOptions {
  commands: readonly Command[];
  prefix: string;
  isGroup: boolean;
  filter: string;
  greetingName?: string;
}

export function renderMenu(options: MenuOptions): string | null {
  const selected = selectCategories(options.filter);
  if (selected.length === 0) return null;

  const visible = options.commands.filter((command) => options.isGroup || !command.groupOnly);
  const name = options.greetingName?.trim();
  const lines: string[] = [
    "╭━━〔 🤖 *WABOT* 〕━━╮",
    name ? `┃ 👋 Hola, *${name}*` : "┃ 👋 Hola",
    `┃ 📜 ${visible.length} comandos · ⚙️ Prefijo: \`${options.prefix}\``,
    "╰━━━━━━━━━━━━━━━━━━╯",
    "",
  ];

  for (const category of selected) {
    const items = visible
      .filter((command) => command.category === category.id)
      .sort((a, b) => a.name.localeCompare(b.name));

    if (items.length === 0) continue;

    lines.push(`┏━〔 ${category.emoji} *${category.label.toUpperCase()}* 〕`);
    for (const command of items) {
      const aliases = [command.english, ...(command.short ?? [])]
        .filter((alias) => alias.toLowerCase() !== command.name.toLowerCase())
        .map((alias) => `${options.prefix}${alias}`)
        .join(" · ");
      const usage = command.usage ? ` _${command.usage}_` : "";
      const aliasPart = aliases ? ` _(${aliases})_` : "";
      lines.push(`┃ ▸ \`${options.prefix}${command.name}\`${aliasPart} — ${command.description}${usage}`);
    }
    lines.push("┗━━━━━━━━━━━━━━━━━━━━", "");
  }

  const notes: string[] = [];
  if (!options.isGroup) {
    notes.push("_Los comandos de grupo aparecen solo dentro de un grupo._");
  }
  if (selected.length > 1) {
    notes.push(`💡 _Filtrá con_ \`${options.prefix}menu <categoría>\`: ${categories.map((category) => `\`${category.id}\``).join(" · ")}`);
  } else {
    notes.push(`💡 _Quitá el filtro con_ \`${options.prefix}menu\` _para ver todo._`);
  }

  lines.push(notes.map((note) => `> ${note}`).join("\n"));

  return lines.join("\n").trim();
}

export const menu: Command = {
  name: "menu",
  english: "help",
  short: ["h"],
  description: "Muestra los comandos",
  usage: "[categoría]",
  category: "info",
  run: async ({ reply, commands, prefix, isGroup, args, msg }) => {
    const body = renderMenu({
      commands,
      prefix,
      isGroup,
      filter: args[0] ?? "",
      greetingName: msg.pushName ?? undefined,
    });

    if (!body) {
      const options = categories.map((category) => `\`${category.id}\``).join(", ");
      await reply(`No conozco esa categoría. Probá: ${options}.`);
      return;
    }

    await reply(body);
  },
};
