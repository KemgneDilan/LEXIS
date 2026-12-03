import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { isLocalUrl } from "./settings.js";

export function loadEnvFile(file = resolve(".env")) {
  if (existsSync(file)) process.loadEnvFile(file);
}

/** Configuration de démarrage. Les réglages du fournisseur servent de valeurs par défaut,
 *  remplaçables depuis l'application (voir settings.js). */
export function readConfig(env = process.env) {
  return {
    host: env.HOST || "127.0.0.1",
    port: Number(env.PORT || env.API_PORT || 3001),
    provider: {
      apiKey: env.OPENAI_API_KEY || "",
      baseUrl: (env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, ""),
      model: env.OPENAI_MODEL || "gpt-4o-mini",
      jsonMode: env.LEXIS_JSON_MODE !== "0",
    },
    timeoutMs: Number(env.LEXIS_TIMEOUT_MS || 90_000),
    accessToken: env.LEXIS_ACCESS_TOKEN || "",
    rateLimitPerMinute: Number(env.LEXIS_RATE_LIMIT ?? 30),
    trustProxy: env.LEXIS_TRUST_PROXY === "1",
    staticDir: resolve(env.LEXIS_STATIC_DIR || "dist"),
    settingsFile: env.LEXIS_SETTINGS_FILE === "" ? null : resolve(env.LEXIS_SETTINGS_FILE || join(env.LEXIS_DATA_DIR || "data", "settings.json")),
    // Sans disque persistant (Vercel), la clé ne vient que des variables d'environnement.
    readOnlySettings: env.LEXIS_READ_ONLY_SETTINGS === "1",
    maxBodyBytes: 96_000,
  };
}

/** Fusionne les valeurs par défaut et les réglages enregistrés depuis l'application. */
export function resolveProvider(config, saved) {
  const provider = { ...config.provider, ...saved };
  return {
    ...provider,
    isLocalProvider: isLocalUrl(provider.baseUrl),
    timeoutMs: config.timeoutMs,
    sources: Object.fromEntries(Object.keys(config.provider).map((key) => [key, key in saved ? "application" : "env"])),
  };
}
