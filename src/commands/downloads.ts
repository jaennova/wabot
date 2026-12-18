import { config } from "../config.js";
import { downloadErrorMessage, downloadFromInput, type DownloadMode } from "../downloader.js";
import type { Command, CommandContext } from "../types.js";

const MEDIA_LIMIT = config.downloadMediaLimitMb * 1024 * 1024;

async function runDownload(ctx: CommandContext, mode: DownloadMode): Promise<void> {
  const input = ctx.args.join(" ").trim();
  if (!input) {
    await ctx.reply(`Envía un enlace o el nombre de lo que quieres descargar. Uso: ${ctx.prefix}${ctx.command} <url o búsqueda>.`);
    return;
  }

  const label = mode === "video" ? "video" : "audio";
  await ctx.reply(`⏳ Buscando y descargando ${label}...`);

  try {
    const media = await downloadFromInput(input, mode);
    const fits = media.buffer.length <= MEDIA_LIMIT;

    if (mode === "video") {
      const caption = "🎬 *Video descargado*";
      await ctx.sock.sendMessage(
        ctx.jid,
        fits
          ? { video: media.buffer, mimetype: media.mimetype, caption }
          : {
              document: media.buffer,
              mimetype: media.mimetype,
              fileName: media.fileName,
              caption: `${caption}\n_Enviado como archivo por tamaño._`,
            },
        { quoted: ctx.msg },
      );
    } else if (fits) {
      await ctx.sock.sendMessage(
        ctx.jid,
        { audio: media.buffer, mimetype: media.mimetype, fileName: media.fileName },
        { quoted: ctx.msg },
      );
    } else {
      await ctx.sock.sendMessage(
        ctx.jid,
        {
          document: media.buffer,
          mimetype: media.mimetype,
          fileName: media.fileName,
          caption: "🎵 *Audio descargado*\n_Enviado como archivo por tamaño._",
        },
        { quoted: ctx.msg },
      );
    }

    ctx.log(`${label} descargado`, { bytes: media.buffer.length });
  } catch (error) {
    ctx.log(`descarga de ${label} fallida`, {
      reason: error instanceof Error ? error.message : String(error),
    });
    await ctx.reply(`❌ ${downloadErrorMessage(error)}`);
  }
}

export const video: Command = {
  name: "video",
  english: "video",
  short: ["v"],
  description: "Descarga un video por enlace o por nombre (primer resultado)",
  usage: "<url o búsqueda>",
  category: "utilidad",
  run: (ctx) => runDownload(ctx, "video"),
};

export const audio: Command = {
  name: "audio",
  english: "audio",
  short: ["a"],
  description: "Descarga audio MP3 por enlace o por nombre (primer resultado)",
  usage: "<url o búsqueda>",
  category: "utilidad",
  run: (ctx) => runDownload(ctx, "audio"),
};
