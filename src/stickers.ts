import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { Exif, Sticker, StickerTypes, extractMetadata } from "wa-sticker-formatter";
import sharp from "sharp";
const run = promisify(execFile);

const FFMPEG_PATH = "ffmpeg";
const FFPROBE_PATH = "ffprobe";
const STICKER_QUALITY = 90;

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
 * Perfiles de codificación probados en orden. La pixelación se nota mucho más
 * que una animación algo más lenta, así que primero mantenemos calidad alta
 * (94) y bajamos fps solo lo necesario para entrar en 1 MB. Recién si ni a
 * 6 fps entra, bajamos la calidad.
 */
const VIDEO_PROFILES: readonly VideoProfile[] = [
  { fps: 12, quality: 94 },
  { fps: 10, quality: 94 },
  { fps: 8, quality: 94 },
  { fps: 6, quality: 94 },
  { fps: 6, quality: 88 },
  { fps: 6, quality: 80 },
  { fps: 4, quality: 90 },
  { fps: 4, quality: 82 },
  { fps: 4, quality: 72 },
  { fps: 4, quality: 60 },
  { fps: 2, quality: 70 },
];

function ffmpegBin(): string {
  return FFMPEG_PATH;
}

function ffprobeBin(): string {
  return FFPROBE_PATH;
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
      if (candidate.length <= limit) {
        best = candidate;
        break;
      }
      index += 1;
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
    quality: STICKER_QUALITY,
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
