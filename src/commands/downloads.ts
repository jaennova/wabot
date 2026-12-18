import { downloadErrorMessage, downloadFromUrl, extractUrl, type DownloadMode } from "../downloader.js";
import type { Command, CommandContext } from "../types.js";

const MEDIA_LIMIT = 16 * 1024 * 1024;

async function runDownload(ctx: CommandContext, mode: DownloadMode): Promise<void> {
  const url = extractUrl(ctx.args.join(" "));
  if (!url) {
    await ctx.reply(`Envía un enlace válido. Uso: ${ctx.prefix}${ctx.command} <url>.`);
    return;
  }

  const label = mode === "video" ? "video" : "audio";
  await ctx.reply(`⏳ Descargando ${label}...`);

  try {
    const media = await downloadFromUrl(url, mode);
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
  description: "Descarga un video de YouTube, TikTok, Instagram, Facebook y más",
  usage: "<url>",
  category: "utilidad",
  run: (ctx) => runDownload(ctx, "video"),
};

export const audio: Command = {
  name: "audio",
  english: "audio",
  short: ["a"],
  description: "Descarga el audio MP3 de YouTube, TikTok, Instagram, Facebook y más",
  usage: "<url>",
  category: "utilidad",
  run: (ctx) => runDownload(ctx, "audio"),
};
