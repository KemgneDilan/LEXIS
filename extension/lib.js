// Fonctions partagées par le service worker, la fenêtre et la page d'options.
// shared-options.js est une copie de ../shared/options.js (npm run extension:sync).
export { REGISTERS, VARIANTS } from "./shared-options.js";

export const DEFAULT_SETTINGS = {
  serverUrl: "http://127.0.0.1:3001",
  token: "",
  variante: "france",
  registre: "professionnel",
};

export async function loadSettings() {
  return { ...DEFAULT_SETTINGS, ...(await chrome.storage.sync.get(Object.keys(DEFAULT_SETTINGS))) };
}

/**
 * Appelle le serveur Lexis. action = "correct" ou un identifiant de registre.
 * Renvoie { text, explanations }.
 */
export async function callLexis(action, text, settings) {
  const isCorrection = action === "correct";
  const base = settings.serverUrl.replace(/\/+$/, "");
  let response;
  try {
    response = await fetch(`${base}/api/${isCorrection ? "correct" : "reformulate"}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(settings.token ? { Authorization: `Bearer ${settings.token}` } : {}),
      },
      body: JSON.stringify({ texte: text, registre: action, mode: "unique", variante: settings.variante }),
    });
  } catch {
    throw new Error(`Serveur Lexis injoignable (${base}). Vérifiez qu’il est lancé et l’adresse dans les options.`);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Erreur du serveur Lexis (${response.status}).`);
  if (isCorrection) {
    return {
      text: data.text,
      explanations: data.corrections.map((item) => ({ before: item.before, after: item.after, reason: item.explanation })),
    };
  }
  return { text: data.versions[0].text, explanations: data.versions[0].explanations };
}
