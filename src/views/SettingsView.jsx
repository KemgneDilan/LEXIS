import { useState } from "react";
import Icon from "../components/Icon.jsx";
import ProviderSettings from "../components/ProviderSettings.jsx";
import { RegisterTag, Segmented, Toggle } from "../components/ui.jsx";
import { useLexis } from "../context.js";

const THEMES = [
  { id: "system", name: "Système", icon: "monitor" },
  { id: "light", name: "Clair", icon: "sun" },
  { id: "dark", name: "Sombre", icon: "moon" },
];

export default function SettingsView() {
  const {
    health, refreshHealth, settings, setSettings, theme, setTheme, preferences, setPreferences,
    history, setHistory, progress, setProgress, notify,
  } = useLexis();
  const [token, setToken] = useState(settings.token);

  function saveToken(event) {
    event.preventDefault();
    setSettings((current) => ({ ...current, token: token.trim() }));
    notify("success", "Code d’accès enregistré sur cet appareil.");
    refreshHealth(token.trim());
  }

  function clear(label, action) {
    if (window.confirm(`Effacer ${label} de cet appareil ?`)) action();
  }

  const ready = health.configured && (!health.authRequired || health.authorized);
  const needsToken = health.authRequired && !health.authorized;

  return (
    <div className="settings-grid">
      <section className="panel settings-card">
        <span className="eyebrow">État</span>
        <h2><span className={`status-dot ${health.loading ? "" : ready ? "is-ok" : "is-warn"}`} aria-hidden="true" />
          {health.loading ? "Vérification…" : !health.reachable ? "Serveur injoignable" : ready ? "Prêt" : needsToken ? "Code d’accès requis" : "Fournisseur à configurer"}
        </h2>
        {health.reachable && (
          <dl className="facts">
            <div><dt>Modèle</dt><dd>{health.model}</dd></div>
            <div><dt>Fournisseur</dt><dd>{health.provider}{health.localProvider && <span className="badge"><Icon name="lock" size={12} /> local</span>}</dd></div>
          </dl>
        )}
        <p className="muted">
          {!health.reachable
            ? "Lancez le serveur avec npm run dev (développement) ou npm start (production)."
            : health.localProvider
              ? "Vos textes sont traités par un modèle local : ils ne quittent pas votre infrastructure."
              : "Vos textes sont envoyés au fournisseur uniquement quand vous lancez une action."}
        </p>
        <button className="button button-quiet" type="button" onClick={() => refreshHealth()}><Icon name="refresh" size={15} /> Vérifier</button>
      </section>

      <section className="panel settings-card">
        <span className="eyebrow">Apparence</span>
        <h2>Thème</h2>
        <Segmented label="Thème" options={THEMES} value={theme} onChange={setTheme} />
        <p className="muted small">« Système » suit automatiquement le réglage clair ou sombre de votre appareil.</p>
      </section>

      {(health.authRequired || settings.token) && (
        <section className="panel settings-card">
          <span className="eyebrow">Accès</span>
          <h2>Code d’accès</h2>
          <p className="muted">Ce serveur Lexis est protégé. Le code est conservé uniquement dans ce navigateur.</p>
          <form className="inline-form" onSubmit={saveToken}>
            <input type="password" value={token} onChange={(event) => setToken(event.target.value)} placeholder="Code d’accès" aria-label="Code d’accès" autoComplete="current-password" />
            <button className="button button-primary small" type="submit">Enregistrer</button>
          </form>
        </section>
      )}

      {health.reachable && !needsToken && <ProviderSettings />}

      <section className="panel settings-card">
        <span className="eyebrow">Personnalisation</span>
        <h2>Lexis apprend votre style</h2>
        <p className="muted">Les versions marquées d’une étoile ou ajustées par vous servent d’exemples (3 au maximum par requête) pour que les reformulations suivantes vous ressemblent.</p>
        <Toggle label="Utiliser mes préférences" checked={settings.personalize} onChange={(value) => setSettings((current) => ({ ...current, personalize: value }))} />
        {preferences.length > 0 ? (
          <>
            <ul className="preference-list">
              {preferences.slice(0, 6).map((item) => (
                <li key={item.id}>
                  <RegisterTag id={item.registerId} />
                  <p>{item.text}</p>
                  <button className="icon-button" type="button" aria-label="Oublier cette préférence" onClick={() => setPreferences((items) => items.filter((entry) => entry.id !== item.id))}>
                    <Icon name="close" size={14} />
                  </button>
                </li>
              ))}
            </ul>
            <button className="button button-quiet danger" type="button" onClick={() => clear("toutes vos préférences", () => setPreferences([]))}>
              <Icon name="trash" size={15} /> {preferences.length > 1 ? `Oublier les ${preferences.length} préférences` : "Oublier cette préférence"}
            </button>
          </>
        ) : <p className="muted small">Aucune préférence enregistrée pour l’instant.</p>}
      </section>

      <section className="panel settings-card">
        <span className="eyebrow">Données locales</span>
        <h2>Sur cet appareil</h2>
        <dl className="facts">
          <div><dt>Historique</dt><dd>{history.length} entrée{history.length > 1 ? "s" : ""}</dd></div>
          <div><dt>Exercices</dt><dd>{progress.length}</dd></div>
        </dl>
        <div className="button-row">
          <button className="button button-quiet danger" type="button" disabled={!history.length} onClick={() => clear("l’historique", () => setHistory([]))}><Icon name="trash" size={15} /> Historique</button>
          <button className="button button-quiet danger" type="button" disabled={!progress.length} onClick={() => clear("vos progrès", () => setProgress([]))}><Icon name="trash" size={15} /> Progrès</button>
        </div>
      </section>

      <section className="panel settings-card settings-wide">
        <span className="eyebrow">Aide</span>
        <h2>Aller plus loin</h2>
        <details>
          <summary>Modèle local (Ollama), sans clé ni envoi externe</summary>
          <ol className="steps">
            <li>Installez Ollama puis téléchargez un modèle, par exemple <code>ollama pull qwen2.5:7b</code>.</li>
            <li>Ci-dessus, choisissez le fournisseur « Ollama (local) », testez la connexion puis enregistrez.</li>
          </ol>
        </details>
        <details>
          <summary>Mise en ligne et extension de navigateur</summary>
          <ol className="steps">
            <li>Définissez <code>LEXIS_ACCESS_TOKEN</code> avant d’exposer le serveur (<code>HOST=0.0.0.0</code>), idéalement derrière HTTPS. Sans lui, le fournisseur ne peut être configuré que depuis la machine du serveur.</li>
            <li>L’extension (dossier <code>extension/</code>) se charge dans Chrome ou Edge via « Charger l’extension non empaquetée ».</li>
            <li>Lexis s’installe aussi comme application depuis le navigateur (icône d’installation dans la barre d’adresse).</li>
          </ol>
        </details>
      </section>
    </div>
  );
}
