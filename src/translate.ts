export const LANGUAGE_NAMES: Record<string, string> = {
  es: "Español",
  en: "Inglés",
  pt: "Portugués",
  fr: "Francés",
  de: "Alemán",
  it: "Italiano",
  ja: "Japonés",
  ko: "Coreano",
  ru: "Ruso",
  zh: "Chino",
  ar: "Árabe",
  hi: "Hindi",
};

export function languageName(code: string): string {
  return LANGUAGE_NAMES[code.toLowerCase()] ?? code.toUpperCase();
}

export async function translateText(text: string, target: string): Promise<{ text: string; source: string }> {
  const url =
    "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto" +
    `&tl=${encodeURIComponent(target)}&dt=t&q=${encodeURIComponent(text)}`;
  const response = await fetch(url, {
    signal: AbortSignal.timeout(12_000),
    headers: { "user-agent": "Mozilla/5.0" },
  });
  if (!response.ok) throw new Error(`translate ${response.status}`);

  const data = (await response.json()) as unknown[];
  const segments = data[0];
  if (!Array.isArray(segments)) throw new Error("respuesta inválida");

  const translated = segments
    .map((segment) => (Array.isArray(segment) && typeof segment[0] === "string" ? segment[0] : ""))
    .join("");
  if (!translated) throw new Error("traducción vacía");

  const source = typeof data[2] === "string" ? data[2] : "auto";
  return { text: translated, source };
}
