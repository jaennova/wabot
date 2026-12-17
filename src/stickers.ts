import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { Sticker, StickerTypes, extractMetadata } from "wa-sticker-formatter";
import sharp from "sharp";

const run = promisify(execFile);

/** Límites de WhatsApp Web para el audio de un sticker (Baileys sticker-sound). */
const MAX_SOUND_BYTES = 1_000_000;
const MAX_SOUND_SECONDS = 30;
const SOUND_BITRATE = "48k";

export interface StickerMeta {
  pack: string;
  author: string;
}

export interface StickerOutput {
  sticker: Buffer;
  isAnimated: boolean;
  width: number;
  height: number;
}

export async function makeSticker(buffer: Buffer, meta: StickerMeta): Promise<StickerOutput> {
  return new Sticker(buffer, {
    pack: meta.pack,
    author: meta.author,
    type: StickerTypes.DEFAULT,
    quality: 80,
  }).toMessage();
}

export async function readStickerMeta(buffer: Buffer): Promise<Partial<StickerMeta>> {
  try {
    const raw = await extractMetadata(buffer);
    const pack = raw["sticker-pack-name"];
    const author = raw["sticker-pack-publisher"];
    return {
      ...(typeof pack === "string" ? { pack } : {}),
      ...(typeof author === "string" ? { author } : {}),
    };
  } catch {
    return {};
  }
}

/** Convierte un sticker WebP en PNG (primer cuadro si es animado). */
export async function stickerToImage(buffer: Buffer): Promise<Buffer> {
  return sharp(buffer).png().toBuffer();
}

/**
 * Extrae el audio de un video a Ogg Opus (el formato que WhatsApp Web acepta
 * para stickers con sonido). Recorta a 30 s y lo deja mono a 48 kbps para que
 * entren los 30 s en el límite de 1 MB.
 */
export async function extractAudio(video: Buffer, seconds = MAX_SOUND_SECONDS): Promise<Buffer> {
  const dir = await mkdtemp(join(tmpdir(), "wabot-sound-"));
  try {
    const input = join(dir, "input");
    const output = join(dir, "sound.ogg");
    await writeFile(input, video);

    const ffmpeg = process.env.FFMPEG_PATH?.trim() || "ffmpeg";
    try {
      await run(
        ffmpeg,
        [
          "-y",
          "-hide_banner",
          "-loglevel",
          "error",
          "-i",
          input,
          "-map",
          "0:a:0",
          "-t",
          String(Math.min(MAX_SOUND_SECONDS, Math.max(1, seconds))),
          "-vn",
          "-sn",
          "-dn",
          "-c:a",
          "libopus",
          "-b:a",
          SOUND_BITRATE,
          "-ac",
          "1",
          "-ar",
          "48000",
          "-application",
          "audio",
          output,
        ],
        { maxBuffer: 10_000_000 },
      );
    } catch (error) {
      const stderr = (error as { stderr?: unknown }).stderr;
      if (typeof stderr === "string" && /matches no streams|does not contain any stream/i.test(stderr)) {
        throw new Error("el video no tiene audio", { cause: error });
      }
      throw error;
    }

    const audio = await readFile(output);
    if (audio.length === 0) throw new Error("el video no tiene audio");
    if (audio.length > MAX_SOUND_BYTES) throw new Error("el audio supera el límite de 1 MB de WhatsApp");
    return audio;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Devuelve 1 o 2 emojis escritos juntos o separados por espacios. */
export function splitEmojis(args: readonly string[]): string[] {
  const segmenter = new Intl.Segmenter("es", { granularity: "grapheme" });
  const joined = args.join("");
  return [...segmenter.segment(joined)].map((part) => part.segment).filter(Boolean);
}

function codepointVariants(emoji: string): string[] {
  const points = [...emoji].map((char) => char.codePointAt(0) ?? 0);
  const bare = points.filter((point) => point !== 0xfe0f).map((point) => point.toString(16));
  const full = points.map((point) => point.toString(16));
  const variants = [bare.join("-"), full.join("-")];
  return [...new Set(variants)];
}

async function fetchTwemoji(emoji: string): Promise<Buffer> {
  for (const variant of codepointVariants(emoji)) {
    const url = `https://cdn.jsdelivr.net/gh/jdecked/twemoji@latest/assets/svg/${variant}.svg`;
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
      if (!response.ok) continue;
      return Buffer.from(await response.arrayBuffer());
    } catch {
      // probamos la siguiente variante
    }
  }
  throw new Error(`no encontré el emoji ${emoji}`);
}

/** Combina dos emojis lado a lado en una imagen 512x512 (fondo transparente). */
export async function mixEmojis(first: string, second: string): Promise<Buffer> {
  const [left, right] = await Promise.all([fetchTwemoji(first), fetchTwemoji(second)]);
  const size = 230;
  const leftPng = await sharp(left, { density: 300 }).resize(size, size, { fit: "contain" }).png().toBuffer();
  const rightPng = await sharp(right, { density: 300 }).resize(size, size, { fit: "contain" }).png().toBuffer();

  return sharp({ create: { width: 512, height: 512, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([
      { input: leftPng, left: 16, top: 141 },
      { input: rightPng, left: 266, top: 141 },
    ])
    .png()
    .toBuffer();
}
