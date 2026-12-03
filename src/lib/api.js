let accessToken = "";

export function setAccessToken(token) {
  accessToken = token || "";
}

export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function authHeaders() {
  return accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
}

export async function fetchHealth() {
  const response = await fetch("/api/health", { headers: authHeaders() });
  if (!response.ok) throw new ApiError("État de l’API indisponible.", response.status);
  return response.json();
}

async function requestJson(method, path, body) {
  const response = await fetch(path, {
    method,
    headers: { "Content-Type": "application/json", ...authHeaders() },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(data.error || `Erreur serveur (${response.status}).`, response.status, data.code);
  return data;
}

/** Réglages du fournisseur stockés sur le serveur (la clé n'est jamais renvoyée, seulement un indice). */
export const providerSettings = {
  get: () => requestJson("GET", "/api/settings"),
  save: (patch) => requestJson("PUT", "/api/settings", patch),
  test: (patch) => requestJson("POST", "/api/settings/test", patch),
  reset: () => requestJson("DELETE", "/api/settings"),
};

function parseEvent(block) {
  let event = "message";
  let data = "";
  for (const line of block.split("\n")) {
    if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) data += line.slice(5).trim();
  }
  return { event, data: data ? JSON.parse(data) : null };
}

/**
 * Appelle une route de l'API Lexis. Avec onPartial, la réponse arrive en streaming (SSE)
 * et onPartial reçoit les aperçus successifs ; la promesse se résout avec le résultat final.
 */
export async function callApi(path, body, { signal, onPartial } = {}) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream, application/json", ...authHeaders() },
    body: JSON.stringify({ ...body, stream: Boolean(onPartial) }),
    signal,
  });

  const type = response.headers.get("content-type") || "";
  if (!type.includes("text/event-stream")) {
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new ApiError(data.error || `Erreur serveur (${response.status}).`, response.status, data.code);
    return data;
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    let separator;
    while ((separator = buffer.indexOf("\n\n")) >= 0) {
      const { event, data } = parseEvent(buffer.slice(0, separator));
      buffer = buffer.slice(separator + 2);
      if (event === "partial") onPartial?.(data);
      else if (event === "result") return data;
      else if (event === "error") throw new ApiError(data?.error || "Erreur pendant la génération.", 502, data?.code);
    }
  }
  throw new ApiError("La connexion au serveur a été interrompue avant la fin de la réponse.", 502);
}

export function isAbort(error) {
  return error?.name === "AbortError";
}
