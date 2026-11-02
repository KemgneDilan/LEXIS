import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

function loadEnvironmentFile() {
  const file = resolve(".env");
  if (!existsSync(file)) return;
  const content = readFileSync(file, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2");
    }
  }
}

await loadEnvironmentFile();

const port = Number(process.env.API_PORT || 3001);
const modelName = process.env.OPENAI_MODEL || "gpt-4o-mini";
const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
const registers = [
  { id: "academique", name: "Académique", description: "Rigueur syntaxique · Lexique institutionnel", color: "sand" },
  { id: "professionnel", name: "Professionnel", description: "Efficacité neutre · Cadre d’entreprise", color: "blue" },
  { id: "soutenu", name: "Soutenu", description: "Élégance naturelle · Usage distingué", color: "green" },
  { id: "litteraire", name: "Littéraire", description: "Esthétique cadencée · Lexique choisi", color: "rose" },
  { id: "administratif", name: "Administratif", description: "Terminologie statutaire · Précision formelle", color: "gray" },
];

function sendJson(response, status, data) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(JSON.stringify(data));
}

async function readJson(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (Buffer.byteLength(body) > 24_000) {
      const error = new Error("La requête est trop volumineuse.");
      error.status = 413;
      throw error;
    }
  }
  try {
    return JSON.parse(body);
  } catch {
    const error = new Error("Le corps de la requête doit être un JSON valide.");
    error.status = 400;
    throw error;
  }
}

function extractModelText(content) {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .filter((part) => typeof part?.text === "string")
      .map((part) => part.text)
      .join("\n");
  }
  return "";
}

function parseModelJson(content) {
  const cleaned = content.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("Le modèle a renvoyé un format inattendu.");
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    throw new Error("La réponse du modèle n’est pas un JSON valide.");
  }
}

function getProviderErrorDetails(response, body) {
  const providerMessage = typeof body?.error?.message === "string"
    ? body.error.message
    : typeof body?.message === "string"
      ? body.message
      : "";
  const detail = providerMessage.trim().replace(/\s+/g, " ").slice(0, 300);
  const providerCode = typeof body?.error?.status === "string"
    ? body.error.status
    : typeof body?.error?.code === "string" || typeof body?.error?.code === "number"
      ? String(body.error.code)
      : String(response.status);
  const requestId = response.headers.get("x-goog-request-id")
    || response.headers.get("x-request-id")
    || "";

  return { detail, providerCode, requestId };
}

function createProviderError(response, body) {
  const { detail, providerCode, requestId } = getProviderErrorDetails(response, body);
  let message;
  if (response.status === 401 || response.status === 403) {
    message = "La clé API est refusée. Vérifiez qu’elle est active et autorisée pour ce fournisseur.";
  } else if (response.status === 404) {
    message = `Le modèle « ${modelName} » est introuvable ou indisponible pour ce compte. Vérifiez OPENAI_MODEL.`;
  } else if (response.status === 429) {
    message = "Le quota ou la limite de requêtes du fournisseur est atteint. Attendez avant de réessayer.";
  } else if (response.status === 503) {
    message = "Le fournisseur a temporairement refusé la requête (503). Lexis a réessayé automatiquement ; réessayez dans quelques instants.";
  } else if (response.status === 502 || response.status === 504) {
    message = `Le fournisseur est temporairement indisponible (${response.status}). Lexis a réessayé automatiquement ; réessayez dans quelques instants.`;
  } else if (response.status === 400) {
    message = "Le fournisseur a refusé la requête. Vérifiez le modèle et les paramètres de l’API.";
  } else {
    message = `Le fournisseur du modèle a répondu avec le statut ${response.status}.`;
  }
  if (detail) message += ` Détail : ${detail}`;
  if (requestId) message += ` Référence : ${requestId}.`;

  const error = new Error(message);
  error.status = response.status === 429 ? 429 : response.status >= 500 ? response.status : 502;
  error.code = providerCode;
  error.retryable = [502, 503, 504].includes(response.status);
  throw error;
}

function retryDelay(response, attempt) {
  const retryAfter = response.headers.get("retry-after");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    const delay = Number.isFinite(seconds)
      ? seconds * 1000
      : Date.parse(retryAfter) - Date.now();
    if (Number.isFinite(delay) && delay > 0) return Math.min(delay, 5000);
  }
  return 750 * (2 ** attempt);
}

async function requestModel({ system, user }) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    const error = new Error("L’API du modèle n’est pas configurée. Ajoutez OPENAI_API_KEY dans le fichier .env.");
    error.status = 503;
    throw error;
  }

  const requestBody = JSON.stringify({
    model: modelName,
    temperature: 0.35,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  });

  for (let attempt = 0; attempt < 3; attempt += 1) {
    let response;
    try {
      response = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: requestBody,
        signal: AbortSignal.timeout(30_000),
      });
    } catch (cause) {
      if (attempt < 2 && (cause?.name === "TimeoutError" || cause instanceof TypeError)) {
        await new Promise((resolveDelay) => setTimeout(resolveDelay, 750 * (2 ** attempt)));
        continue;
      }
      const error = new Error(
        cause?.name === "TimeoutError"
          ? "Le fournisseur n’a pas répondu à temps après plusieurs tentatives. Vérifiez votre connexion puis réessayez."
          : "Lexis n’arrive pas à joindre le fournisseur. Vérifiez votre connexion puis réessayez.",
      );
      error.status = cause?.name === "TimeoutError" ? 504 : 502;
      error.retryable = true;
      throw error;
    }

    if (!response.ok) {
      let payload = {};
      try {
        payload = await response.json();
      } catch {
        payload = {};
      }
      if ([502, 503, 504].includes(response.status) && attempt < 2) {
        await new Promise((resolveDelay) => setTimeout(resolveDelay, retryDelay(response, attempt)));
        continue;
      }
      createProviderError(response, payload);
    }

    const payload = await response.json();
    const content = extractModelText(payload.choices?.[0]?.message?.content);
    if (!content) throw new Error("Le fournisseur n’a renvoyé aucun texte.");
    return parseModelJson(content);
  }

  throw new Error("Le fournisseur est temporairement indisponible après plusieurs tentatives. Réessayez dans quelques instants.");
}

