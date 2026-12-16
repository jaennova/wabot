import type { CommandCategory } from "../types.js";

export interface CategoryInfo {
  id: CommandCategory;
  label: string;
  emoji: string;
  keywords: readonly string[];
}

/** Fuente única de las categorías: el menú y el registro usan esta lista. */
export const COMMAND_CATEGORIES: readonly CategoryInfo[] = [
  { id: "info", label: "Información", emoji: "ℹ️", keywords: ["info", "informacion", "information"] },
  { id: "grupo", label: "Grupos", emoji: "👥", keywords: ["grupo", "grupos", "group", "groups"] },
  { id: "moderacion", label: "Moderación", emoji: "🛡️", keywords: ["moderacion", "moderation", "mod"] },
  { id: "stickers", label: "Stickers", emoji: "🎨", keywords: ["stickers", "sticker", "figuritas"] },
  { id: "utilidad", label: "Utilidades", emoji: "🧰", keywords: ["utilidad", "utilidades", "utility", "utiles"] },
];

export function normalizeCategory(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export function selectCategories(filter: string): CategoryInfo[] {
  if (!filter) return [...COMMAND_CATEGORIES];
  const needle = normalizeCategory(filter);
  return COMMAND_CATEGORIES.filter(
    (category) =>
      normalizeCategory(category.label).startsWith(needle) ||
      category.keywords.some((keyword) => keyword.startsWith(needle)),
  );
}
