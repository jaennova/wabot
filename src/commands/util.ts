import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import QRCode from "qrcode";
import { config } from "../config.js";
import { quotedTextOf } from "../jid.js";
import { parseDuration } from "../reminders.js";
import { formatLogLine, summarizeLog } from "../stats.js";
import { languageName, translateText } from "../translate.js";
import type { Command, CommandContext } from "../types.js";
import { fetchWeather, weatherInfo } from "../weather.js";
import { parseOnOff } from "./moderation.js";

const logPath = (): string => join(config.dataDir, "actions.log");

async function readLogLines(): Promise<string[]> {
  try {
    const raw = await readFile(logPath(), "utf8");
    return raw.split("\n").filter((line) => line.trim() !== "");
  } catch {
    return [];
  }
}

function formatDate(ms: number): string {
  return new Date(ms).toLocaleString("es", { dateStyle: "short", timeStyle: "short" });
}

function quote(text: string): string {
  return text
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");
}

export const reminder: Command = {
  name: "recordatorio",
  english: "reminder",
  short: ["rec"],
  description: "Programa un recordatorio en este chat",
  usage: "<tiempo> <texto> | list | del <id>",
  category: "utilidad",
  run: async (ctx) => {
    const [first = "", ...rest] = ctx.args;
    const action = first.toLowerCase();

    if (action === "list" || action === "lista") {
      const own = ctx.store
        .reminders()
        .filter((item) => item.chat === ctx.jid)
        .sort((a, b) => a.at - b.at);
      if (own.length === 0) {
        await ctx.reply("No hay recordatorios en este chat.");
        return;
      }
      const lines = own.map(
        (item) => `• \`${item.id.slice(0, 6)}\` — _${formatDate(item.at)}_ — ${item.text}`,
      );
      await ctx.reply(`⏰ *Recordatorios*\n${quote(lines.join("\n"))}`);
      return;
    }

    if (action === "del" || action === "delete" || action === "borrar" || action === "cancelar") {
      const wanted = (rest[0] ?? "").trim().toLowerCase();
      if (!wanted) {
        await ctx.reply(`Usá ${ctx.prefix}${ctx.command} del <id>.`);
        return;
      }
      const found = ctx.store
        .reminders()
        .find((item) => item.chat === ctx.jid && item.id.toLowerCase().startsWith(wanted));
      if (!found) {
        await ctx.reply("No encontré ese recordatorio.");
        return;
      }
      await ctx.store.removeReminder(found.id);
      ctx.log("recordatorio cancelado", { id: found.id });
      await ctx.reply(`Recordatorio cancelado:\n${quote(found.text)}`);
      return;
    }

    const duration = parseDuration(first);
    const text = rest.join(" ").trim();
    if (duration === null || !text) {
      await ctx.reply(`Usá ${ctx.prefix}${ctx.command} 10m <texto>. Ejemplos: 30s, 15m, 2h, 1d.`);
      return;
    }
    if (duration > 365 * 86_400_000) {
      await ctx.reply("El recordatorio es demasiado lejano (máximo 1 año).");
      return;
    }

    const at = Date.now() + duration;
    const user =
      [...ctx.senderIds].find((id) => id.endsWith("@s.whatsapp.net")) ?? [...ctx.senderIds][0] ?? undefined;
    const id = randomBytes(4).toString("hex");
    await ctx.store.addReminder({ id, chat: ctx.jid, user, text, at });
    ctx.log("recordatorio programado", { id, at: new Date(at).toISOString() });
    await ctx.reply(`⏰ *Recordatorio programado*\n${quote(text)}\n\n_Te aviso el ${formatDate(at)}._`);
  },
};

export const stats: Command = {
  name: "estadisticas",
  english: "stats",
  short: ["ss"],
  description: "Muestra las estadísticas de uso del bot",
  category: "utilidad",
  run: async (ctx) => {
    const summary = summarizeLog(await readLogLines());
    if (summary.total === 0 && summary.actions === 0 && summary.denied === 0 && summary.errors === 0) {
      await ctx.reply("Todavía no hay actividad registrada.");
      return;
    }

    const top = Object.entries(summary.commands)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);

    const lines = [
      "📊 *Estadísticas*",
      `┃ ▸ Comandos usados: *${summary.total}*`,
      `┃ ▸ Acciones: *${summary.actions}*`,
      `┃ ▸ Denegados: *${summary.denied}*`,
      `┃ ▸ Errores: *${summary.errors}*`,
    ];

    if (top.length > 0) {
      const ranking = top.map(([name, count]) => `• \`${name}\`: ${count}`).join("\n");
      lines.push("", quote(`🏆 *Más usados*\n${ranking}`));
    }

    await ctx.reply(lines.join("\n"));
  },
};

