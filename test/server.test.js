import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { REGISTERS } from "../shared/options.js";
import { createLexisServer } from "../server/app.js";
import { readConfig } from "../server/config.js";

/** Faux fournisseur compatible OpenAI : renvoie en streaming la réponse définie par chaque test. */
let nextReply = () => ({ texte: "Bonjour", explications: [] });
let lastRequest = null;
const provider = createServer(async (request, response) => {
  if (request.method === "GET" && request.url === "/models") {
    const ok = request.headers.authorization === "Bearer bonne-cle";
    response.writeHead(ok ? 200 : 401, { "Content-Type": "application/json" });
    response.end(JSON.stringify(ok ? { data: [{ id: "gpt-test" }, { id: "autre" }] } : { error: { message: "invalid key" } }));
    return;
  }
  let body = "";
  for await (const chunk of request) body += chunk;
  lastRequest = JSON.parse(body);
  const reply = nextReply(lastRequest);
  if (reply.status) {
    response.writeHead(reply.status, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ error: { message: reply.message } }));
    return;
  }
  const content = JSON.stringify(reply);
  response.writeHead(200, { "Content-Type": "text/event-stream" });
  for (let index = 0; index < content.length; index += 7) {
    response.write(`data: ${JSON.stringify({ choices: [{ delta: { content: content.slice(index, index + 7) } }] })}\n\n`);
  }
  response.end("data: [DONE]\n\n");
});

function listen(server) {
  return new Promise((resolveListen) => server.listen(0, "127.0.0.1", () => resolveListen(`http://127.0.0.1:${server.address().port}`)));
}

const settingsDir = mkdtempSync(join(tmpdir(), "lexis-test-"));
let providerUrl;
let lexis;
let lexisUrl;
let settingsFile;

async function startLexis(env = {}) {
  lexis?.close();
  settingsFile = join(settingsDir, `settings-${Date.now()}-${Math.random()}.json`);
  const config = readConfig({ OPENAI_API_KEY: "test", OPENAI_BASE_URL: providerUrl, LEXIS_STATIC_DIR: "/nonexistent", LEXIS_RATE_LIMIT: "0", LEXIS_SETTINGS_FILE: settingsFile, ...env });
  lexis = createLexisServer(config);
  lexisUrl = await listen(lexis);
}

