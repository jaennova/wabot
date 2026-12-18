import { config, type BotProfile } from "../config.js";
import type { Command } from "../types.js";
import { isCommandAllowed } from "./availability.js";
import { COMMAND_CATEGORIES, selectCategories } from "./categories.js";

export interface MenuOptions {
  commands: readonly Command[];
  prefix: string;
  isGroup: boolean;
  filter: string;
  greetingName?: string;
  profile?: BotProfile;
}

interface VisibleOptions {
  commands: readonly Command[];
  isGroup: boolean;
  profile?: BotProfile;
}

function visibleCommands(options: VisibleOptions): Command[] {
  const profile = options.profile ?? config.profile;
  return options.commands.filter(
    (command) => (options.isGroup || !command.groupOnly) && isCommandAllowed(command, profile),
  );
}

export function availableCategories(options: VisibleOptions) {
  const visible = visibleCommands(options);
  return COMMAND_CATEGORIES.filter((category) => visible.some((command) => command.category === category.id));
}

export function renderMenu(options: MenuOptions): string | null {
  const visible = visibleCommands(options);
  const categories = COMMAND_CATEGORIES.filter((category) =>
    visible.some((command) => command.category === category.id),
  );
  const selected = selectCategories(options.filter).filter((category) =>
    categories.some((candidate) => candidate.id === category.id),
  );
  if (selected.length === 0) return null;

  const name = options.greetingName?.trim();
  const lines: string[] = [
    `${config.botEmoji} *${config.botName}*`,
    name ? `> 👋 ${config.menuGreeting}, *${name}*` : `> 👋 ${config.menuGreeting}`,
    ...(config.menuIntro
      ? config.menuIntro.split("\n").map((line) => `> ${line}`)
      : []),
    `> 📜 *${visible.length} comandos* · ⚙️ Prefijo \`${options.prefix}\``,
    "",
  ];

  for (const category of selected) {
    const items = visible
      .filter((command) => command.category === category.id)
      .sort((a, b) => a.name.localeCompare(b.name));

    if (items.length === 0) continue;

    lines.push(`*${category.emoji} ${category.label}* · ${items.length}`);
    for (const command of items) {
      const aliases = [command.english, ...(command.short ?? [])]
        .filter((alias) => alias.toLowerCase() !== command.name.toLowerCase())
        .map((alias) => `${options.prefix}${alias}`)
        .join(" · ");
      const aliasPart = aliases ? ` · _(${aliases})_` : "";
      const usagePart = command.usage ? ` · _${command.usage}_` : "";
      lines.push(`> \`${options.prefix}${command.name}\` — ${command.description}${aliasPart}${usagePart}`);
    }
    lines.push("");
  }

  const notes: string[] = [];
  if (!options.isGroup) {
    notes.push("_Los comandos de grupo aparecen solo dentro de un grupo._");
  }
  if (selected.length > 1) {
    notes.push(
      `💡 _Filtra con_ \`${options.prefix}menu <categoría>\`: ${categories.map(
        (category) => `\`${category.id}\``,
      ).join(" · ")}`,
    );
  } else {
    notes.push(`💡 _Vuelve a_ \`${options.prefix}menu\` _para ver todo._`);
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
      const options = availableCategories({ commands, isGroup })
        .map((category) => `\`${category.id}\``)
        .join(", ");
      await reply(`No conozco esa categoría. Prueba: ${options}.`);
      return;
    }

    await reply(body);
  },
};
