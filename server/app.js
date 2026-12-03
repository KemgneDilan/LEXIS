import { createHash, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { LIMITS, REGISTERS } from "../shared/options.js";
import { HttpError, createStaticHandler, openEventStream, readJson, sendEvent, sendJson } from "./http.js";
import { extractPartialString, parseModelJson } from "./json.js";
import {
  buildConversationPrompt,
  buildCorrectionPrompt,
  buildEvaluationPrompt,
  buildExercisePrompt,
  buildReformulatePrompt,
  normalizeCorrection,
  normalizeEvaluation,
  normalizeExercise,
  normalizeReformulation,
  pickDifficulty,
  pickRegister,
  readExamples,
  readStyleOptions,
  readText,
  readThread,
} from "./prompts.js";
import { resolveProvider } from "./config.js";
import { callModel, testProvider } from "./provider.js";
import { createSettingsStore, maskKey, validateSettingsPatch } from "./settings.js";

function digest(value) {
  return createHash("sha256").update(value).digest();
}

function createRateLimiter(limitPerMinute) {
  const hits = new Map();
  return function check(key) {
    if (!limitPerMinute || limitPerMinute <= 0) return 0;
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((time) => now - time < 60_000);
    if (recent.length >= limitPerMinute) {
      hits.set(key, recent);
      return Math.ceil((60_000 - (now - recent[0])) / 1000);
    }
    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 5_000) {
      for (const [entry, times] of hits) if (!times.some((time) => now - time < 60_000)) hits.delete(entry);
    }
    return 0;
  };
}

function isLoopback(address = "") {
  return address === "::1" || address.startsWith("127.") || address === "::ffff:127.0.0.1";
}