function post(path, body, headers = {}, method = "POST") {
  return fetch(`${lexisUrl}${path}`, { method, headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
}

before(async () => {
  providerUrl = await listen(provider);
  await startLexis();
});

after(() => {
  lexis.close();
  provider.close();
});

describe("API Lexis", () => {
  it("refuse de modifier le fournisseur quand les réglages sont en lecture seule", async () => {
    await startLexis({ LEXIS_READ_ONLY_SETTINGS: "1", LEXIS_ACCESS_TOKEN: "secret" });
    const headers = { Authorization: "Bearer secret" };
    const response = await post("/api/settings", { baseUrl: "https://attaquant.example" }, headers, "PUT");
    assert.equal(response.status, 403);
    assert.equal((await post("/api/settings/test", { baseUrl: "https://attaquant.example" }, headers)).status, 403);
    await startLexis();
  });

  it("expose l'état de configuration", async () => {
    const data = await (await fetch(`${lexisUrl}/api/health`)).json();
    assert.equal(data.configured, true);
    assert.equal(data.authRequired, false);
    assert.equal(data.localProvider, true);
  });

  it("reformule en JSON classique", async () => {
    nextReply = () => ({ texte: "Je vous remercie.", explications: [{ avant: "merci", apres: "je vous remercie", raison: "registre soutenu" }] });
    const response = await post("/api/reformulate", { texte: "merci", registre: "soutenu" });
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(data.versions[0].registerId, "soutenu");
    assert.equal(data.versions[0].explanations[0].reason, "registre soutenu");
    assert.equal(lastRequest.stream, true);
    assert.match(lastRequest.messages[0].content, /Soutenu/);
  });

  it("diffuse des aperçus puis le résultat en streaming", async () => {
    nextReply = () => Object.fromEntries(REGISTERS.map((item) => [item.id, { texte: `Version ${item.name} assez longue pour plusieurs fragments`, explications: [] }]));
    const response = await post("/api/reformulate", { texte: "salut", mode: "comparer", stream: true });
    assert.match(response.headers.get("content-type"), /text\/event-stream/);
    const raw = await response.text();
    assert.match(raw, /event: partial/);
    const resultBlock = raw.split("\n\n").find((block) => block.startsWith("event: result"));
    const result = JSON.parse(resultBlock.split("data: ")[1]);
    assert.equal(result.versions.length, REGISTERS.length);
  });

  it("transmet une erreur de génération dans le flux", async () => {
    nextReply = () => ({ autre: "chose" });
    const raw = await (await post("/api/reformulate", { texte: "salut", stream: true })).text();
    assert.match(raw, /event: error/);
  });

  it("traduit les erreurs du fournisseur", async () => {
    nextReply = () => ({ status: 401, message: "bad key" });
    const response = await post("/api/correct", { texte: "Sa va ?" });
    const data = await response.json();
    assert.equal(response.status, 502);
    assert.match(data.error, /clé API est refusée/);
  });

  it("corrige et évalue", async () => {
    nextReply = () => ({ texte_corrige: "Ça va ?", corrections: [{ categorie: "orthographe", avant: "Sa", apres: "Ça", explication: "Pronom démonstratif." }] });
    const correction = await (await post("/api/correct", { texte: "Sa va ?" })).json();
    assert.equal(correction.corrections[0].category, "orthographe");

    nextReply = () => ({ score: 8, commentaire: "Bien.", points_forts: ["Lexique"], a_ameliorer: [], proposition: "Je vous saurais gré…" });
    const evaluation = await (await post("/api/evaluate", { registre: "soutenu", phrase: "Envoie-moi ça.", reponse: "Pourriez-vous me l’envoyer ?" })).json();
    assert.equal(evaluation.score, 8);
  });

  it("valide les entrées", async () => {
    const response = await post("/api/reformulate", { texte: "" });
    assert.equal(response.status, 400);
    assert.equal((await post("/api/inconnue", {})).status, 404);
  });

  it("exige le code d'accès lorsqu'il est configuré", async () => {
    await startLexis({ LEXIS_ACCESS_TOKEN: "secret" });
    nextReply = () => ({ texte: "Bonjour", explications: [] });
    assert.equal((await post("/api/reformulate", { texte: "salut" })).status, 401);
    assert.equal((await post("/api/reformulate", { texte: "salut" }, { Authorization: "Bearer faux" })).status, 401);
    assert.equal((await post("/api/reformulate", { texte: "salut" }, { Authorization: "Bearer secret" })).status, 200);
    const health = await (await fetch(`${lexisUrl}/api/health`)).json();
    assert.equal(health.authRequired, true);
    assert.equal(health.authorized, false);
  });

  it("limite le débit par adresse", async () => {
    await startLexis({ LEXIS_RATE_LIMIT: "2" });
    nextReply = () => ({ texte: "Bonjour", explications: [] });
    assert.equal((await post("/api/reformulate", { texte: "a" })).status, 200);
    assert.equal((await post("/api/reformulate", { texte: "b" })).status, 200);
    const limited = await post("/api/reformulate", { texte: "c" });
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers.get("retry-after")) > 0);
  });

  it("configure le fournisseur depuis l'application sans jamais renvoyer la clé", async () => {
    await startLexis({ OPENAI_API_KEY: "", OPENAI_BASE_URL: "https://api.example.com/v1" });
    let health = await (await fetch(`${lexisUrl}/api/health`)).json();
    assert.equal(health.configured, false);
    assert.equal(health.canConfigure, true);

    const saved = await (await post("/api/settings", { baseUrl: providerUrl, model: "gpt-test", apiKey: "bonne-cle-1234" }, {}, "PUT")).json();
    assert.equal(saved.hasApiKey, true);
    assert.equal(saved.apiKeyHint, "bon…1234");
    assert.equal(saved.sources.apiKey, "application");
    assert.ok(!JSON.stringify(saved).includes("bonne-cle-1234"));

    health = await (await fetch(`${lexisUrl}/api/health`)).json();
    assert.equal(health.configured, true);
    assert.equal(health.model, "gpt-test");

    const file = settingsFile;
    assert.equal(JSON.parse(readFileSync(file, "utf8")).apiKey, "bonne-cle-1234");
    assert.equal(statSync(file).mode & 0o777, 0o600);

    // Une clé omise est conservée ; null la supprime ; DELETE revient au .env.
    await post("/api/settings", { model: "autre" }, {}, "PUT");
    assert.equal((await (await fetch(`${lexisUrl}/api/settings`)).json()).hasApiKey, true);
    assert.equal((await (await post("/api/settings", { apiKey: null }, {}, "PUT")).json()).hasApiKey, false);
    const reset = await (await fetch(`${lexisUrl}/api/settings`, { method: "DELETE", headers: { "Content-Type": "application/json" } })).json();
    assert.equal(reset.baseUrl, "https://api.example.com/v1");
  });

  it("teste la connexion avant d'enregistrer", async () => {
    await startLexis({ OPENAI_API_KEY: "" });
    const good = await (await post("/api/settings/test", { baseUrl: providerUrl, model: "gpt-test", apiKey: "bonne-cle" })).json();
    assert.equal(good.ok, true);
    assert.equal(good.modelFound, true);
    const missing = await (await post("/api/settings/test", { baseUrl: providerUrl, model: "inconnu", apiKey: "bonne-cle" })).json();
    assert.equal(missing.modelFound, false);
    const bad = await post("/api/settings/test", { baseUrl: providerUrl, model: "gpt-test", apiKey: "mauvaise" });
    assert.equal(bad.status, 502);
    assert.match((await bad.json()).error, /clé API est refusée/);
  });

  it("refuse les réglages invalides", async () => {
    assert.equal((await post("/api/settings", { baseUrl: "http://api.example.com/v1" }, {}, "PUT")).status, 400);
    assert.equal((await post("/api/settings", { baseUrl: "http://192.168.1.20:11434/v1" }, {}, "PUT")).status, 200);
    assert.equal((await post("/api/settings", { model: "deux mots" }, {}, "PUT")).status, 400);
    assert.equal((await post("/api/settings", { apiKey: "avec espace" }, {}, "PUT")).status, 400);
  });

  it("bloque les requêtes d'un autre site et derrière un proxy sans code d'accès", async () => {
    await startLexis();
    nextReply = () => ({ texte: "Bonjour", explications: [] });
    assert.equal((await post("/api/settings", { model: "x" }, { Origin: "https://malveillant.example" }, "PUT")).status, 403);
    assert.equal((await post("/api/reformulate", { texte: "a" }, { Origin: "https://malveillant.example" })).status, 403);
    assert.equal((await post("/api/reformulate", { texte: "a" }, { Origin: "chrome-extension://abc" })).status, 200);
    const textPlain = await fetch(`${lexisUrl}/api/settings`, { method: "PUT", headers: { "Content-Type": "text/plain" }, body: "{\"model\":\"x\"}" });
    assert.equal(textPlain.status, 415);
    assert.equal((await post("/api/settings", { model: "x" }, { "X-Forwarded-For": "203.0.113.9" }, "PUT")).status, 403);
  });

  it("réserve la configuration au code d'accès quand il existe", async () => {
    await startLexis({ LEXIS_ACCESS_TOKEN: "secret" });
    assert.equal((await post("/api/settings", { model: "x" }, {}, "PUT")).status, 401);
    assert.equal((await post("/api/settings", { model: "x" }, { Authorization: "Bearer secret" }, "PUT")).status, 200);
  });
});
