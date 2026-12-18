import { normalizeText } from "../moderation.js";
import { contextInfoOf, phoneJid } from "../jid.js";
import type { Command, CommandContext } from "../types.js";

function targetOf(ctx: CommandContext): string | undefined {
  const info = contextInfoOf(ctx.msg);
  const mentioned = info?.mentionedJid?.[0];
  const quoted = info?.participant;
  const arg = ctx.args.find((value) => /^\d{8,}$/.test(value));
  return mentioned ?? quoted ?? (arg ? phoneJid(arg) : undefined);
}

export function parseOnOff(value: string | undefined): boolean | null {
  if (!value) return null;
  const normalized = normalizeText(value);
  if (["on", "si", "1", "true", "activar", "activado"].includes(normalized)) return true;
  if (["off", "no", "0", "false", "desactivar", "desactivado"].includes(normalized)) return false;
  return null;
}

type ToggleKey = "antilink" | "antiflood" | "antibadword";

function groupToggle(options: {
  name: string;
  english: string;
  short: string[];
  key: ToggleKey;
  label: string;
  description: string;
}): Command {
  return {
    name: options.name,
    english: options.english,
    short: options.short,
    description: options.description,
    usage: "on|off",
    category: "moderacion",
    groupOnly: true,
    adminOnly: true,
    run: async (ctx) => {
      const value = parseOnOff(ctx.args[0]);
      if (value === null) {
        await ctx.reply(`Usa ${ctx.prefix}${options.name} on u off.`);
        return;
      }
      await ctx.store.updateGroup(ctx.jid, { [options.key]: value });
      ctx.log(`${options.label}: ${value ? "activado" : "desactivado"}`);
      await ctx.reply(`${options.label}: ${value ? "activado" : "desactivado"}`);
    },
  };
}

export const antilink = groupToggle({
  name: "antilink",
  english: "antilink",
  short: ["al"],
  key: "antilink",
  label: "Antilink",
  description: "Borra links y advierte (expulsa al llegar al límite)",
});

export const antiflood = groupToggle({
  name: "antiflood",
  english: "antiflood",
  short: ["afl"],
  key: "antiflood",
  label: "Antiflood",
  description: "Borra y advierte por ráfagas de mensajes",
});

export const antibadword = groupToggle({
  name: "antibadword",
  english: "antibadword",
  short: ["abw"],
  key: "antibadword",
  label: "Antibadword",
  description: "Borra y advierte por palabras de la lista",
});

export const badword: Command = {
  name: "badword",
  english: "badword",
  short: ["bw"],
  description: "Administra la lista de palabras prohibidas",
  usage: "add|del|list [palabra]",
  category: "moderacion",
  groupOnly: true,
  adminOnly: true,
  run: async (ctx) => {
    const [action, ...rest] = ctx.args;
    const word = rest.join(" ").trim();
    const settings = ctx.store.group(ctx.jid);

    if (action === "list" || action === "lista") {
      await ctx.reply(settings.badwords.length > 0 ? settings.badwords.join(", ") : "La lista está vacía.");
      return;
    }

    if (action !== "add" && action !== "del" && action !== "borrar") {
      await ctx.reply(`Uso: ${ctx.prefix}badword add|del|list [palabra]`);
      return;
    }

    if (!word) {
      await ctx.reply("Falta la palabra.");
      return;
    }

    const exists = settings.badwords.some((item) => normalizeText(item) === normalizeText(word));

    if (action === "add") {
      if (exists) {
        await ctx.reply("Ya está en la lista.");
        return;
      }
      await ctx.store.updateGroup(ctx.jid, { badwords: [...settings.badwords, word] });
      ctx.log("palabra agregada", { word });
      await ctx.reply("Agregada.");
      return;
    }

    if (!exists) {
      await ctx.reply("No está en la lista.");
      return;
    }
    await ctx.store.updateGroup(ctx.jid, {
      badwords: settings.badwords.filter((item) => normalizeText(item) !== normalizeText(word)),
    });
    ctx.log("palabra quitada", { word });
    await ctx.reply("Quitada.");
  },
};

async function kick(ctx: CommandContext, target: string): Promise<boolean> {
  try {
    const results = await ctx.sock.groupParticipantsUpdate(ctx.jid, [target], "remove");
    return results.some((result) => result.status === "200");
  } catch {
    return false;
  }
}

