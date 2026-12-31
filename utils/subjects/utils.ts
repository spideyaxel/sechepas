/*
 * Vient de Papillon 8.6.2 (https://github.com/PapillonApp/Papillon), GPL-3.0.
 * Modifié pour Sèchepas le 31/12/2026.
 */
// Cache for normalized subject names
const normalizationCache = new Map<string, string>();

// Cache for cleaned subject names
const cleanNameCache = new Map<string, string>();

// Pre-computed lookup map for lesson formats
// Maps normalized subject name -> { pretty: string }
const formatLookup = new Map<string, { pretty: string }>();

/** Charge le dictionnaire des matières, à part pour ne pas alourdir le démarrage. */
export async function loadSubjectFormats(): Promise<void> {
  if (formatLookup.size > 0) return;
  const { default: lessonFormats } = await import("./lesson_formats.json");
  for (const format of lessonFormats) {
    const normalizedLabel = normalizeSubjectNameInternal(format.label);
    const data = { pretty: tidyName(format.pretty) };
    
    // Map the label itself
    if (!formatLookup.has(normalizedLabel)) {
      formatLookup.set(normalizedLabel, data);
    }

    // Map all variations
    for (const variant of format.formats) {
      const normalizedVariant = normalizeSubjectNameInternal(variant);
      if (!formatLookup.has(normalizedVariant)) {
        formatLookup.set(normalizedVariant, data);
      }
    }
  }
}

/** « Sciences Économiques &amp Sociales » → « Sciences économiques et sociales ». */
function tidyName(pretty: string): string {
  return pretty
    .replace(/\s*&(amp;?)?\s*/g, " et ")
    .replace(/D ?&apos;?\s*/gi, "d’")
    .split(" ")
    // On garde les sigles (LV1, EPS) et la première majuscule.
    .map((word, i) => (i === 0 || /\d/.test(word) || word === word.toUpperCase() ? word : word.toLowerCase()))
    .join(" ")
    .replace("de la terre", "de la Terre");
}

// Internal normalization function (not cached itself, used by cache wrapper)
function normalizeSubjectNameInternal(subject: string): string {
  if (!subject) return "";
  return subject
    .split(/\s*[>|]\s*/)[0]
    .toLowerCase()
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .replace(/[^\w\s]/gi, "")
    .replace(/s$/, "");
}

export function normalizeSubjectName(subject: string): string {
  if (!subject) return "";
  if (normalizationCache.has(subject)) {
    return normalizationCache.get(subject)!;
  }
  const result = normalizeSubjectNameInternal(subject);
  normalizationCache.set(subject, result);
  return result;
}

export function cleanSubjectName(subject: string): string {
  if (!subject) return subject;
  if (cleanNameCache.has(subject)) {
    return cleanNameCache.get(subject)!;
  }
  
  const result = subject
    .toLocaleLowerCase()
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[^\w\s]/gi, "");
    
  cleanNameCache.set(subject, result);
  return result;
}

export function getSubjectFormat(subject: string) {
  const normalized = normalizeSubjectName(subject);
  return formatLookup.get(normalized);
}
