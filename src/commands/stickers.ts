import { Sticker, StickerTypes } from "wa-sticker-formatter";
import { config } from "../config.js";
import { downloadMedia, resolveMedia } from "../media.js";
import { deletePack, listPacks, loadPack, saveStickerToPack } from "../packs.js";
import {
  extractAudio,
  makeSticker,
  mixEmojis,
  readStickerMeta,
  splitEmojis,
  stickerToImage,
} from "../stickers.js";
import { makeAnimatedTextSticker } from "../textsticker.js";
import type { Command, CommandContext } from "../types.js";

const defaultMeta = { pack: config.stickerPack, author: config.stickerAuthor };

const noMedia = "Respondé a una imagen, video o gif (o mandala con el comando de pie de foto).";

async function sendSticker(ctx: CommandContext, output: Awaited<ReturnType<typeof makeSticker>>): Promise<void> {
  await ctx.sock.sendMessage(
    ctx.jid,
    { sticker: output.sticker, isAnimated: output.isAnimated, width: output.width, height: output.height },
    { quoted: ctx.msg },
  );
}

export const sticker: Command = {
  name: "sticker",
  english: "sticker",
  short: ["s"],
  description: "Convierte una imagen, video o gif en sticker",
  usage: "<media propia o respondida>",
  category: "stickers",
  run: async (ctx) => {
    const target = resolveMedia(ctx.msg);
    if (!target) {
      await ctx.reply(noMedia);
      return;
    }

    const raw = await downloadMedia(ctx.sock, target);
    const output = await makeSticker(raw, defaultMeta);
    await sendSticker(ctx, output);
    ctx.log("sticker creado", { kind: target.kind, bytes: output.sticker.length, animated: output.isAnimated });
  },
};