function normalizeReformulations(data, multi, requestedRegister) {
  const items = data.reformulations;
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("Le modèle n’a produit aucune reformulation.");
  }
  if (multi && items.length < registers.length) {
    throw new Error("Le modèle n’a pas produit les cinq registres attendus. Réessayez.");
  }
  const count = multi ? registers.length : 1;
  return items.slice(0, count).map((item, index) => {
    const register = multi
      ? registers[index]
      : registers.find((style) => style.name.toLocaleLowerCase("fr") === requestedRegister.toLocaleLowerCase("fr")) || registers[2];
    const text = typeof item === "string" ? item.trim() : item?.texte?.trim();
    if (!text) throw new Error("Le modèle a renvoyé une proposition vide.");
    return { ...register, text };
  });
}

async function handleReformulate(request, response) {
  const body = await readJson(request);
  const phrase = typeof body.phrase === "string" ? body.phrase.trim() : "";
  if (!phrase || phrase.length > 10_000) {
    return sendJson(response, 400, { error: "Saisissez une phrase de 1 à 10 000 caractères." });
  }

  const context = typeof body.contexte === "string" ? body.contexte.slice(0, 100) : "Général";
  const level = typeof body.niveau === "string" ? body.niveau.slice(0, 100) : "Soutenu";
  const requestedRegister = typeof body.registre === "string" ? body.registre : "Soutenu";
  const multi = body.multi_contextes === true;
  const system = [
    "Tu es Lexis, un assistant de reformulation en français.",
    "Conserve exactement le sens et les informations de la phrase. N’invente aucun détail.",
    "Retourne uniquement un objet JSON valide contenant une clé reformulations, un tableau d’objets {\"texte\":\"...\"}.",
    multi
      ? "Fournis exactement cinq formulations, dans cet ordre : académique, professionnel, soutenu, littéraire, administratif. Seule la formulation change, jamais le sens."
      : `Fournis exactement une formulation au registre ${requestedRegister} et au niveau de formalité ${level}.`,
    `Contexte d’usage : ${context}.`,
  ].join(" ");
  const data = await requestModel({ system, user: phrase });
  return sendJson(response, 200, { reformulations: normalizeReformulations(data, multi, requestedRegister), model: modelName });
}

async function handleConversation(request, response) {
  const body = await readJson(request);
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const history = Array.isArray(body.messages) ? body.messages.slice(-12) : [];
  if (!message || message.length > 5_000) {
    return sendJson(response, 400, { error: "Saisissez un message de 1 à 5 000 caractères." });
  }
  const level = typeof body.niveau === "string" ? body.niveau.slice(0, 100) : "Soutenu";
  const requestedRegister = typeof body.registre === "string" ? body.registre.slice(0, 100) : "Soutenu";
  const context = typeof body.contexte === "string" ? body.contexte.slice(0, 100) : "Général";
  const address = body.adresse === "Tutoiement" ? "Tutoiement" : "Vouvoiement";
  const transcript = history
    .filter((item) => (item?.role === "user" || item?.role === "assistant") && typeof item.content === "string")
    .map((item) => `${item.role === "user" ? "Texte original" : "Réponse reformulée"} : ${item.content}`)
    .join("\n");
  const system = [
    "Tu es Lexis, un assistant de reformulation conversationnelle en français.",
    "Reformule fidèlement le nouveau message sans ajouter d’information et conserve la continuité avec l’échange.",
    `Utilise le ${address.toLowerCase()}, le registre ${requestedRegister} et le niveau de formalité ${level}.`,
    `Contexte : ${context}.`,
    "Retourne uniquement un objet JSON valide de la forme {\"texte\":\"...\"}.",
  ].join(" ");
  const data = await requestModel({
    system,
    user: `${transcript ? `Échange précédent :\n${transcript}\n\n` : ""}Nouveau message : ${message}`,
  });
  if (typeof data.texte !== "string" || !data.texte.trim()) {
    throw new Error("Le modèle a renvoyé une réponse de conversation vide.");
  }
  return sendJson(response, 200, { text: data.texte.trim(), model: modelName });
}

const server = createServer(async (request, response) => {
  const pathname = new URL(request.url || "/", "http://localhost").pathname;
  if (request.method === "GET" && pathname === "/api/health") {
    return sendJson(response, 200, {
      configured: Boolean(process.env.OPENAI_API_KEY),
      model: modelName,
      provider: baseUrl,
    });
  }
  if (request.method !== "POST") {
    return sendJson(response, 404, { error: "Route API introuvable." });
  }
  try {
    if (pathname === "/api/reformulate") return await handleReformulate(request, response);
    if (pathname === "/api/conversation") return await handleConversation(request, response);
    return sendJson(response, 404, { error: "Route API introuvable." });
  } catch (error) {
    const status = Number.isInteger(error?.status) ? error.status : 502;
    const message = error?.name === "TimeoutError"
      ? "Le modèle met trop de temps à répondre. Réessayez."
      : error instanceof Error
        ? error.message
        : "Une erreur inattendue est survenue pendant la requête au modèle.";
    return sendJson(response, status, {
      error: message,
      ...(error?.code ? { code: error.code } : {}),
      ...(error?.retryable ? { retryable: true } : {}),
    });
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`API Lexis prête sur http://127.0.0.1:${port}`);
});
