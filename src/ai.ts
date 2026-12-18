import { config } from "./config.js";

export interface AiMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export type AiErrorCode = "rate-limit" | "unauthorized" | "failed";

export class AiError extends Error {
  constructor(public readonly code: AiErrorCode, message?: string) {
    super(message ?? code);
    this.name = "AiError";
  }
}

export const AI_SYSTEM_PROMPT =
  "Eres un asistente útil dentro de WhatsApp. Responde en el idioma del usuario, de forma clara y breve. Usa texto simple con *negritas* de WhatsApp cuando ayude; evita tablas y markdown complejo.";

export function aiContent(data: unknown): string | null {
  const choices = (data as { choices?: Array<{ message?: { content?: unknown } }> } | null)?.choices;
  const content = choices?.[0]?.message?.content;
  if (typeof content === "string" && content.trim()) return content.trim();
  return null;
}

export function aiErrorMessage(error: unknown): string {
  const code = error instanceof AiError ? error.code : "failed";
  if (code === "rate-limit") {
    return "La IA gratuita permite una respuesta cada 45 segundos. Espera un momento y vuelve a intentar, o configura AI_API_KEY en .env para quitar el límite.";
  }
  if (code === "unauthorized") {
    return "La API de IA rechazó la credencial. Revisa AI_API_KEY o AI_API_URL en .env.";
  }
  return "No pude consultar la IA ahora. Prueba de nuevo en un rato.";
}

/** Llama a un endpoint compatible con OpenAI; por defecto Pollinations sin API key. */
export async function askAi(messages: readonly AiMessage[]): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60_000);

  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (config.aiApiKey) headers.Authorization = `Bearer ${config.aiApiKey}`;

    const response = await fetch(config.aiUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({ model: config.aiModel, messages, temperature: 0.7 }),
      signal: controller.signal,
    });
    const text = await response.text();

    if (!response.ok) {
      if (response.status === 402 || response.status === 429 || /FREE_LIMIT|rate.?limit/i.test(text)) {
        throw new AiError("rate-limit");
      }
      if (response.status === 401 || response.status === 403) throw new AiError("unauthorized");
      throw new AiError("failed");
    }

    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      throw new AiError("failed");
    }

    const content = aiContent(data);
    if (!content) throw new AiError("failed");
    return content;
  } catch (error) {
    if (error instanceof AiError) throw error;
    throw new AiError("failed", error instanceof Error ? error.message : undefined);
  } finally {
    clearTimeout(timer);
  }
}