export const stickerWithAudio: Command = {
  name: "stickerconaudio",
  english: "soundsticker",
  short: ["sa"],
  description: "Convierte un video en sticker animado con su audio",
  usage: "<video propio o respondido>",
  category: "stickers",
  run: async (ctx) => {
    const target = resolveMedia(ctx.msg);
    if (!target || target.kind !== "video") {
      await ctx.reply("Respondé a un video (o mandalo con este comando de pie de foto).");
      return;
    }

    const raw = await downloadMedia(ctx.sock, target);
    try {
      const [output, sound] = await Promise.all([makeSticker(raw, defaultMeta), extractAudio(raw)]);
      await ctx.sock.sendMessage(
        ctx.jid,
        {
          sticker: output.sticker,
          isAnimated: output.isAnimated,
          width: output.width,
          height: output.height,
          sound,
        },
        { quoted: ctx.msg },
      );
      ctx.log("sticker con audio creado", {
        bytes: output.sticker.length,
        soundBytes: sound.length,
        animated: output.isAnimated,
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      ctx.log("no pude crear sticker con audio", { reason });
      await ctx.reply(
        reason === "el video no tiene audio"
          ? "Ese video no tiene audio: para un sticker normal usá `.sticker`."
          : "No pude crear el sticker con audio. Revisá que el video tenga sonido y que ffmpeg esté instalado.",
      );
    }
  },
};

export const take: Command = {
  name: "take",
  english: "take",
  short: ["t"],
  description: "Cambia el nombre y autor de un sticker respondido",
  usage: "<pack> | <autor>",
  category: "stickers",
  run: async (ctx) => {
    const target = resolveMedia(ctx.msg);
    if (!target || target.kind !== "sticker") {
      await ctx.reply("Respondé a un sticker.");
      return;
    }

    const raw = await downloadMedia(ctx.sock, target);
    const existing = await readStickerMeta(raw);
    const text = ctx.args.join(" ").trim();
    const [packPart, ...authorParts] = text.split("|");
    const pack = packPart?.trim() || existing.pack || defaultMeta.pack;
    const author = authorParts.join("|").trim() || (packPart ? defaultMeta.author : existing.author || defaultMeta.author);

    const output = await new Sticker(raw, { pack, author, type: StickerTypes.DEFAULT }).toMessage();
    await sendSticker(ctx, output);
    ctx.log("sticker firmado", { pack, author });
  },
};

export const toImg: Command = {
  name: "toimg",
  english: "toimage",
  short: ["ti"],
  description: "Convierte un sticker en imagen",
  usage: "<respondé al sticker>",
  category: "stickers",
  run: async (ctx) => {
    const target = resolveMedia(ctx.msg);
    if (!target || target.kind !== "sticker") {
      await ctx.reply("Respondé a un sticker.");
      return;
    }

    const raw = await downloadMedia(ctx.sock, target);
    const png = await stickerToImage(raw);
    await ctx.sock.sendMessage(ctx.jid, { image: png }, { quoted: ctx.msg });
    ctx.log("sticker convertido a imagen", { bytes: png.length });
  },
};

export const emojiMix: Command = {
  name: "emojimix",
  english: "emojimix",
  short: ["em"],
  description: "Combina dos emojis en un sticker",
  usage: "<emoji1> <emoji2>",
  category: "stickers",
  run: async (ctx) => {
    const emojis = splitEmojis(ctx.args);
    if (emojis.length !== 2) {
      await ctx.reply(`Usá ${ctx.prefix}${ctx.command} 😀 😎 (dos emojis).`);
      return;
    }

    try {
      const image = await mixEmojis(emojis[0]!, emojis[1]!);
      const output = await makeSticker(image, defaultMeta);
      await sendSticker(ctx, output);
      ctx.log("emojimix", { emojis: emojis.join(" ") });
    } catch {
      await ctx.reply("No pude combinar esos emojis.");
    }
  },
};

export const attp: Command = {
  name: "attp",
  english: "attp",
  short: ["at"],
  description: "Texto a sticker animado",
  usage: "<texto>",
  category: "stickers",
  run: async (ctx) => {
    const text = ctx.args.join(" ").trim();
    if (!text) {
      await ctx.reply(`Usá ${ctx.prefix}${ctx.command} <texto>.`);
      return;
    }
    if (text.length > 60) {
      await ctx.reply("El texto es muy largo (máximo 60 caracteres).");
      return;
    }

    try {
      const output = await makeAnimatedTextSticker(text, defaultMeta);
      await sendSticker(ctx, output);
      ctx.log("attp creado", { chars: text.length });
    } catch {
      await ctx.reply("No pude crear el sticker animado. Revisá que ffmpeg esté instalado.");
    }
  },
};

export const pack: Command = {
  name: "pack",
  english: "pack",
  short: ["pk"],
  description: "Guarda y envía packs de stickers del grupo",
  usage: "save <nombre> | list | del <nombre> | <nombre>",
  category: "stickers",
  groupOnly: true,
  adminOnly: true,
  run: async (ctx) => {
    const [action = "", ...rest] = ctx.args;
    const lower = action.toLowerCase();

    if (!lower || lower === "list" || lower === "lista") {
      const packs = await listPacks(config.dataDir, ctx.jid);
      await ctx.reply(
        packs.length > 0
          ? ["*Packs*", ...packs.map((item) => `• ${item.name} (${item.count})`)].join("\n")
          : `No hay packs todavía. Usá ${ctx.prefix}${ctx.command} save <nombre> respondiendo a un sticker.`,
      );
      return;
    }

    if (lower === "save" || lower === "guardar") {
      const name = rest.join(" ").trim();
      if (!name) {
        await ctx.reply("Falta el nombre del pack.");
        return;
      }
      const target = resolveMedia(ctx.msg);
      if (!target || target.kind !== "sticker") {
        await ctx.reply("Respondé al sticker que querés guardar.");
        return;
      }

      const raw = await downloadMedia(ctx.sock, target);
      try {
        const saved = await saveStickerToPack(config.dataDir, ctx.jid, name, raw);
        ctx.log("sticker guardado en pack", { pack: saved.slug, count: saved.count });
        await ctx.reply(`Guardado en *${saved.slug}* (${saved.count}).`);
      } catch (error) {
        await ctx.reply(error instanceof Error ? error.message : "No pude guardar el sticker.");
      }
      return;
    }

    if (lower === "del" || lower === "delete" || lower === "borrar") {
      const name = rest.join(" ").trim();
      if (!name) {
        await ctx.reply("Falta el nombre del pack.");
        return;
      }
      const removed = await deletePack(config.dataDir, ctx.jid, name);
      ctx.log("pack borrado", { pack: name, existed: removed });
      await ctx.reply(removed ? "Pack borrado." : "Ese pack no existía.");
      return;
    }

    const name = ctx.args.join(" ").trim();
    const stickers = await loadPack(config.dataDir, ctx.jid, name);
    if (stickers.length === 0) {
      await ctx.reply(`No encontré el pack *${name}*.`);
      return;
    }

    for (const buffer of stickers) {
      await ctx.sock.sendMessage(ctx.jid, { sticker: buffer }, { quoted: ctx.msg });
    }
    ctx.log("pack enviado", { pack: name, count: stickers.length });
  },
};