export const warn: Command = {
  name: "warn",
  english: "warn",
  short: ["w"],
  description: "Suma una advertencia (expulsa al llegar al límite)",
  usage: "<@mención | respondido> [motivo]",
  category: "moderacion",
  groupOnly: true,
  adminOnly: true,
  run: async (ctx) => {
    const target = targetOf(ctx);
    if (!target) {
      await ctx.reply("¿A quién? Menciona o responde a su mensaje.");
      return;
    }

    const settings = ctx.store.group(ctx.jid);
    const total = await ctx.store.addWarning(ctx.jid, target, 1);
    const mention = `@${target.split("@")[0]}`;
    ctx.log("advertencia", { target, total });

    if (total >= settings.warnLimit) {
      const removed = await kick(ctx, target);
      if (removed) await ctx.store.resetWarnings(ctx.jid, target);
      await ctx.sock.sendMessage(ctx.jid, {
        text: removed
          ? `${mention} expulsado por llegar a ${settings.warnLimit} advertencias.`
          : `${mention} llegó a ${settings.warnLimit} advertencias, pero no pude expulsarlo.`,
        mentions: [target],
      });
      return;
    }

    await ctx.sock.sendMessage(ctx.jid, {
      text: `${mention} advertencia ${total}/${settings.warnLimit}.`,
      mentions: [target],
    });
  },
};

export const unwarn: Command = {
  name: "unwarn",
  english: "unwarn",
  short: ["uw"],
  description: "Quita una advertencia",
  usage: "<@mención | respondido>",
  category: "moderacion",
  groupOnly: true,
  adminOnly: true,
  run: async (ctx) => {
    const target = targetOf(ctx);
    if (!target) {
      await ctx.reply("¿A quién? Menciona o responde a su mensaje.");
      return;
    }
    await ctx.store.addWarning(ctx.jid, target, -1);
    const total = ctx.store.group(ctx.jid).warnings[target] ?? 0;
    ctx.log("advertencia quitada", { target, total });
    await ctx.reply(`@${target.split("@")[0]} queda con ${total} advertencia(s).`);
  },
};

export const warns: Command = {
  name: "warns",
  english: "warns",
  short: ["ws"],
  description: "Muestra las advertencias",
  usage: "[@mención]",
  category: "moderacion",
  groupOnly: true,
  run: async (ctx) => {
    const target = targetOf(ctx) ?? [...ctx.senderIds].find((id) => id.endsWith("@s.whatsapp.net"));
    if (!target) {
      await ctx.reply("No pude identificar a la persona.");
      return;
    }
    const settings = ctx.store.group(ctx.jid);
    const total = settings.warnings[target] ?? 0;
    await ctx.reply(`@${target.split("@")[0]}: ${total}/${settings.warnLimit} advertencias.`);
  },
};

export const warnLimit: Command = {
  name: "warnlimit",
  english: "warnlimit",
  short: ["wl"],
  description: "Cambia el límite de advertencias antes de expulsar",
  usage: "<1-10>",
  category: "moderacion",
  groupOnly: true,
  adminOnly: true,
  run: async (ctx) => {
    const value = Number.parseInt(ctx.args[0] ?? "", 10);
    if (!Number.isFinite(value) || value < 1 || value > 10) {
      await ctx.reply("Escribe un número entre 1 y 10.");
      return;
    }
    await ctx.store.updateGroup(ctx.jid, { warnLimit: value });
    ctx.log("límite de advertencias", { value });
    await ctx.reply(`Límite: ${value} advertencias.`);
  },
};

export const anticall: Command = {
  name: "anticall",
  english: "anticall",
  short: ["ac"],
  description: "Rechaza llamadas entrantes",
  usage: "on|off",
  category: "moderacion",
  ownerOnly: true,
  run: async (ctx) => {
    const value = parseOnOff(ctx.args[0]);
    if (value === null) {
      await ctx.reply(`Usa ${ctx.prefix}anticall on u off.`);
      return;
    }
    await ctx.store.updateGlobal({ anticall: value });
    ctx.log(`anticall: ${value ? "activado" : "desactivado"}`);
    await ctx.reply(`Anticall: ${value ? "activado" : "desactivado"}`);
  },
};

export const mode: Command = {
  name: "modo",
  english: "mode",
  short: ["m"],
  description: "Quién puede usar comandos: public, admin o private",
  usage: "<public|admin|private>",
  category: "info",
  ownerOnly: true,
  run: async (ctx) => {
    const value = (ctx.args[0] ?? "").toLowerCase();
    if (value !== "public" && value !== "admin" && value !== "private") {
      await ctx.reply(`Modo actual: ${ctx.store.global().mode}. Usa public, admin o private.`);
      return;
    }
    await ctx.store.updateGlobal({ mode: value });
    ctx.log(`modo: ${value}`);
    await ctx.reply(`Modo: ${value}`);
  },
};
