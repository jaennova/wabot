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
  english: "kick",
  short: ["k"],
  description: "Saca a alguien del grupo",
  usage: "<@mención | respondido | número>",
  category: "grupo",
  run: (ctx) => apply(ctx, "remove", "Expulsados"),
};

export const promote: Command = {
  ...groupBase,
  botAdmin: true,
  name: "ascender",
  english: "promote",
  short: ["pr"],
  description: "Hace admin a alguien",
  usage: "<@mención | respondido>",
  category: "grupo",
  run: (ctx) => apply(ctx, "promote", "Ascendidos"),
};

export const demote: Command = {
  ...groupBase,
  botAdmin: true,
  name: "degradar",
  english: "demote",
  short: ["dg"],
  description: "Le quita el admin a alguien",
  usage: "<@mención | respondido>",
  category: "grupo",
  run: (ctx) => apply(ctx, "demote", "Degradados"),
};

export const add: Command = {
  ...groupBase,
  botAdmin: true,
  name: "agregar",
  english: "add",
  short: ["ag"],
  description: "Agrega a alguien al grupo",
  usage: "<número con código de país>",
  category: "grupo",
  run: (ctx) => apply(ctx, "add", "Agregados"),
};

export const del: Command = {
  ...groupBase,
  botAdmin: true,
  name: "borrar",
  english: "delete",
  short: ["e"],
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
  english: "mute",
  short: ["c"],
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
  english: "unmute",
  short: ["o"],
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
  english: "groupinfo",
  short: ["i"],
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
  english: "invite",
  short: ["inv"],
  description: "Enlace de invitación del grupo (rotar para generar uno nuevo)",
  usage: "[rotar]",
  category: "grupo",
  run: async (ctx) => {
    const action = (ctx.args[0] ?? "").toLowerCase();

    if (["rotar", "reset", "revoke", "new"].includes(action)) {
      try {
        const code = await ctx.sock.groupRevokeInvite(ctx.jid);
        ctx.log("enlace rotado");
        await ctx.reply(
          code ? `Nuevo enlace: https://chat.whatsapp.com/${code}` : "Listo, el enlace anterior quedó invalidado.",
        );
      } catch {
        await ctx.reply("No pude rotar el enlace. Asegurate de que el bot sea administrador.");
      }
      return;
    }

    const code = await ctx.sock.groupInviteCode(ctx.jid);
    await ctx.reply(code ? `https://chat.whatsapp.com/${code}` : "No pude obtener el enlace.");
  },
};

export const setName: Command = {
  ...groupBase,
  name: "nombre",
  english: "setname",
  short: ["n"],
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
  english: "setdesc",
  short: ["ds"],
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
