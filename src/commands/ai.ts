import { AI_SYSTEM_PROMPT, aiErrorMessage, askAi, type AiMessage } from "../ai.js";
import { config } from "../config.js";
import { quotedTextOf } from "../jid.js";
import type { Command } from "../types.js";

const histories = new Map<string, AiMessage[]>();
const MAX_HISTORY = config.aiHistoryLimit;
const CHUNK_SIZE = 3500;

/** Parte respuestas largas en mensajes de WhatsApp sin cortar palabras. */
export function splitReply(text: string, size = CHUNK_SIZE): string[] {
  const trimmed = text.trim();
  if (trimmed.length <= size) return [trimmed];

  const chunks: string[] = [];
  let rest = trimmed;
  while (rest.length > size) {
    let cut = rest.lastIndexOf("\n", size);
    if (cut < size * 0.5) cut = rest.lastIndexOf(" ", size);
    if (cut < size * 0.5) cut = size;
    chunks.push(rest.slice(0, cut).trimEnd());
    rest = rest.slice(cut).trimStart();
  }
  if (rest) chunks.push(rest);
  return chunks;
}

export const ai: Command = {
  name: "ia",
  english: "ai",
  short: ["chat"],
  description: "Pregunta a una IA (usa reset para borrar la memoria del chat)",
  usage: "<pregunta> | reset",
  category: "utilidad",
  run: async (ctx) => {
    const text = ctx.args.join(" ").trim();
    if (!text) {
      await ctx.reply(
        `Usa ${ctx.prefix}${ctx.command} <pregunta>. Ejemplo: ${ctx.prefix}${ctx.command} ¿Qué es un agujero negro?`,
      );
      return;
    }

    if (/^(reset|reiniciar|limpiar|olvidar)$/i.test(text)) {
      histories.delete(ctx.jid);
      ctx.log("memoria de IA reiniciada");
      await ctx.reply("🧹 Memoria de la IA reiniciada en este chat.");
      return;
    }

    const quoted = quotedTextOf(ctx.msg);
    const prompt = quoted ? `${text}\n\nMensaje citado como contexto:\n${quoted.slice(0, 2000)}` : text;
    const history = histories.get(ctx.jid) ?? [];
    const messages: AiMessage[] = [
      { role: "system", content: AI_SYSTEM_PROMPT },
      ...history,
      { role: "user", content: prompt },
    ];

    try {
      const answer = await askAi(messages);
      const turn: AiMessage[] = [
        { role: "user", content: prompt },
        { role: "assistant", content: answer },
      ];
      const next = [...history, ...turn].slice(-MAX_HISTORY);
      histories.set(ctx.jid, next);

      for (const chunk of splitReply(answer)) {
        await ctx.reply(chunk);
      }
      ctx.log("respuesta de IA", { chars: answer.length });
    } catch (error) {
      ctx.log("consulta de IA fallida", {
        reason: error instanceof Error ? error.message : String(error),
      });
      await ctx.reply(aiErrorMessage(error));
    }
  },
};
