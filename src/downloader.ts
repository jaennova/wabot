import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const MAX_FILESIZE = "64M";
const MAX_BYTES = 64 * 1024 * 1024;
const TIMEOUT_MS = 180_000;

export type DownloadMode = "video" | "audio";
export type DownloadErrorCode = "invalid-url" | "missing-ytdlp" | "too-large" | "failed";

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

export function buildYtDlpArgs(url: string, mode: DownloadMode): string[] {
  const common = [
    "--no-playlist",
    "--no-warnings",
    "--no-progress",
    "--restrict-filenames",
    "-o",
    "media.%(ext)s",
    "--max-filesize",
    MAX_FILESIZE,
  ];

  if (mode === "audio") {
    return [...common, "-f", "bestaudio/best", "-x", "--audio-format", "mp3", "--audio-quality", "0", url];
  }

  return [
    ...common,
    "-f",
    "bv*[height<=720][ext=mp4]+ba[ext=m4a]/b[ext=mp4][height<=720]/b[ext=mp4]/b",
    "--merge-output-format",
    "mp4",
    url,
  ];
}

function runYtDlp(args: string[], cwd: string): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(
      "yt-dlp",
      args,
      { cwd, timeout: TIMEOUT_MS, maxBuffer: 8 * 1024 * 1024 },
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

/** Descarga un video o extrae el audio con yt-dlp en una carpeta temporal. */
export async function downloadFromUrl(url: string, mode: DownloadMode): Promise<DownloadedMedia> {
  if (!isValidUrl(url)) throw new DownloadError("invalid-url");

  const dir = await mkdtemp(join(tmpdir(), "wabot-dl-"));
  try {
    await runYtDlp(buildYtDlpArgs(url, mode), dir);
    const files = (await readdir(dir)).filter(
      (name) => name.startsWith("media.") && !name.endsWith(".part") && !name.includes(".temp."),
    );
    const file = files[0];
    if (!file) throw new DownloadError("failed");

    const path = join(dir, file);
    const info = await stat(path);
    if (info.size === 0) throw new DownloadError("failed");
    if (info.size > MAX_BYTES) throw new DownloadError("too-large");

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
    case "invalid-url":
      return "Necesito un enlace válido que empiece con http:// o https://.";
    case "missing-ytdlp":
      return "Falta instalar yt-dlp en el servidor para poder descargar.";
    case "too-large":
      return "El archivo supera el límite de 64 MB.";
    default:
      return "No pude descargar ese contenido. Puede ser privado, tener restricciones o no estar disponible.";
  }
}
