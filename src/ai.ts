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

const AI_URL = "https://text.pollinations.ai/openai";
const AI_MODEL = "openai-fast";
const AI_TEMPERATURE = 0.7;
const AI_TIMEOUT_MS = 60_000;

export const AI_SYSTEM_PROMPT = config.aiSystemPrompt;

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
    return "La API de IA rechazó la credencial. Revisa AI_API_KEY en .env.";
  }
  return "No pude consultar la IA ahora. Prueba de nuevo en un rato.";
}

/** Llama a un endpoint compatible con OpenAI; por defecto Pollinations sin API key. */
export async function askAi(messages: readonly AiMessage[]): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (config.aiApiKey) headers.Authorization = `Bearer ${config.aiApiKey}`;

    const response = await fetch(AI_URL, {
      method: "POST",
      headers,
      body: JSON.stringify({ model: AI_MODEL, messages, temperature: AI_TEMPERATURE }),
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
