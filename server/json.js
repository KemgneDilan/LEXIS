/** Extrait l'objet JSON d'une réponse de modèle, même entourée de texte ou de balises Markdown. */
export function parseModelJson(content) {
  const cleaned = String(content).trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("Le modèle a renvoyé un format inattendu.");
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    throw new Error("La réponse du modèle n’est pas un JSON valide.");
  }
}

const ESCAPES = { '"': '"', "\\": "\\", "/": "/", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t" };

/**
 * Lit la valeur (éventuellement incomplète) d'une chaîne JSON située au chemin de clés
 * donné dans un JSON en cours de génération. Sert à afficher le texte pendant le streaming.
 */
export function extractPartialString(raw, keyPath) {
  let position = 0;
  for (const key of keyPath) {
    const index = raw.indexOf(`"${key}"`, position);
    if (index < 0) return null;
    position = index + key.length + 2;
  }
  const opening = /\s*:\s*"/y;
  opening.lastIndex = position;
  if (!opening.exec(raw)) return null;

  let index = opening.lastIndex;
  let value = "";
  while (index < raw.length) {
    const char = raw[index];
    if (char === '"') return value;
    if (char !== "\\") {
      value += char;
      index += 1;
      continue;
    }
    const next = raw[index + 1];
    if (next === undefined) break;
    if (next === "u") {
      const hex = raw.slice(index + 2, index + 6);
      if (hex.length < 4) break;
      value += String.fromCharCode(Number.parseInt(hex, 16));
      index += 6;
      continue;
    }
    value += ESCAPES[next] ?? next;
    index += 2;
  }
  return value;
}
