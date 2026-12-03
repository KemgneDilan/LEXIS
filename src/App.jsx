import { useCallback, useEffect, useMemo, useState } from "react";
import { DEFAULT_OPTIONS } from "../shared/options.js";
import Icon from "./components/Icon.jsx";
import { LexisContext } from "./context.js";
import { fetchHealth, setAccessToken } from "./lib/api.js";
import { newId, useStoredState } from "./lib/storage.js";
import ConversationView from "./views/ConversationView.jsx";
import CorrectView from "./views/CorrectView.jsx";
import HistoryView from "./views/HistoryView.jsx";
import LearnView from "./views/LearnView.jsx";
import RewriteView from "./views/RewriteView.jsx";
import SettingsView from "./views/SettingsView.jsx";

const VIEWS = [
  { id: "reformuler", label: "Reformuler", icon: "sparkle", title: "Reformuler", subtitle: "Même sens, autre registre." },
  { id: "corriger", label: "Corriger", icon: "spellcheck", title: "Corriger", subtitle: "Une relecture qui explique chaque correction." },
  { id: "conversation", label: "Conversation", icon: "message", title: "Conversation", subtitle: "Des réponses ajustées au fil de l’échange." },
  { id: "apprendre", label: "Apprendre", icon: "learn", title: "Apprendre", subtitle: "Entraînez-vous à passer d’un registre à l’autre." },
  { id: "historique", label: "Historique", icon: "clock", title: "Historique", subtitle: "Vos travaux récents, conservés sur cet appareil." },
  { id: "reglages", label: "Réglages", icon: "settings", title: "Réglages", subtitle: "Modèle, personnalisation et données." },
];

const REUSE_TARGETS = {
  correction: { view: "corriger" },
  comparaison: { view: "reformuler", mode: "comparer" },
  document: { view: "reformuler", mode: "document" },
};

