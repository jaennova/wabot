import "dotenv/config";

const digitsOnly = (value: string | undefined): string => (value ?? "").replace(/\D/g, "");

const prefixes = (process.env.PREFIX ?? ".,/")
  .split(",")
  .map((prefix) => prefix.trim())
  .filter(Boolean);

const ownerNumber = digitsOnly(process.env.OWNER_NUMBER);
// Un PAIRING_NUMBER vacío (o solo espacios) tiene que caer en el owner,
// no anular la vinculación por código.
const pairingNumber = digitsOnly(process.env.PAIRING_NUMBER?.trim() || process.env.OWNER_NUMBER);

export const config = {
  botName: process.env.BOT_NAME ?? "wabot",
  ownerNumber,
  pairingNumber,
  prefixes: prefixes.length > 0 ? prefixes : ["."],
  sessionDir: process.env.SESSION_DIR ?? "auth",
  dataDir: process.env.DATA_DIR ?? "data",
  logLevel: process.env.LOG_LEVEL ?? "info",
  stickerPack: process.env.STICKER_PACK?.trim() || process.env.BOT_NAME || "wabot",
  stickerAuthor: process.env.STICKER_AUTHOR?.trim() || "wabot",
  aiUrl: process.env.AI_API_URL?.trim() || "https://text.pollinations.ai/openai",
  aiModel: process.env.AI_MODEL?.trim() || "openai-fast",
  aiApiKey: process.env.AI_API_KEY?.trim() || "",
} as const;

/** Con 8 dígitos o más se usa código de vinculación; si no, QR. */
export const usePairingCode = pairingNumber.length >= 8;
