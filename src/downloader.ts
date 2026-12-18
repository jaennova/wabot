import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { config } from "./config.js";

export type DownloadMode = "video" | "audio";
export type DownloadErrorCode = "invalid-input" | "missing-ytdlp" | "too-large" | "failed";

export class DownloadError extends Error {
  constructor(public readonly code: DownloadErrorCode) {
    super(code);
    this.name = "DownloadError";
  }
}

export interface DownloadedMedia {
  buffer: Buffer;
  fileName: string;
  mimetype: string;
}

export function isValidUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/** Toma el primer enlace http(s) del texto, aunque venga con adornos. */
export function extractUrl(text: string): string | null {
  const match = text.match(/https?:\/\/[^\s<>"']+/i);
  if (!match) return null;
  const cleaned = match[0].replace(/[),.;]+$/, "");
  return isValidUrl(cleaned) ? cleaned : null;
}

/**
 * Convierte lo que escribió el usuario en un objetivo de yt-dlp: si es un
 * enlace lo usa tal cual; si es texto, busca el primer resultado en YouTube.
 */
export function resolveTarget(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const url = extractUrl(trimmed);
  if (url) return url;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) return null;

  const query = trimmed.replace(/\s+/g, " ");
  return `ytsearch1:${query}`;
}

export function buildYtDlpArgs(target: string, mode: DownloadMode): string[] {
  const common = [
    "--no-playlist",
    "--no-warnings",
    "--no-progress",
    "--restrict-filenames",
    "-o",
    "media.%(ext)s",
    "--max-filesize",
    `${config.downloadMaxMb}M`,
  ];

  if (mode === "audio") {
    return [...common, "-f", "bestaudio/best", "-x", "--audio-format", "mp3", "--audio-quality", "0", target];
  }

  const height = config.downloadVideoHeight;
  return [
    ...common,
    "-f",
    `bv*[height<=${height}][ext=mp4]+ba[ext=m4a]/b[ext=mp4][height<=${height}]/b[ext=mp4]/b`,
    "--merge-output-format",
    "mp4",
    target,
  ];
}

function runYtDlp(args: string[], cwd: string): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(
      config.ytDlpPath,
      args,
      { cwd, timeout: config.downloadTimeoutSeconds * 1000, maxBuffer: 8 * 1024 * 1024 },
      (error, _stdout, stderr) => {
        if (!error) {
          resolve();
          return;
        }
        const code = (error as NodeJS.ErrnoException).code;
        if (code === "ENOENT") {
          reject(new DownloadError("missing-ytdlp"));
          return;
        }
        if (typeof stderr === "string" && /max-filesize|larger than/i.test(stderr)) {
          reject(new DownloadError("too-large"));
          return;
        }
        reject(new DownloadError("failed"));
      },
    );
  });
}

/** Descarga un video o extrae el audio desde un enlace o una búsqueda. */
export async function downloadFromInput(input: string, mode: DownloadMode): Promise<DownloadedMedia> {
  const target = resolveTarget(input);
  if (!target) throw new DownloadError("invalid-input");

  const dir = await mkdtemp(join(tmpdir(), "wabot-dl-"));
  try {
    await runYtDlp(buildYtDlpArgs(target, mode), dir);
    const files = (await readdir(dir)).filter(
      (name) => name.startsWith("media.") && !name.endsWith(".part") && !name.includes(".temp."),
    );
    const file = files[0];
    if (!file) throw new DownloadError("failed");

    const path = join(dir, file);
    const info = await stat(path);
    if (info.size === 0) throw new DownloadError("failed");
    if (info.size > config.downloadMaxMb * 1024 * 1024) throw new DownloadError("too-large");

    const buffer = await readFile(path);
    return mode === "audio"
      ? { buffer, fileName: "wabot-audio.mp3", mimetype: "audio/mpeg" }
      : { buffer, fileName: "wabot-video.mp4", mimetype: "video/mp4" };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export function downloadErrorMessage(error: unknown): string {
  const code = error instanceof DownloadError ? error.code : "failed";
  switch (code) {
    case "invalid-input":
      return "Escribe un enlace válido o el nombre de lo que quieres descargar.";
    case "missing-ytdlp":
      return "Falta instalar yt-dlp en el servidor para poder descargar.";
    case "too-large":
      return `El archivo supera el límite de ${config.downloadMaxMb} MB.`;
    default:
      return "No pude descargar ese contenido. Puede ser privado, tener restricciones o no estar disponible.";
  }
}