function viewFromHash() {
  const id = window.location.hash.replace(/^#\/?/, "");
  return VIEWS.some((view) => view.id === id) ? id : "reformuler";
}

export default function App() {
  const [view, setView] = useState(viewFromHash);
  const [options, setOptions] = useStoredState("lexis-options", DEFAULT_OPTIONS);
  const [settings, setSettings] = useStoredState("lexis-settings", { personalize: true, token: "" });
  const [history, setHistory] = useStoredState("lexis-history", []);
  const [preferences, setPreferences] = useStoredState("lexis-preferences", []);
  const [progress, setProgress] = useStoredState("lexis-progress", []);
  const [theme, setTheme] = useStoredState("lexis-theme", "system");
  const [systemDark, setSystemDark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);
  const [health, setHealth] = useState({ loading: true });
  const [notice, setNotice] = useState(null);
  const [handoff, setHandoff] = useState(null);

  setAccessToken(settings.token);

  useEffect(() => {
    const onHashChange = () => setView(viewFromHash());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  // Thème : « system » suit le réglage de l'appareil, en direct.
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (event) => setSystemDark(event.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  const resolvedTheme = theme === "system" ? (systemDark ? "dark" : "light") : theme;

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", resolvedTheme === "dark" ? "#16171b" : "#f7f5f0");
  }, [resolvedTheme]);

  const loadHealth = useCallback(
    () => fetchHealth()
      .then((data) => ({ loading: false, reachable: true, ...data }))
      .catch(() => ({ loading: false, reachable: false })),
    [],
  );

  const refreshHealth = useCallback(async (token) => {
    if (token !== undefined) setAccessToken(token);
    setHealth((current) => ({ ...current, loading: true }));
    setHealth(await loadHealth());
  }, [loadHealth]);

  useEffect(() => {
    let active = true;
    loadHealth().then((next) => {
      if (active) setHealth(next);
    });
    return () => {
      active = false;
    };
  }, [loadHealth]);

  useEffect(() => {
    if (notice?.kind !== "success") return undefined;
    const timer = window.setTimeout(() => setNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const notify = useCallback((kind, text) => setNotice({ kind, text, id: newId() }), []);

  const navigate = useCallback((id) => {
    window.location.hash = `/${id}`;
    setView(id);
  }, []);

  const context = useMemo(() => ({
    options,
    setOption: (key, value) => setOptions((current) => ({ ...current, [key]: value })),
    styleRequest: {
      registre: options.registre,
      format: options.format,
      longueur: options.longueur,
      variante: options.variante,
      inclusif: options.inclusif,
      adresse: options.adresse,
    },
    settings,
    setSettings,
    theme,
    setTheme,
    health,
    refreshHealth,
    notify,
    history,
    setHistory,
    addHistory: (entry) => setHistory((items) => [
      { ...entry, id: newId(), createdAt: new Date().toISOString(), favorite: false },
      ...items,
    ].slice(0, 100)),
    preferences,
    setPreferences,
    keepPreference: ({ source, text, registerId }) => {
      setPreferences((items) => [
        { id: newId(), source, text, registerId, createdAt: new Date().toISOString() },
        ...items.filter((item) => item.text !== text),
      ].slice(0, 30));
      notify("success", "Préférence enregistrée : Lexis s’inspirera de ce style.");
    },
    getExamples: (registerId) => {
      if (!settings.personalize) return [];
      return [...preferences]
        .sort((a, b) => Number(b.registerId === registerId) - Number(a.registerId === registerId))
        .slice(0, 3)
        .map((item) => ({ texte: item.text }));
    },
    progress,
    setProgress,
    recordScore: (registerId, score) => setProgress((items) => [{ registerId, score, createdAt: new Date().toISOString() }, ...items].slice(0, 300)),
  }), [options, setOptions, settings, setSettings, theme, setTheme, health, refreshHealth, notify, history, setHistory, preferences, setPreferences, progress, setProgress]);

  function reuse(entry) {
    const target = REUSE_TARGETS[entry.type] || { view: "reformuler", mode: "unique" };
    setHandoff({ ...target, text: entry.source, id: newId() });
    navigate(target.view);
  }

  const current = VIEWS.find((item) => item.id === view);
  const ready = health.configured && (!health.authRequired || health.authorized);

  return (
    <LexisContext.Provider value={context}>
      <div className="app">
        <header className="topbar">
          <a className="brand" href="#/reformuler" aria-label="Lexis, accueil">
            Lexis<span>.</span>
          </a>
          <nav className="topnav" aria-label="Navigation principale">
            {VIEWS.filter((item) => item.id !== "reglages").map((item) => (
              <a key={item.id} href={`#/${item.id}`} className={view === item.id ? "is-active" : ""} aria-current={view === item.id ? "page" : undefined}>
                {item.label}
              </a>
            ))}
          </nav>
          <div className="topbar-actions">
            <button
              type="button"
              className="icon-button theme-toggle"
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
              aria-label={resolvedTheme === "dark" ? "Passer au thème clair" : "Passer au thème sombre"}
              title={resolvedTheme === "dark" ? "Thème clair" : "Thème sombre"}
            >
              <Icon name={resolvedTheme === "dark" ? "sun" : "moon"} size={18} />
            </button>
            <a href="#/reglages" className={`status-link ${view === "reglages" ? "is-active" : ""}`} title="Réglages">
              <span className={`status-dot ${health.loading ? "" : ready ? "is-ok" : "is-warn"}`} aria-hidden="true" />
              <span className="status-text">{health.loading ? "…" : ready ? health.model : "À configurer"}</span>
              <Icon name="settings" size={16} />
            </a>
          </div>
        </header>

        <main className="main">
          <div className="page-head">
            <h1>{current.title}</h1>
            <p>{current.subtitle}</p>
          </div>

          {!health.loading && !ready && view !== "reglages" && (
            <a className="setup-banner" href="#/reglages">
              <Icon name="info" size={16} />
              {!health.reachable
                ? "Le serveur Lexis est injoignable. Lancez npm run dev."
                : health.configured ? "Ce serveur demande un code d’accès." : "Aucun modèle configuré."}
              <span>Ouvrir les réglages <Icon name="arrow" size={14} /></span>
            </a>
          )}

          <div hidden={view !== "reformuler"}><RewriteView incoming={handoff?.view === "reformuler" ? handoff : null} /></div>
          <div hidden={view !== "corriger"}><CorrectView incoming={handoff?.view === "corriger" ? handoff : null} /></div>
          <div hidden={view !== "conversation"}><ConversationView /></div>
          <div hidden={view !== "apprendre"}><LearnView /></div>
          {view === "historique" && <HistoryView onReuse={reuse} />}
          {view === "reglages" && <SettingsView />}
        </main>

        {notice && (
          <div className={`toast toast-${notice.kind}`} role={notice.kind === "error" ? "alert" : "status"} key={notice.id}>
            <span>{notice.text}</span>
            <button type="button" className="icon-button" aria-label="Fermer" onClick={() => setNotice(null)}><Icon name="close" size={15} /></button>
          </div>
        )}

        <nav className="bottomnav" aria-label="Navigation principale">
          {VIEWS.map((item) => (
            <a key={item.id} href={`#/${item.id}`} className={view === item.id ? "is-active" : ""} aria-current={view === item.id ? "page" : undefined}>
              <Icon name={item.icon} size={19} />
              <span>{item.label}</span>
            </a>
          ))}
        </nav>
      </div>
    </LexisContext.Provider>
  );
}