/** Bloque les requêtes envoyées par un autre site (CSRF) ; les extensions de navigateur restent autorisées. */
function isForeignOrigin(request) {
  const origin = request.headers.origin;
  if (!origin || origin === "null") return false;
  if (/^(chrome|moz)-extension:\/\//.test(origin)) return false;
  try {
    return new URL(origin).host !== request.headers.host;
  } catch {
    return true;
  }
}

function clientAddress(request, trustProxy) {
  if (trustProxy) {
    const forwarded = request.headers["x-forwarded-for"];
    if (typeof forwarded === "string" && forwarded) return forwarded.split(",")[0].trim();
  }
  return request.socket.remoteAddress || "inconnu";
}

/** Gestionnaire HTTP (req, res), utilisable avec node:http ou comme fonction Vercel. */
export function createLexisHandler(config, { callModelImpl = callModel, settingsStore } = {}) {
  const serveStatic = createStaticHandler(config.staticDir);
  const store = settingsStore || createSettingsStore(config.settingsFile);
  const provider = () => resolveProvider(config, store.get());
  const isRateLimited = createRateLimiter(config.rateLimitPerMinute);
  const expectedToken = config.accessToken ? digest(config.accessToken) : null;

  function isAuthorized(request) {
    if (!expectedToken) return true;
    const header = request.headers.authorization || "";
    const provided = header.startsWith("Bearer ") ? header.slice(7) : request.headers["x-lexis-token"] || "";
    return typeof provided === "string" && provided !== "" && timingSafeEqual(digest(provided), expectedToken);
  }

  /** Modifier la clé : réservé au code d'accès s'il existe, sinon à la machine locale. */
  function canConfigure(request) {
    if (config.readOnlySettings) return false;
    if (expectedToken) return isAuthorized(request);
    // Derrière un proxy inverse, toutes les requêtes semblent locales : l'exception ne s'applique plus.
    const proxied = request.headers["x-forwarded-for"] || request.headers.forwarded || request.headers["x-real-ip"];
    return !proxied && isLoopback(request.socket.remoteAddress);
  }

  function settingsView() {
    const current = provider();
    return {
      baseUrl: current.baseUrl,
      model: current.model,
      jsonMode: current.jsonMode,
      hasApiKey: Boolean(current.apiKey),
      apiKeyHint: maskKey(current.apiKey),
      localProvider: current.isLocalProvider,
      sources: current.sources,
      persisted: Boolean(config.settingsFile),
    };
  }

  /**
   * Exécute un appel au modèle. En mode streaming, la réponse devient un flux SSE dès que le
   * fournisseur accepte la requête : événements « partial » (aperçu), puis « result » ou « error ».
   */
  async function runModelTask(request, response, { prompt, stream, partialPaths = [], finalize, temperature }) {
    const controller = new AbortController();
    response.on("close", () => {
      if (!response.writableFinished) controller.abort();
    });

    let lastPartialAt = 0;
    const current = provider();
    const content = await callModelImpl(current, {
      ...prompt,
      temperature,
      signal: controller.signal,
      onOpen: stream ? () => openEventStream(response) : undefined,
      onDelta: stream && partialPaths.length
        ? (raw) => {
          const now = Date.now();
          if (now - lastPartialAt < 60) return;
          lastPartialAt = now;
          const partial = {};
          for (const [name, path] of partialPaths) {
            const value = extractPartialString(raw, path);
            if (value) partial[name] = value;
          }
          sendEvent(response, "partial", partial);
        }
        : undefined,
    });

    const result = { ...finalize(parseModelJson(content)), model: current.model };
    if (stream) {
      sendEvent(response, "result", result);
      response.end();
    } else {
      sendJson(response, 200, result);
    }
  }

  const routes = {
    "/api/reformulate": (body) => {
      const text = readText(body.texte, LIMITS.text, "Le texte");
      const compare = body.mode === "comparer";
      const options = readStyleOptions(body);
      return {
        prompt: buildReformulatePrompt({ text, options, examples: readExamples(body.exemples), compare }),
        partialPaths: compare ? REGISTERS.map((item) => [item.id, [item.id, "texte"]]) : [[options.register.id, ["texte"]]],
        finalize: (data) => ({ versions: normalizeReformulation(data, { compare, register: options.register }) }),
      };
    },
    "/api/correct": (body) => {
      const text = readText(body.texte, LIMITS.text, "Le texte");
      return {
        prompt: buildCorrectionPrompt({ text, options: readStyleOptions(body) }),
        partialPaths: [["text", ["texte_corrige"]]],
        temperature: 0.1,
        finalize: normalizeCorrection,
      };
    },
    "/api/conversation": (body) => {
      const draft = readText(body.brouillon, LIMITS.message, "Le brouillon");
      const options = readStyleOptions(body);
      return {
        prompt: buildConversationPrompt({ draft, thread: readThread(body.fil), options, examples: readExamples(body.exemples) }),
        partialPaths: [["text", ["texte"]]],
        finalize: (data) => normalizeReformulation(data, { compare: false, register: options.register })[0],
      };
    },
    "/api/exercise": (body) => {
      const target = pickRegister(body.registre);
      return {
        prompt: buildExercisePrompt({ target, difficulty: pickDifficulty(body.difficulte), seed: Math.floor(Math.random() * 10_000) }),
        temperature: 0.9,
        finalize: (data) => normalizeExercise(data, target),
      };
    },
    "/api/evaluate": (body) => {
      const target = pickRegister(body.registre);
      return {
        prompt: buildEvaluationPrompt({
          sentence: readText(body.phrase, 600, "La phrase de l’exercice"),
          answer: readText(body.reponse, 1_200, "Votre réponse"),
          target,
        }),
        temperature: 0.2,
        finalize: normalizeEvaluation,
      };
    },
  };

  async function handleSettings(request, response, pathname) {
    if (!isAuthorized(request)) throw new HttpError(401, "Code d’accès manquant ou invalide. Renseignez-le dans Réglages.", { code: "auth" });
    if (request.method === "GET" && pathname === "/api/settings") return sendJson(response, 200, settingsView());
    if (!canConfigure(request)) {
      throw new HttpError(403, config.readOnlySettings
        ? "Sur cet hébergement, le fournisseur se configure avec les variables d’environnement."
        : "Pour modifier le fournisseur depuis une autre machine, définissez LEXIS_ACCESS_TOKEN sur le serveur.");
    }

    if (pathname === "/api/settings/test" && request.method === "POST") {
      const patch = validateSettingsPatch(await readJson(request, config.maxBodyBytes));
      const candidate = resolveProvider(config, { ...store.get(), ...patch });
      return sendJson(response, 200, { ok: true, ...(await testProvider(candidate)), model: candidate.model });
    }
    if (pathname === "/api/settings" && request.method === "PUT") {
      store.update(validateSettingsPatch(await readJson(request, config.maxBodyBytes)));
      return sendJson(response, 200, settingsView());
    }
    if (pathname === "/api/settings" && request.method === "DELETE") {
      store.reset();
      return sendJson(response, 200, settingsView());
    }
    throw new HttpError(405, "Méthode non autorisée.");
  }

  async function handleApi(request, response, pathname) {
    if (request.method === "GET" && pathname === "/api/health") {
      const current = provider();
      return sendJson(response, 200, {
        configured: Boolean(current.apiKey) || current.isLocalProvider,
        model: current.model,
        provider: new URL(current.baseUrl).host,
        localProvider: current.isLocalProvider,
        authRequired: Boolean(expectedToken),
        authorized: isAuthorized(request),
        canConfigure: canConfigure(request),
      });
    }

    if (request.method !== "GET") {
      if (isForeignOrigin(request)) throw new HttpError(403, "Requête refusée : origine non autorisée.");
      if (!String(request.headers["content-type"] || "").startsWith("application/json")) {
        throw new HttpError(415, "Le corps de la requête doit être envoyé en application/json.");
      }
    }

    if (pathname === "/api/settings" || pathname === "/api/settings/test") return handleSettings(request, response, pathname);

    const route = routes[pathname];
    if (!route) throw new HttpError(404, "Route API introuvable.");
    if (request.method !== "POST") throw new HttpError(405, "Méthode non autorisée.");
    if (!isAuthorized(request)) throw new HttpError(401, "Code d’accès manquant ou invalide. Renseignez-le dans Réglages.", { code: "auth" });

    const retryAfter = isRateLimited(clientAddress(request, config.trustProxy));
    if (retryAfter) {
      throw new HttpError(429, `Trop de requêtes. Réessayez dans ${retryAfter} s.`, { headers: { "Retry-After": String(retryAfter) } });
    }

    const body = await readJson(request, config.maxBodyBytes);
    const task = route(body);
    await runModelTask(request, response, { ...task, stream: body.stream === true });
  }

  return async function handle(request, response) {
    const pathname = new URL(request.url || "/", "http://localhost").pathname;
    try {
      if (pathname.startsWith("/api/")) return await handleApi(request, response, pathname);
      if (serveStatic?.(request, response, pathname)) return;
      throw new HttpError(404, "Page introuvable.");
    } catch (error) {
      if (error?.cancelled) {
        response.destroy();
        return;
      }
      const status = Number.isInteger(error?.status) ? error.status : 502;
      const payload = {
        error: error instanceof Error ? error.message : "Erreur inattendue pendant la requête au modèle.",
        ...(error?.code ? { code: error.code } : {}),
        ...(error?.retryable ? { retryable: true } : {}),
      };
      if (response.headersSent) {
        sendEvent(response, "error", payload);
        response.end();
      } else {
        sendJson(response, status, payload, error?.headers);
      }
    }
  };
}

export function createLexisServer(config, dependencies) {
  return createServer(createLexisHandler(config, dependencies));
}
