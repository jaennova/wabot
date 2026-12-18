import "dotenv/config";

const digitsOnly = (value: string | undefined): string => (value ?? "").replace(/\D/g, "");

const trimmed = (value: string | undefined): string => value?.trim() ?? "";

const intEnv = (name: string, fallback: number, min: number, max: number): number => {
  const raw = trimmed(process.env[name]);
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(parsed)));
};

const floatEnv = (name: string, fallback: number, min: number, max: number): number => {
  const raw = trimmed(process.env[name]);
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
};

const prefixes = (process.env.PREFIX ?? ".,/")
  .split(",")
  .map((prefix) => prefix.trim())
  .filter(Boolean);

const ownerNumber = digitsOnly(process.env.OWNER_NUMBER);
// Un PAIRING_NUMBER vacío (o solo espacios) tiene que caer en el owner,
// no anular la vinculación por código.
const pairingNumber = digitsOnly(process.env.PAIRING_NUMBER?.trim() || process.env.OWNER_NUMBER);
const botName = trimmed(process.env.BOT_NAME) || "wabot";

export const config = {
  botName,
  botEmoji: trimmed(process.env.BOT_EMOJI) || "🤖",
  menuGreeting: trimmed(process.env.MENU_GREETING) || "Hola",
  menuIntro: trimmed(process.env.MENU_INTRO),
  ownerNumber,
  pairingNumber,
  prefixes: prefixes.length > 0 ? prefixes : ["."],
  sessionDir: trimmed(process.env.SESSION_DIR) || "auth",
  dataDir: trimmed(process.env.DATA_DIR) || "data",
  logLevel: trimmed(process.env.LOG_LEVEL) || "info",

  stickerPack: trimmed(process.env.STICKER_PACK) || botName,
  stickerAuthor: trimmed(process.env.STICKER_AUTHOR) || botName,
  stickerQuality: intEnv("STICKER_QUALITY", 90, 1, 100),
  packMaxStickers: intEnv("PACK_MAX_STICKERS", 30, 1, 500),
  packMaxSend: intEnv("PACK_MAX_SEND", 10, 1, 50),
  ffmpegPath: trimmed(process.env.FFMPEG_PATH) || "ffmpeg",
  ffprobePath: trimmed(process.env.FFPROBE_PATH) || "ffprobe",

  defaultWelcome: trimmed(process.env.WELCOME_TEXT) || "Bienvenido {user} a *{group}*.",
  defaultFarewell: trimmed(process.env.FAREWELL_TEXT) || "{user} salió del grupo.",
  defaultRules: trimmed(process.env.RULES_TEXT),
  defaultWarnLimit: intEnv("DEFAULT_WARN_LIMIT", 3, 1, 10),
  antifloodLimit: intEnv("ANTIFLOOD_LIMIT", 6, 1, 100),
  antifloodWindowSeconds: intEnv("ANTIFLOOD_WINDOW_SECONDS", 10, 1, 3600),

  ytDlpPath: trimmed(process.env.YTDLP_PATH) || "yt-dlp",
  downloadMaxMb: intEnv("DOWNLOAD_MAX_MB", 64, 1, 2048),
  downloadVideoHeight: intEnv("DOWNLOAD_VIDEO_HEIGHT", 720, 144, 2160),
  downloadMediaLimitMb: intEnv("DOWNLOAD_MEDIA_LIMIT_MB", 16, 1, 2048),
  downloadTimeoutSeconds: intEnv("DOWNLOAD_TIMEOUT_SECONDS", 180, 10, 1800),

  aiUrl: trimmed(process.env.AI_API_URL) || "https://text.pollinations.ai/openai",
  aiModel: trimmed(process.env.AI_MODEL) || "openai-fast",
  aiApiKey: trimmed(process.env.AI_API_KEY),
  aiSystemPrompt:
    trimmed(process.env.AI_SYSTEM_PROMPT) ||
    "Eres un asistente útil dentro de WhatsApp. Responde en el idioma del usuario, de forma clara y breve. Usa texto simple con *negritas* de WhatsApp cuando ayude; evita tablas y markdown complejo.",
  aiHistoryLimit: intEnv("AI_HISTORY_LIMIT", 12, 2, 100),
  aiTemperature: floatEnv("AI_TEMPERATURE", 0.7, 0, 2),
  aiTimeoutSeconds: intEnv("AI_TIMEOUT_SECONDS", 60, 5, 300),

  defaultTranslateLang: trimmed(process.env.DEFAULT_TRANSLATE_LANG).toLowerCase() || "en",
  defaultWeatherCity: trimmed(process.env.DEFAULT_WEATHER_CITY),
} as const;

/** Con 8 dígitos o más se usa código de vinculación; si no, QR. */
export const usePairingCode = pairingNumber.length >= 8;
