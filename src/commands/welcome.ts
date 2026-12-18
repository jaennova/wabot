import { config } from "../config.js";
import { isGroupAdmin } from "../permissions.js";
import { parseTime } from "../schedule.js";
import type { GroupSettings } from "../store.js";
import { defaultFarewell, defaultWelcome } from "../template.js";
import type { Command } from "../types.js";
import { parseOnOff } from "./moderation.js";

function messageConfig(options: {
  name: string;
  english: string;
  short: string[];
  key: "welcome" | "farewell";
  textKey: "welcomeText" | "farewellText";
  label: string;
  defaultText: string;
}): Command {
  return {
    name: options.name,
    english: options.english,
    short: options.short,
    description: `Activa o edita el mensaje de ${options.label.toLowerCase()}`,
    usage: "on|off|set <texto>|reset",
    category: "grupo",
    groupOnly: true,
    adminOnly: true,
    run: async (ctx) => {
      const settings = ctx.store.group(ctx.jid);
      const action = (ctx.args[0] ?? "").toLowerCase();

      if (!action) {
        const state = settings[options.key] ? "activado" : "desactivado";
        const text = settings[options.textKey] ?? options.defaultText;
        await ctx.reply(
          `${options.label}: ${state}\nTexto: ${text}\nVariables: {user} {grupo} {miembros}`,
        );
        return;
      }

      const value = parseOnOff(action);
      if (value !== null) {
        await ctx.store.updateGroup(ctx.jid, { [options.key]: value } as Partial<GroupSettings>);
        ctx.log(`${options.label}: ${value ? "activado" : "desactivado"}`);
        await ctx.reply(`${options.label}: ${value ? "activado" : "desactivado"}`);
        return;
      }

      if (action === "set" || action === "texto" || action === "text") {
        const text = ctx.args.slice(1).join(" ").trim();
        if (!text) {
          await ctx.reply("Escribe el texto después de set.");
          return;
        }
        await ctx.store.updateGroup(ctx.jid, { [options.textKey]: text } as Partial<GroupSettings>);
        ctx.log("texto actualizado");
        await ctx.reply("Listo.");
        return;
      }

      if (action === "reset") {
        await ctx.store.updateGroup(ctx.jid, { [options.textKey]: undefined } as Partial<GroupSettings>);
        ctx.log("texto restablecido");
        await ctx.reply("Texto restablecido.");
        return;
      }

      await ctx.reply(`Uso: ${ctx.prefix}${options.name} on|off|set <texto>|reset`);
    },
  };
}

export const welcome = messageConfig({
  name: "bienvenida",
  english: "welcome",
  short: ["b"],
  key: "welcome",
  textKey: "welcomeText",
  label: "Bienvenida",
  defaultText: defaultWelcome,
});

export const farewell = messageConfig({
  name: "despedida",
  english: "farewell",
  short: ["d"],
  key: "farewell",
  textKey: "farewellText",
  label: "Despedida",
  defaultText: defaultFarewell,
});

export const rules: Command = {
  name: "reglas",
  english: "rules",
  short: ["r"],
  description: "Muestra o define las reglas del grupo",
  usage: "[set <texto> | off]",
  category: "grupo",
  groupOnly: true,
  run: async (ctx) => {
    const settings = ctx.store.group(ctx.jid);
    const action = (ctx.args[0] ?? "").toLowerCase();

    if (!action) {
      await ctx.reply(settings.rules || config.defaultRules || "El grupo no tiene reglas definidas.");
      return;
    }

    if (!isGroupAdmin(ctx.group, ctx.senderIds)) {
      await ctx.reply("Necesitas ser administrador del grupo.");
      return;
    }

    if (action === "set") {
      const text = ctx.args.slice(1).join(" ").trim();
      if (!text) {
        await ctx.reply("Escribe las reglas después de set.");
        return;
      }
      await ctx.store.updateGroup(ctx.jid, { rules: text });
      ctx.log("reglas actualizadas");
      await ctx.reply("Reglas guardadas.");
      return;
    }

    if (action === "off" || action === "clear") {
      await ctx.store.updateGroup(ctx.jid, { rules: undefined });
      ctx.log("reglas borradas");
      await ctx.reply("Reglas borradas.");
      return;
    }

    await ctx.reply(`Uso: ${ctx.prefix}${ctx.command} [set <texto> | off]`);
  },
};

export const schedule: Command = {
  name: "horario",
  english: "schedule",
  short: ["hr"],
  description: "Cierra y abre el grupo a horas fijas",
  usage: "[close open | off]",
  category: "grupo",
  groupOnly: true,
  adminOnly: true,
  run: async (ctx) => {
    const settings = ctx.store.group(ctx.jid);
    const action = (ctx.args[0] ?? "").toLowerCase();

    if (!action) {
      await ctx.reply(
        settings.schedule
          ? `Horario: cierra ${settings.schedule.close}, abre ${settings.schedule.open}.`
          : `Sin horario. Usa ${ctx.prefix}${ctx.command} 23:00 08:00 o ${ctx.prefix}${ctx.command} off.`,
      );
      return;
    }

    if (action === "off") {
      await ctx.store.updateGroup(ctx.jid, { schedule: undefined });
      ctx.log("horario desactivado");
      await ctx.reply("Horario desactivado.");
      return;
    }

    const close = parseTime(action);
    const openRaw = (ctx.args[1] ?? "").trim();
    const open = parseTime(openRaw);
    if (close === null || open === null) {
      await ctx.reply(`Usa ${ctx.prefix}${ctx.command} 23:00 08:00 o ${ctx.prefix}${ctx.command} off.`);
      return;
    }
    if (close === open) {
      await ctx.reply("La hora de cierre y la de apertura no pueden ser iguales.");
      return;
    }

    await ctx.store.updateGroup(ctx.jid, { schedule: { close: action, open: openRaw } });
    ctx.log("horario configurado", { close: action, open: openRaw });
    await ctx.reply(`Horario: cierra ${action}, abre ${openRaw}.`);
  },
};
