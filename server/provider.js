import { HttpError } from "./http.js";

const RETRYABLE_STATUSES = new Set([502, 503, 504]);
const MAX_ATTEMPTS = 3;

function wait(ms, signal) {
  return new Promise((resolveWait, rejectWait) => {
    const timer = setTimeout(resolveWait, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      rejectWait(signal.reason);
    }, { once: true });
  });
}

function retryDelay(response, attempt) {
  const retryAfter = response?.headers.get("retry-after");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    const delay = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(retryAfter) - Date.now();
    if (Number.isFinite(delay) && delay > 0) return Math.min(delay, 5_000);
  }
  return 750 * 2 ** attempt;
}

export function providerError(status, body, headers, modelName) {
  const rawMessage = body?.error?.message ?? body?.message ?? (typeof body?.error === "string" ? body.error : "");
  const detail = String(rawMessage || "").trim().replace(/\s+/g, " ").slice(0, 300);
  const requestId = headers?.get?.("x-request-id") || headers?.get?.("x-goog-request-id") || "";

  let message;
  if (status === 401 || status === 403) {
    message = "La clé API est refusée. Vérifiez qu’elle est active et autorisée pour ce fournisseur.";
  } else if (status === 404) {
    message = `Le modèle « ${modelName} » est introuvable ou indisponible pour ce compte. Vérifiez l’identifiant du modèle dans Réglages.`;
  } else if (status === 429) {
    message = "Le quota ou la limite de requêtes du fournisseur est atteint. Attendez avant de réessayer.";
  } else if (RETRYABLE_STATUSES.has(status)) {
    message = `Le fournisseur est temporairement indisponible (${status}). Lexis a réessayé automatiquement ; réessayez dans quelques instants.`;
  } else if (status === 400) {
    message = "Le fournisseur a refusé la requête. Vérifiez le modèle et, s’il ne gère pas le mode JSON, désactivez-le dans Réglages.";
  } else {
    message = `Le fournisseur du modèle a répondu avec le statut ${status}.`;
  }
  if (detail) message += ` Détail : ${detail}`;
  if (requestId) message += ` Référence : ${requestId}.`;

  return new HttpError(status === 429 ? 429 : status >= 500 ? status : 502, message, {
    retryable: RETRYABLE_STATUSES.has(status),
  });
}

async function* readServerSentEvents(body) {
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const chunk of body) {
    buffer += decoder.decode(chunk, { stream: true });
    let newline;
    while ((newline = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (line.startsWith("data:")) yield line.slice(5).trim();
    }
  }
  const rest = buffer.trim();
  if (rest.startsWith("data:")) yield rest.slice(5).trim();
}

function messageText(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map((part) => (typeof part?.text === "string" ? part.text : "")).join("");
  return "";
}

/**
 * Appelle un endpoint compatible OpenAI (/chat/completions) en streaming.
 * - onOpen : appelé une fois que le fournisseur a accepté la requête (avant le premier jeton) ;
 * - onDelta : appelé avec le texte cumulé à chaque fragment reçu.
 * Renvoie le texte complet produit par le modèle.
 */
export async function callModel(config, { system, user, temperature = 0.35, signal, onOpen, onDelta }) {
  if (!config.apiKey && !config.isLocalProvider) {
    throw new HttpError(503, "Aucune clé API n’est configurée. Renseignez-la dans Réglages › Fournisseur.", { code: "setup" });
  }

  const body = JSON.stringify({
    model: config.model,
    temperature,
    stream: true,
    ...(config.jsonMode ? { response_format: { type: "json_object" } } : {}),
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  });

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(config.timeoutMs)].filter(Boolean));
    let response;
    try {
      response = await fetch(`${config.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
          "Content-Type": "application/json",
          Accept: "text/event-stream, application/json",
        },
        body,
        signal: requestSignal,
      });
    } catch (cause) {
      if (signal?.aborted) throw new HttpError(499, "Requête annulée.", { cancelled: true });
      const timedOut = cause?.name === "TimeoutError";
      if (attempt < MAX_ATTEMPTS - 1 && (timedOut || cause instanceof TypeError)) {
        await wait(750 * 2 ** attempt, signal);
        continue;
      }
      throw new HttpError(
        timedOut ? 504 : 502,
        timedOut
          ? "Le fournisseur n’a pas répondu à temps après plusieurs tentatives. Réessayez."
          : `Lexis n’arrive pas à joindre le fournisseur (${config.baseUrl}). Vérifiez votre connexion ou l’adresse du fournisseur dans Réglages.`,
        { retryable: true },
      );
    }

    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      if (RETRYABLE_STATUSES.has(response.status) && attempt < MAX_ATTEMPTS - 1) {
        await wait(retryDelay(response, attempt), signal);
        continue;
      }
      throw providerError(response.status, payload, response.headers, config.model);
    }

    onOpen?.();
    try {
      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("text/event-stream")) {
        const payload = await response.json();
        const text = messageText(payload?.choices?.[0]?.message?.content);
        if (!text) throw new Error("Le fournisseur n’a renvoyé aucun texte.");
        onDelta?.(text);
        return text;
      }

      let text = "";
      for await (const data of readServerSentEvents(response.body)) {
        if (data === "[DONE]") break;
        let event;
        try {
          event = JSON.parse(data);
        } catch {
          continue;
        }
        if (event?.error) throw providerError(502, event, null, config.model);
        const piece = messageText(event?.choices?.[0]?.delta?.content);
        if (piece) {
          text += piece;
          onDelta?.(text);
        }
      }
      if (!text) throw new Error("Le fournisseur n’a renvoyé aucun texte.");
      return text;
    } catch (error) {
      if (signal?.aborted) throw new HttpError(499, "Requête annulée.", { cancelled: true });
      if (error?.name === "TimeoutError") throw new HttpError(504, "Le modèle met trop de temps à répondre. Réessayez.");
      throw error;
    }
  }

  throw new HttpError(503, "Le fournisseur reste indisponible après plusieurs tentatives. Réessayez dans quelques instants.");
}

/**
 * Vérifie la connexion au fournisseur via GET /models (sans consommer de jetons).
 * Renvoie { modelFound, models } ; modelFound vaut null si le fournisseur ne liste pas ses modèles.
 */
export async function testProvider(provider) {
  if (!provider.apiKey && !provider.isLocalProvider) {
    throw new HttpError(400, "Renseignez une clé API pour tester ce fournisseur.");
  }
  let response;
  try {
    response = await fetch(`${provider.baseUrl}/models`, {
      headers: provider.apiKey ? { Authorization: `Bearer ${provider.apiKey}` } : {},
      signal: AbortSignal.timeout(10_000),
    });
  } catch (cause) {
    throw new HttpError(502, cause?.name === "TimeoutError"
      ? "Le fournisseur n’a pas répondu en 10 secondes."
      : `Impossible de joindre ${provider.baseUrl}. Vérifiez l’adresse et votre connexion.`);
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    // Certains fournisseurs n'exposent pas /models : une 404 n'invalide pas la clé.
    if (response.status === 404) return { modelFound: null, models: [] };
    throw providerError(response.status, payload, response.headers, provider.model);
  }
  const models = Array.isArray(payload?.data) ? payload.data.map((item) => item?.id).filter((id) => typeof id === "string") : [];
  return { modelFound: models.length ? models.includes(provider.model) : null, models: models.sort().slice(0, 200) };
}