export const logs: Command = {
  name: "logs",
  english: "logs",
  short: ["lg"],
  description: "Muestra las últimas líneas del log de acciones",
  usage: "[cantidad]",
  category: "utilidad",
  ownerOnly: true,
  run: async (ctx) => {
    const requested = Number.parseInt(ctx.args[0] ?? "", 10);
    const count = Number.isFinite(requested) ? Math.min(30, Math.max(1, Math.floor(requested))) : 10;
    const lines = await readLogLines();
    if (lines.length === 0) {
      await ctx.reply("No hay log todavía.");
      return;
    }

    const body = lines.slice(-count).map(formatLogLine).join("\n").replace(/```/g, "'''").slice(-3500);
    await ctx.reply(`📜 *Últimas ${Math.min(count, lines.length)} entradas*\n\n\`\`\`\n${body}\n\`\`\``);
  },
};

export const backup: Command = {
  name: "backup",
  english: "backup",
  short: ["bk"],
  description: "Envía la configuración (settings.json) a tu privado",
  category: "utilidad",
  ownerOnly: true,
  run: async (ctx) => {
    await ctx.store.flush();
    const buffer = await readFile(join(config.dataDir, "settings.json"));
    const fileName = `wabot-settings-${new Date().toISOString().slice(0, 10)}.json`;
    const ownerJid = `${config.ownerNumber}@s.whatsapp.net`;
    const caption = "📦 *Backup de configuración de wabot*";

    try {
      await ctx.sock.sendMessage(ownerJid, {
        document: buffer,
        mimetype: "application/json",
        fileName,
        caption,
      });
      ctx.log("backup enviado al privado", { bytes: buffer.length });
      await ctx.reply("📦 Backup enviado a tu privado.");
    } catch {
      ctx.log("backup enviado al chat actual", { bytes: buffer.length });
      await ctx.sock.sendMessage(
        ctx.jid,
        { document: buffer, mimetype: "application/json", fileName, caption },
        { quoted: ctx.msg },
      );
    }
  },
};

export const qr: Command = {
  name: "qr",
  english: "qr",
  short: ["q"],
  description: "Genera un código QR a partir de un texto o link",
  usage: "<texto o link>",
  category: "utilidad",
  run: async (ctx) => {
    const text = ctx.args.join(" ").trim();
    if (!text) {
      await ctx.reply(`Usá ${ctx.prefix}${ctx.command} <texto o link>.`);
      return;
    }

    const png = await QRCode.toBuffer(text, { type: "png", width: 512, margin: 2 });
    await ctx.sock.sendMessage(
      ctx.jid,
      { image: png, caption: `🔳 *QR generado*\n${quote(text.slice(0, 120))}` },
      { quoted: ctx.msg },
    );
    ctx.log("qr generado");
  },
};

export const weather: Command = {
  name: "clima",
  english: "weather",
  short: ["cl"],
  description: "Muestra el clima actual de una ciudad",
  usage: "<ciudad>",
  category: "utilidad",
  run: async (ctx) => {
    const city = ctx.args.join(" ").trim();
    if (!city) {
      await ctx.reply(`Usá ${ctx.prefix}${ctx.command} <ciudad>.`);
      return;
    }

    try {
      const report = await fetchWeather(city);
      if (!report) {
        await ctx.reply(`No encontré la ciudad *${city}*.`);
        return;
      }
      const info = weatherInfo(report.code);
      const lines = [
        `${info.emoji} *Clima en ${report.place}*`,
        quote(
          [
            `🌡️ Ahora: *${Math.round(report.temperature)}°C* (sensación ${Math.round(report.apparent)}°C)`,
            `💧 Humedad: ${Math.round(report.humidity)}%`,
            `💨 Viento: ${Math.round(report.wind)} km/h`,
            `🔺 Máx: ${Math.round(report.max)}°C · 🔻 Mín: ${Math.round(report.min)}°C`,
            `📝 ${info.label}`,
          ].join("\n"),
        ),
      ];
      await ctx.reply(lines.join("\n"));
      ctx.log("clima consultado", { city: report.place });
    } catch {
      await ctx.reply("No pude consultar el clima ahora. Probá de nuevo en un rato.");
    }
  },
};

