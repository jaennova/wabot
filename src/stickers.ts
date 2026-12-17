import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { Exif, Sticker, StickerTypes, extractMetadata } from "wa-sticker-formatter";
import sharp from "sharp";

const run = promisify(execFile);

/** Límites de WhatsApp Web para el audio de un sticker (Baileys sticker-sound). */
const MAX_SOUND_BYTES = 1_000_000;
const MAX_SOUND_SECONDS = 30;
const SOUND_BITRATE = "48k";

/** Límite de tamaño del sticker WebP y duración máxima de la animación. */
const MAX_STICKER_BYTES = 1_000_000;
const VIDEO_MAX_DURATION = 10;
const EXIF_OVERHEAD = 64;

interface VideoProfile {
  fps: number;
  quality: number;
}

/**
 * Perfiles de codificación probados en orden. Primero priorizamos calidad por
 * cuadro y suavidad; si el sticker pasa de 1 MB bajamos fps/calidad hasta que
 * entre. Así evitamos que el sticker quede pixelado por bajar calidad de golpe.
 */
const VIDEO_PROFILES: readonly VideoProfile[] = [
  { fps: 12, quality: 86 },
  { fps: 12, quality: 78 },
  { fps: 10, quality: 80 },
  { fps: 10, quality: 72 },
  { fps: 10, quality: 64 },
  { fps: 8, quality: 70 },
  { fps: 8, quality: 58 },
  { fps: 8, quality: 45 },
  { fps: 8, quality: 30 },
];

function ffmpegBin(): string {
  return process.env.FFMPEG_PATH?.trim() || "ffmpeg";
}

function ffprobeBin(): string {
  return process.env.FFPROBE_PATH?.trim() || "ffprobe";
}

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

async function probeImage(buffer: Buffer): Promise<boolean> {
  try {
    await sharp(buffer, { animated: true }).metadata();
    return true;
  } catch {
    return false;
  }
}

async function probeHdrFilter(input: string): Promise<string | null> {
  try {
    const { stdout } = await run(
      ffprobeBin(),
      [
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream=pix_fmt,color_transfer,color_primaries,color_space,color_range",
        "-of",
        "default=nw=1",
        input,
      ],
      { maxBuffer: 1_000_000 },
    );
    const fields = new Map<string, string>();
    for (const line of String(stdout).split(/\r?\n/)) {
      const separator = line.indexOf("=");
      if (separator > 0) fields.set(line.slice(0, separator).trim(), line.slice(separator + 1).trim().toLowerCase());
    }

    const transfer = fields.get("color_transfer") ?? "";
    const primaries = fields.get("color_primaries") ?? "";
    const pixFmt = fields.get("pix_fmt") ?? "";
    const hdrTransfer = transfer === "smpte2084" || transfer === "arib-std-b67";
    const highBitDepth = /(?:10|12)(?:le|be)/.test(pixFmt) || /p010/.test(pixFmt);
    const hdr = hdrTransfer || (highBitDepth && primaries === "bt2020");
    if (!hdr) return null;

    const allowedPrimaries = ["bt709", "bt2020", "smpte432", "smpte431", "smpte170m", "smpte240m"];
    const allowedMatrix = ["bt709", "bt2020nc", "bt2020c", "smpte170m", "smpte240m", "bt470bg", "fcc", "ycgco"];
    const inTransfer = hdrTransfer ? transfer : "smpte2084";
    const inPrimaries = allowedPrimaries.includes(primaries) ? primaries : "bt2020";
    const colorSpace = fields.get("color_space") ?? "";
    const inMatrix = allowedMatrix.includes(colorSpace) ? colorSpace : "bt2020nc";
    const inRange = fields.get("color_range") === "pc" ? "full" : "limited";

    return (
      `zscale=matrixin=${inMatrix}:transferin=${inTransfer}:primariesin=${inPrimaries}:rangein=${inRange}` +
      ":transfer=linear:matrix=709:primaries=bt709:range=limited,format=gbrpf32le," +
      "zscale=primaries=bt709,tonemap=tonemap=hable:desat=0,zscale=transfer=bt709:matrix=709:range=limited"
    );
  } catch {
    return null;
  }
}

function videoFilter(profile: VideoProfile, hdrFilter: string | null): string {
  const scale =
    "scale='min(512,iw)':'min(512,ih)':force_original_aspect_ratio=decrease:flags=lanczos:force_divisible_by=2";
  const color = hdrFilter ? `${scale},${hdrFilter}` : scale;
  return `[0:v]fps=${profile.fps},${color},setsar=1,format=bgra[out]`;
}

async function encodeVideo(
  input: string,
  output: string,
  profile: VideoProfile,
  hdrFilter: string | null,
): Promise<void> {
  await run(
    ffmpegBin(),
    [
      "-y",
      "-hide_banner",
      "-loglevel",
      "error",
      "-i",
      input,
      "-t",
      String(VIDEO_MAX_DURATION),
      "-filter_complex",
      videoFilter(profile, hdrFilter),
      "-map",
      "[out]",
      "-an",
      "-sn",
      "-dn",
      "-c:v",
      "libwebp_anim",
      "-preset",
      "picture",
      "-quality",
      String(profile.quality),
      "-loop",
      "0",
      "-f",
      "webp",
      output,
    ],
    { maxBuffer: 10_000_000 },
  );
}

/**
 * Codifica videos directamente con ffmpeg para controlar la calidad del WebP
 * animado: escala a 512 con bordes pares, convierte HDR a SDR y prueba bajar
 * fps/calidad solo lo necesario para entrar en el límite de WhatsApp.
 */
async function makeVideoSticker(video: Buffer, meta: StickerMeta): Promise<StickerOutput> {
  const dir = await mkdtemp(join(tmpdir(), "wabot-video-sticker-"));
  try {
    const input = join(dir, "input");
    const output = join(dir, "out.webp");
    await writeFile(input, video);

    const hdrFilter = await probeHdrFilter(input);
    const exif = new Exif({ pack: meta.pack, author: meta.author, type: StickerTypes.DEFAULT });
    const limit = MAX_STICKER_BYTES - EXIF_OVERHEAD - exif.build().length;

    let best: Buffer | undefined;
    let index = 0;
    while (index < VIDEO_PROFILES.length) {
      const profile = VIDEO_PROFILES[index]!;
      await encodeVideo(input, output, profile, hdrFilter);
      const candidate = await exif.add(await readFile(output));
      if (!best || candidate.length < best.length) best = candidate;
      if (candidate.length <= limit) {
        best = candidate;
        break;
      }
      const ratio = candidate.length / limit;
      index += ratio > 2.5 ? 3 : ratio > 1.35 ? 2 : 1;
    }

    if (!best) throw new Error("no pude codificar el video como sticker");
    const info = await sharp(best, { animated: true }).metadata();
    return {
      sticker: best,
      isAnimated: (info.pages ?? 1) > 1,
      width: info.width ?? 0,
      height: info.pageHeight ?? info.height ?? 0,
    };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function makeSticker(buffer: Buffer, meta: StickerMeta): Promise<StickerOutput> {
  if (!(await probeImage(buffer))) return makeVideoSticker(buffer, meta);
  return new Sticker(buffer, {
    pack: meta.pack,
    author: meta.author,
    type: StickerTypes.DEFAULT,
    quality: 90,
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

    try {
      await run(
        ffmpegBin(),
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
