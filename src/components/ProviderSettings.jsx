import { useCallback, useEffect, useState } from "react";
import { useLexis } from "../context.js";
import { providerSettings } from "../lib/api.js";
import Icon from "./Icon.jsx";
import { SelectField, Toggle } from "./ui.jsx";

export const PROVIDER_PRESETS = [
  { id: "openai", name: "OpenAI", baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini", keyUrl: "https://platform.openai.com/api-keys" },
  { id: "mistral", name: "Mistral AI", baseUrl: "https://api.mistral.ai/v1", model: "mistral-small-latest", keyUrl: "https://console.mistral.ai/api-keys" },
  { id: "openrouter", name: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", model: "openai/gpt-4o-mini", keyUrl: "https://openrouter.ai/keys" },
  { id: "groq", name: "Groq", baseUrl: "https://api.groq.com/openai/v1", model: "openai/gpt-oss-120b", keyUrl: "https://console.groq.com/keys" },
  { id: "ollama", name: "Ollama (local, sans clé)", baseUrl: "http://127.0.0.1:11434/v1", model: "qwen2.5:7b", local: true },
  { id: "lmstudio", name: "LM Studio (local, sans clé)", baseUrl: "http://127.0.0.1:1234/v1", model: "", local: true },
  { id: "custom", name: "Autre fournisseur compatible OpenAI", baseUrl: "", model: "" },
];

function presetFor(baseUrl) {
  return PROVIDER_PRESETS.find((preset) => preset.baseUrl && preset.baseUrl === baseUrl)?.id || "custom";
}

/** Configuration du fournisseur d'IA, enregistrée côté serveur : la clé ne revient jamais au navigateur. */
export default function ProviderSettings() {
  const { health, refreshHealth, notify } = useLexis();
  const [saved, setSaved] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [form, setForm] = useState({ preset: "openai", baseUrl: "", model: "", apiKey: "", jsonMode: true });
  const [busy, setBusy] = useState("");
  const [testResult, setTestResult] = useState(null);
  const [showKey, setShowKey] = useState(false);

  const applySaved = useCallback((data) => {
    setSaved(data);
    setForm({ preset: presetFor(data.baseUrl), baseUrl: data.baseUrl, model: data.model, apiKey: "", jsonMode: data.jsonMode });
  }, []);

  useEffect(() => {
    let active = true;
    providerSettings.get()
      .then((data) => {
        if (active) applySaved(data);
      })
      .catch((error) => {
        if (active) setLoadError(error.message);
      });
    return () => {
      active = false;
    };
  }, [applySaved, health.authorized]);

  const preset = PROVIDER_PRESETS.find((item) => item.id === form.preset);
  const canConfigure = health.canConfigure !== false;

  function update(patch) {
    setForm((current) => ({ ...current, ...patch }));
    setTestResult(null);
  }

  function choosePreset(id) {
    const next = PROVIDER_PRESETS.find((item) => item.id === id);
    update({ preset: id, ...(next.baseUrl ? { baseUrl: next.baseUrl } : {}), ...(next.model ? { model: next.model } : {}) });
  }

  function patchFromForm() {
    return {
      baseUrl: form.baseUrl,
      model: form.model,
      jsonMode: form.jsonMode,
      ...(form.apiKey.trim() ? { apiKey: form.apiKey.trim() } : {}),
    };
  }

  async function run(kind, action) {
    setBusy(kind);
    try {
      await action();
    } catch (error) {
      if (kind === "test") setTestResult({ ok: false, message: error.message });
      else notify("error", error.message);
    } finally {
      setBusy("");
    }
  }

  const test = () => run("test", async () => {
    const result = await providerSettings.test(patchFromForm());
    setTestResult({
      ok: true,
      models: result.models,
      message: result.modelFound === false
        ? `Connexion réussie, mais le modèle « ${result.model} » n’apparaît pas parmi les ${result.models.length} modèles disponibles.`
        : result.modelFound
          ? `Connexion réussie : le modèle « ${result.model} » est disponible.`
          : "Connexion réussie (ce fournisseur ne liste pas ses modèles).",
      warning: result.modelFound === false,
    });
  });

  const save = () => run("save", async () => {
    applySaved(await providerSettings.save(patchFromForm()));
    setShowKey(false);
    notify("success", "Fournisseur enregistré sur le serveur.");
    refreshHealth();
  });

  const removeKey = () => {
    if (!window.confirm("Supprimer la clé API enregistrée sur le serveur ?")) return;
    run("remove", async () => {
      applySaved(await providerSettings.save({ apiKey: null }));
      notify("success", "Clé API supprimée.");
      refreshHealth();
    });
  };

  const reset = () => {
    if (!window.confirm("Oublier les réglages faits dans l’application et revenir aux valeurs du fichier .env ?")) return;
    run("reset", async () => {
      applySaved(await providerSettings.reset());
      notify("success", "Réglages du fichier .env rétablis.");
      refreshHealth();
    });
  };

  if (loadError) {
    return (
      <section className="panel settings-card">
        <span className="eyebrow">Fournisseur d’IA</span>
        <h2>Configuration indisponible</h2>
        <p className="muted">{loadError}</p>
      </section>
    );
  }
  if (!saved) return <section className="panel settings-card"><span className="eyebrow">Fournisseur d’IA</span><p className="muted">Chargement…</p></section>;

  const fromApp = Object.values(saved.sources || {}).includes("application");

  return (
    <section className="panel settings-card provider-card">
      <span className="eyebrow">Fournisseur d’IA</span>
      <h2><Icon name="key" size={20} /> Connexion au modèle</h2>
      <p className="muted">
        La clé est envoyée une seule fois au serveur Lexis, qui la conserve{saved.persisted ? " dans data/settings.json (lisible par vous seul)" : " en mémoire"}.
        Elle n’est jamais renvoyée au navigateur.
      </p>
      {!canConfigure && (
        <p className="callout"><Icon name="lock" size={15} /> Modification réservée : pour configurer depuis une autre machine, définissez LEXIS_ACCESS_TOKEN sur le serveur.</p>
      )}

      <fieldset className="provider-form" disabled={!canConfigure || Boolean(busy)}>
        <SelectField label="Fournisseur" value={form.preset} options={PROVIDER_PRESETS} onChange={choosePreset} />
        <label className="field">
          <span className="field-label">Adresse de l’API</span>
          <input type="url" value={form.baseUrl} onChange={(event) => update({ baseUrl: event.target.value, preset: presetFor(event.target.value) })} placeholder="https://…/v1" spellCheck="false" />
        </label>
        <label className="field">
          <span className="field-label">Modèle</span>
          <input type="text" value={form.model} onChange={(event) => update({ model: event.target.value })} list="provider-models" placeholder="identifiant du modèle" spellCheck="false" autoComplete="off" />
          <datalist id="provider-models">{(testResult?.models || []).map((id) => <option key={id} value={id} />)}</datalist>
        </label>
        <label className="field">
          <span className="field-label">
            Clé API {preset?.local ? "(inutile pour un modèle local)" : ""}
            {preset?.keyUrl && <a href={preset.keyUrl} target="_blank" rel="noreferrer"> · obtenir une clé</a>}
          </span>
          <span className="key-input">
            <input
              type={showKey ? "text" : "password"}
              value={form.apiKey}
              onChange={(event) => update({ apiKey: event.target.value })}
              placeholder={saved.hasApiKey ? `Clé enregistrée (${saved.apiKeyHint}) : laissez vide pour la conserver` : "Collez votre clé API"}
              autoComplete="off"
              spellCheck="false"
            />
            <button type="button" className="icon-button" onClick={() => setShowKey((value) => !value)} aria-label={showKey ? "Masquer la clé" : "Afficher la clé"} title={showKey ? "Masquer" : "Afficher"}>
              <Icon name={showKey ? "eyeOff" : "eye"} size={15} />
            </button>
          </span>
        </label>
        <Toggle label="Mode JSON (désactivez-le si le fournisseur le refuse)" checked={form.jsonMode} onChange={(value) => update({ jsonMode: value })} />
      </fieldset>

      {testResult && (
        <p className={`callout ${testResult.ok ? (testResult.warning ? "is-warn" : "is-ok") : "is-error"}`} role="status">
          <Icon name={testResult.ok && !testResult.warning ? "check" : "info"} size={15} /> {testResult.message}
        </p>
      )}

      <div className="button-row">
        <button className="button button-ghost" type="button" onClick={test} disabled={!canConfigure || Boolean(busy)}>
          <Icon name="refresh" size={15} /> {busy === "test" ? "Test…" : "Tester la connexion"}
        </button>
        <button className="button button-primary" type="button" onClick={save} disabled={!canConfigure || Boolean(busy)}>
          <Icon name="check" size={15} /> {busy === "save" ? "Enregistrement…" : "Enregistrer"}
        </button>
      </div>

      {canConfigure && (saved.hasApiKey || fromApp) && (
        <div className="button-row">
          {saved.hasApiKey && <button className="button button-quiet danger" type="button" onClick={removeKey} disabled={Boolean(busy)}><Icon name="trash" size={15} /> Supprimer la clé</button>}
          {fromApp && <button className="button button-quiet" type="button" onClick={reset} disabled={Boolean(busy)}><Icon name="refresh" size={15} /> Revenir au fichier .env</button>}
        </div>
      )}
    </section>
  );
}