const LANGUAGE_ALIASES: Record<string, string> = {
  espanol: "es",
  spanish: "es",
  ingles: "en",
  english: "en",
  portugues: "pt",
  portuguese: "pt",
  frances: "fr",
  french: "fr",
  aleman: "de",
  german: "de",
  italiano: "it",
  italian: "it",
  japones: "ja",
  japanese: "ja",
  coreano: "ko",
  korean: "ko",
  ruso: "ru",
  russian: "ru",
  chino: "zh",
  chinese: "zh",
  arabe: "ar",
  arabic: "ar",
  hindi: "hi",
};

function normalizeLang(value: string): string | null {
  const normalized = value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (/^[a-z]{2,3}$/.test(normalized)) return normalized;
  return LANGUAGE_ALIASES[normalized] ?? null;
}

export const translate: Command = {
  name: "traducir",
  english: "translate",
  short: ["tr"],
  description: "Traduce un texto o el mensaje respondido",
  usage: "[idioma] <texto>",
  category: "utilidad",
  run: async (ctx) => {
    const args = [...ctx.args];
    let target = "en";
    const first = args[0];
    const explicit = first ? normalizeLang(first) : null;
    const quoted = quotedTextOf(ctx.msg);
    if (first && explicit && (args.length > 1 || (args.length === 1 && quoted))) {
      target = explicit;
      args.shift();
    }

    const text = args.join(" ").trim() || quoted || "";
    if (!text) {
      await ctx.reply(`Usá ${ctx.prefix}${ctx.command} [idioma] <texto> o respondé a un mensaje.`);
      return;
    }

    try {
      const result = await translateText(text, target);
      const sourceLabel = languageName(result.source);
      const targetLabel = languageName(target);
      const original = text.length > 250 ? `${text.slice(0, 250)}…` : text;
      const body = [
        `🌐 *Traducción* _(${sourceLabel} → ${targetLabel})_`,
        quote(result.text.slice(0, 3000)),
        "",
        `_Original:_ ${original}`,
      ].join("\n");
      await ctx.reply(body);
      ctx.log("traducción", { target, source: result.source });
    } catch {
      await ctx.reply("No pude traducir ahora. Probá de nuevo en un rato.");
    }
  },
};

export const poll: Command = {
  name: "encuesta",
  english: "poll",
  short: ["enc"],
  description: "Crea una encuesta nativa de WhatsApp",
  usage: "<pregunta> | <opción1> | <opción2> ...",
  category: "utilidad",
  run: async (ctx) => {
    const parts = ctx.args.join(" ").split("|").map((part) => part.trim()).filter(Boolean);
    if (parts.length < 3) {
      await ctx.reply(`Usá ${ctx.prefix}${ctx.command} Pregunta | Opción 1 | Opción 2.`);
      return;
    }

    const [question, ...options] = parts;
    if (!question || question.length > 300) {
      await ctx.reply("La pregunta es muy larga (máximo 300 caracteres).");
      return;
    }
    if (options.length > 12) {
      await ctx.reply("Máximo 12 opciones.");
      return;
    }
    if (options.some((option) => option.length > 100)) {
      await ctx.reply("Cada opción puede tener máximo 100 caracteres.");
      return;
    }

    await ctx.sock.sendMessage(
      ctx.jid,
      { poll: { name: question, values: options, selectableCount: 1 } },
      { quoted: ctx.msg },
    );
    ctx.log("encuesta creada", { options: options.length });
  },
};

export const alerts: Command = {
  name: "alertas",
  english: "alerts",
  short: ["av"],
  description: "Activa o desactiva los avisos por privado al dueño",
  usage: "on|off",
  category: "info",
  ownerOnly: true,
  run: async (ctx: CommandContext) => {
    const value = parseOnOff(ctx.args[0]);
    if (value === null) {
      const state = ctx.store.global().alerts ? "activadas" : "desactivadas";
      await ctx.reply(`Alertas al dueño: *${state}*.\nUsá ${ctx.prefix}${ctx.command} on u off.`);
      return;
    }
    await ctx.store.updateGlobal({ alerts: value });
    ctx.log(`alertas: ${value ? "activadas" : "desactivadas"}`);
    await ctx.reply(
      `🔔 *Alertas al dueño: ${value ? "activadas" : "desactivadas"}*\n${quote(
        value
          ? "Vas a recibir un mensaje privado cuando entre o salga alguien, cuando la moderación actúe y cuando el bot se reconecte."
          : "No te voy a mandar avisos por privado.",
      )}`,
    );
  },
};
