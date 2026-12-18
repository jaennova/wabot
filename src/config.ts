import "dotenv/config";

const digitsOnly = (value: string | undefined): string => (value ?? "").replace(/\D/g, "");

const trimmed = (value: string | undefined): string => value?.trim() ?? "";

const DEFAULT_AI_PROMPT =
  "Eres un asistente útil dentro de WhatsApp. Responde en el idioma del usuario, de forma clara y breve. Usa texto simple con *negritas* de WhatsApp cuando ayude; evita tablas y markdown complejo.";

export type BotProfile = "grupos" | "personal" | "empresa";

const PROFILE_ALIASES: Record<string, BotProfile> = {
  grupo: "grupos",
  grupos: "grupos",
  group: "grupos",
  groups: "grupos",
  todo: "grupos",
  completo: "grupos",
  all: "grupos",
  personal: "personal",
  persona: "personal",
  personas: "personal",
  privado: "personal",
  empresa: "empresa",
  empresas: "empresa",
  negocio: "empresa",
  negocios: "empresa",
  business: "empresa",
};

/** Enfoque del bot. Si no se reconoce, se usa el enfoque completo para grupos. */
export function parseProfile(value: string | undefined): BotProfile {
  const key = trimmed(value)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return PROFILE_ALIASES[key] ?? "grupos";
}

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
  // Antes de "enfoque" se llamó "perfil"; aceptamos los dos nombres.
  profile: parseProfile(process.env.ENFOQUE ?? process.env.BOT_PROFILE),

  stickerPack: trimmed(process.env.STICKER_PACK) || botName,
  stickerAuthor: trimmed(process.env.STICKER_AUTHOR) || botName,

  defaultCity: trimmed(process.env.DEFAULT_CITY) || trimmed(process.env.DEFAULT_WEATHER_CITY),

  aiApiKey: trimmed(process.env.AI_API_KEY),
  aiSystemPrompt:
    trimmed(process.env.AI_PERSONALITY) || trimmed(process.env.AI_SYSTEM_PROMPT) || DEFAULT_AI_PROMPT,
} as const;

/** Con 8 dígitos o más se usa código de vinculación; si no, QR. */
export const usePairingCode = pairingNumber.length >= 8;
