import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { HttpError } from "./http.js";

const FIELDS = ["apiKey", "baseUrl", "model", "jsonMode"];

export function isLocalUrl(url) {
  try {
    const { hostname } = new URL(url);
    return ["localhost", "127.0.0.1", "::1", "[::1]", "host.docker.internal"].includes(hostname);
  } catch {
    return false;
  }
}

/** Adresse de la machine ou du réseau privé (où http:// reste acceptable). */
export function isPrivateUrl(url) {
  if (isLocalUrl(url)) return true;
  try {
    const { hostname } = new URL(url);
    return /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(hostname) || hostname.endsWith(".local");
  } catch {
    return false;
  }
}

/** Masque une clé : seuls les 4 derniers caractères restent visibles. */
export function maskKey(key) {
  if (!key) return "";
  return key.length <= 8 ? "••••" : `${key.slice(0, 3)}…${key.slice(-4)}`;
}

/**
 * Valide une mise à jour envoyée par l'interface.
 * - apiKey : chaîne = nouvelle clé ; null = supprimer ; absente = conserver.
 */
export function validateSettingsPatch(body) {
  const patch = {};
  if ("baseUrl" in body) {
    let url;
    try {
      url = new URL(String(body.baseUrl).trim());
    } catch {
      throw new HttpError(400, "L’adresse du fournisseur n’est pas une URL valide.");
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new HttpError(400, "L’adresse du fournisseur doit commencer par http:// ou https://.");
    if (url.protocol === "http:" && !isPrivateUrl(url.href)) {
      throw new HttpError(400, "Utilisez https:// pour un fournisseur distant : la clé API transiterait sinon en clair.");
    }
    patch.baseUrl = url.href.replace(/\/+$/, "");
  }
  if ("model" in body) {
    const model = String(body.model ?? "").trim();
    if (!model || model.length > 200 || /\s/.test(model)) throw new HttpError(400, "L’identifiant du modèle est invalide.");
    patch.model = model;
  }
  if ("apiKey" in body) {
    if (body.apiKey === null) {
      patch.apiKey = "";
    } else {
      const key = String(body.apiKey).trim();
      if (key.length > 500 || /\s/.test(key)) throw new HttpError(400, "La clé API est invalide (espaces ou longueur excessive).");
      if (key) patch.apiKey = key;
    }
  }
  if ("jsonMode" in body) patch.jsonMode = body.jsonMode !== false;
  return patch;
}

/**
 * Réglages du fournisseur modifiables depuis l'application, enregistrés dans un fichier
 * local (droits 600). Ils priment sur les valeurs du fichier .env, qui servent de valeurs par défaut.
 */
export function createSettingsStore(file) {
  let saved = {};
  if (file && existsSync(file)) {
    try {
      const parsed = JSON.parse(readFileSync(file, "utf8"));
      for (const field of FIELDS) if (field in parsed) saved[field] = parsed[field];
    } catch {
      console.warn(`Réglages illisibles dans ${file} : ils sont ignorés.`);
    }
  }

  function persist() {
    if (!file) return;
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    const temporary = `${file}.tmp`;
    writeFileSync(temporary, JSON.stringify(saved, null, 2), { mode: 0o600 });
    renameSync(temporary, file);
    chmodSync(file, 0o600);
  }

  return {
    get: () => ({ ...saved }),
    update(patch) {
      saved = { ...saved, ...patch };
      persist();
    },
    reset() {
      saved = {};
      persist();
    },
  };
}
