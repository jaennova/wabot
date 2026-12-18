import { afterEach, describe, expect, it, vi } from "vitest";
import { aiContent, AiError, aiErrorMessage, askAi } from "../src/ai.js";
import { splitReply } from "../src/commands/ai.js";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe("aiContent", () => {
  it("extrae el texto de una respuesta compatible con OpenAI", () => {
    expect(aiContent({ choices: [{ message: { content: " Hola " } }] })).toBe("Hola");
  });

  it("devuelve null si viene vacío o con otro formato", () => {
    expect(aiContent({ choices: [{ message: { content: "   " } }] })).toBeNull();
    expect(aiContent({})).toBeNull();
    expect(aiContent(null)).toBeNull();
  });
});

describe("askAi", () => {
  it("hace POST al endpoint configurado y devuelve la respuesta", async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ choices: [{ message: { content: "Todo bien" } }] }), { status: 200 }),
    ) as unknown as typeof fetch;

    await expect(askAi([{ role: "user", content: "hola" }])).resolves.toBe("Todo bien");
    expect(globalThis.fetch).toHaveBeenCalledOnce();
    const [, options] = (globalThis.fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(options.method).toBe("POST");
  });

  it("detecta el límite gratuito como rate-limit", async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ success: false, error: { code: "FREE_LIMIT" } }), { status: 402 }),
    ) as unknown as typeof fetch;

    await expect(askAi([{ role: "user", content: "hola" }])).rejects.toMatchObject({ code: "rate-limit" });
  });

  it("traduce errores de credencial", () => {
    expect(aiErrorMessage(new AiError("unauthorized"))).toContain("AI_API_KEY");
    expect(aiErrorMessage(new AiError("rate-limit"))).toContain("45 segundos");
    expect(aiErrorMessage(new Error("x"))).toContain("No pude consultar");
  });
});

describe("splitReply", () => {
  it("deja las respuestas cortas intactas", () => {
    expect(splitReply(" Hola ")).toEqual(["Hola"]);
  });

  it("parte respuestas largas sin pasar el límite", () => {
    const chunks = splitReply("palabra ".repeat(100).trim(), 50);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length <= 50)).toBe(true);
    expect(chunks.join(" ").replace(/\s+/g, " ")).toBe("palabra ".repeat(100).trim());
  });
});
