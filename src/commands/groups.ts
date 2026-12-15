import { invalidateGroup } from "../groups.js";
import { contextInfoOf, onlyDigits, phoneJid } from "../jid.js";
import type { Command, CommandContext } from "../types.js";

/** Mencionados, respondido y números escritos a mano. */
function targets(ctx: CommandContext): string[] {
  const info = contextInfoOf(ctx.msg);
  const mentioned = info?.mentionedJid ?? [];
  const quoted = info?.participant;
  const fromArgs = ctx.args.filter((arg) => /^\d{8,}$/.test(arg)).map((arg) => phoneJid(arg));

  const found = new Set<string>([...mentioned, ...fromArgs]);
  if (quoted) found.add(quoted);

  const self = ctx.sock.user?.id;
  return [...found].filter((jid) => !ctx.senderIds.has(jid) && jid !== self);
}

const noTarget = "Mencioná a alguien, respondé a su mensaje o escribí su número.";

async function apply(
  ctx: CommandContext,
  action: "add" | "remove" | "promote" | "demote",
  done: string,
): Promise<void> {
  const jids = targets(ctx);
  if (jids.length === 0) {
    await ctx.reply(noTarget);
    return;
  }

  const results = await ctx.sock.groupParticipantsUpdate(ctx.jid, jids, action);
  invalidateGroup(ctx.jid);

  const ok = results.filter((result) => result.status === "200").length;
  const failed = results.filter((result) => result.status !== "200");

  ctx.log(done, { ok, failed: failed.length, action });

  const lines = [`${done}: ${ok}/${results.length}`];
  if (failed.length > 0) {
    lines.push(`Fallaron ${failed.length} (${[...new Set(failed.map((f) => f.status))].join(", ")})`);
  }
  await ctx.reply(lines.join("\n"));
}

const groupBase = { groupOnly: true, adminOnly: true } as const;

export const kick: Command = {
  ...groupBase,
  botAdmin: true,
  name: "expulsar",
  aliases: ["kick", "ban"],
  description: "Saca a alguien del grupo",
  usage: "<@mención | respondido | número>",
  category: "grupo",
  run: (ctx) => apply(ctx, "remove", "Expulsados"),
};

export const promote: Command = {
  ...groupBase,
  botAdmin: true,
  name: "ascender",
  aliases: ["promote"],
  description: "Hace admin a alguien",
  usage: "<@mención | respondido>",
  category: "grupo",
  run: (ctx) => apply(ctx, "promote", "Ascendidos"),
};

export const demote: Command = {
  ...groupBase,
  botAdmin: true,
  name: "degradar",
  aliases: ["demote"],
  description: "Le quita el admin a alguien",
  usage: "<@mención | respondido>",
  category: "grupo",
  run: (ctx) => apply(ctx, "demote", "Degradados"),
};

export const add: Command = {
  ...groupBase,
  botAdmin: true,
  name: "agregar",
  aliases: ["add"],
  description: "Agrega a alguien al grupo",
  usage: "<número con código de país>",
  category: "grupo",
  run: (ctx) => apply(ctx, "add", "Agregados"),
};

export const del: Command = {
  ...groupBase,
  botAdmin: true,
  name: "borrar",
  aliases: ["del", "delete"],
  description: "Borra el mensaje al que respondés",
  category: "grupo",
  run: async (ctx) => {
    const info = contextInfoOf(ctx.msg);
    if (!info?.stanzaId) {
      await ctx.reply("Respondé al mensaje que querés borrar.");
      return;
    }

    await ctx.sock.sendMessage(ctx.jid, {
      delete: { remoteJid: ctx.jid, fromMe: false, id: info.stanzaId, participant: info.participant },
    });
  },
};

export const close: Command = {
  ...groupBase,
  name: "cerrar",
  aliases: ["mute"],
  description: "Solo admins pueden escribir",
  category: "grupo",
  run: async (ctx) => {
    await ctx.sock.groupSettingUpdate(ctx.jid, "announcement");
    await ctx.reply("Grupo cerrado: solo administradores pueden escribir.");
  },
};

export const open: Command = {
  ...groupBase,
  name: "abrir",
  aliases: ["unmute"],
  description: "Todos pueden escribir",
  category: "grupo",
  run: async (ctx) => {
    await ctx.sock.groupSettingUpdate(ctx.jid, "not_announcement");
    await ctx.reply("Grupo abierto: todos pueden escribir.");
  },
};

export const info: Command = {
  ...groupBase,
  name: "info",
  aliases: ["groupinfo"],
  description: "Ficha del grupo",
  category: "grupo",
  run: async (ctx) => {
    const group = ctx.group;
    if (!group) {
      await ctx.reply("No pude leer la información del grupo.");
      return;
    }

    const admins = group.participants.filter((p) => p.admin === "admin" || p.admin === "superadmin").length;
    const created = group.creation ? new Date(group.creation * 1000).toLocaleDateString("es") : "—";

    const lines = [
      `*${group.subject}*`,
      `• Miembros: ${group.participants.length} (${admins} admins)`,
      `• Creado: ${created}`,
      `• Dueño: ${group.owner ? `+${onlyDigits(group.owner)}` : "—"}`,
    ];
    if (group.desc) lines.push("", group.desc);

    await ctx.reply(lines.join("\n"));
  },
};

export const link: Command = {
  ...groupBase,
  name: "enlace",
  aliases: ["link", "invite"],
  description: "Enlace de invitación del grupo",
  category: "grupo",
  run: async (ctx) => {
    const code = await ctx.sock.groupInviteCode(ctx.jid);
    await ctx.reply(code ? `https://chat.whatsapp.com/${code}` : "No pude obtener el enlace.");
  },
};

export const setName: Command = {
  ...groupBase,
  name: "nombre",
  aliases: ["setname"],
  description: "Cambia el nombre del grupo",
  usage: "<nuevo nombre>",
  category: "grupo",
  run: async (ctx) => {
    const name = ctx.args.join(" ").trim();
    if (!name) {
      await ctx.reply("Escribí el nuevo nombre.");
      return;
    }
    await ctx.sock.groupUpdateSubject(ctx.jid, name);
    invalidateGroup(ctx.jid);
    await ctx.reply("Listo.");
  },
};

export const setDescription: Command = {
  ...groupBase,
  name: "descripcion",
  aliases: ["setdesc"],
  description: "Cambia la descripción del grupo",
  usage: "<texto>",
  category: "grupo",
  run: async (ctx) => {
    const description = ctx.args.join(" ").trim();
    await ctx.sock.groupUpdateDescription(ctx.jid, description || undefined);
    invalidateGroup(ctx.jid);
    await ctx.reply("Listo.");
  },
};
