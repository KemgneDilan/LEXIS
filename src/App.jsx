import { useEffect, useMemo, useState } from "react";

const registers = [
  { id: "academique", name: "Académique", description: "Rigueur syntaxique · Lexique institutionnel", color: "sand" },
  { id: "professionnel", name: "Professionnel", description: "Efficacité neutre · Cadre d’entreprise", color: "blue" },
  { id: "soutenu", name: "Soutenu", description: "Élégance naturelle · Usage distingué", color: "green" },
  { id: "litteraire", name: "Littéraire", description: "Esthétique cadencée · Lexique choisi", color: "rose" },
  { id: "administratif", name: "Administratif", description: "Terminologie statutaire · Précision formelle", color: "gray" },
];

const navigation = [
  { id: "rewrite", label: "Reformulation", icon: "sparkle" },
  { id: "styles", label: "Multi-styles", icon: "layers" },
  { id: "conversation", label: "Conversation", icon: "message" },
  { id: "history", label: "Historique", icon: "clock" },
  { id: "settings", label: "Configuration", icon: "settings" },
];

const descriptions = {
  rewrite: ["ATELIER DE REFORMULATION", "Reformulation", "Ajustez le registre, tout en préservant le sens de votre phrase."],
  styles: ["ATELIER DE MÉTAMORPHOSE LINGUISTIQUE", "Multi-styles simultanés", "Une phrase, cinq registres, révélés en parallèle."],
  conversation: ["ATELIER ÉPISTOLAIRE", "Conversation continue", "Harmonisez le ton de vos messages, réplique après réplique."],
  history: ["VOTRE ESPACE LEXIS", "Historique", "Retrouvez vos reformulations récentes et vos favoris."],
  settings: ["VOTRE ESPACE LEXIS", "Configuration", "Un atelier à votre image, connecté à votre modèle d’IA."],
};

function readStored(key, fallback) {
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : fallback;
  } catch (error) {
    console.warn(`Lexis : impossible de lire ${key} depuis le stockage local.`, error);
    return fallback;
  }
}

function Icon({ name, size = 16 }) {
  const paths = {
    sparkle: (
      <>
        <path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3Z" />
        <path d="m19 14 .9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14Z" />
      </>
    ),
    layers: (
      <>
        <path d="m12 3 9 5-9 5-9-5 9-5Z" />
        <path d="m3 12 9 5 9-5M3 16l9 5 9-5" />
      </>
    ),
    copy: (
      <>
        <rect x="8" y="8" width="12" height="12" rx="2" />
        <path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    arrow: <path d="m7 17 10-10M7 7h10v10" />,
    message: (
      <>
        <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2L5.9 12l1.4-2.4 1.7.7a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1-.1 1.9Z" />
      </>
    ),
    close: <path d="m18 6-12 12M6 6l12 12" />,
    trash: (
      <>
        <path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6" />
      </>
    ),
    star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z" />,
    down: <path d="m7 10 5 5 5-5" />,
    send: (
      <>
        <path d="m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13" />
      </>
    ),
  };
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  );
}

async function postJson(path, data) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `Erreur serveur (${response.status}).`);
  return result;
}

function App() {
  const [page, setPage] = useState("styles");
  const [text, setText] = useState("");
  const [level, setLevel] = useState("Soutenu");
  const [register, setRegister] = useState("Soutenu");
  const [context, setContext] = useState("Général");
  const [address, setAddress] = useState("Vouvoiement");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState("");
  const [notice, setNotice] = useState("");
  const [feedback, setFeedback] = useState("");
  const [correction, setCorrection] = useState("");
  const [history, setHistory] = useState(() => readStored("lexis-history", []));
  const [feedbackHistory, setFeedbackHistory] = useState(() => readStored("lexis-feedback", []));
  const [conversation, setConversation] = useState([]);
  const [message, setMessage] = useState("");
  const [health, setHealth] = useState({ loading: true, configured: false, model: "" });
  const [historyFilter, setHistoryFilter] = useState("Tous");
  const [historySearch, setHistorySearch] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem("lexis-history", JSON.stringify(history));
    } catch (error) {
      console.error("Lexis : impossible d’enregistrer l’historique local.", error);
      setNotice("Impossible d’enregistrer l’historique sur cet appareil.");
    }
  }, [history]);

  useEffect(() => {
    try {
      localStorage.setItem("lexis-feedback", JSON.stringify(feedbackHistory));
    } catch (error) {
      console.error("Lexis : impossible d’enregistrer les retours locaux.", error);
      setNotice("Impossible d’enregistrer votre retour sur cet appareil.");
    }
  }, [feedbackHistory]);

  useEffect(() => {
    let active = true;
    fetch("/api/health")
      .then(async (response) => {
        if (!response.ok) throw new Error("État de l’API indisponible.");
        return response.json();
      })
      .then((data) => {
        if (active) setHealth({ loading: false, configured: data.configured, model: data.model });
      })
      .catch(() => {
        if (active) setHealth({ loading: false, configured: false, model: "" });
      });
    return () => { active = false; };
  }, []);

  const [eyebrow, title, subtitle] = descriptions[page];
  const filteredHistory = useMemo(() => {
    const search = historySearch.trim().toLocaleLowerCase("fr");
    return history.filter((item) => {
      const matchesFilter = historyFilter === "Favoris" ? item.favorite : true;
      const matchesSearch = !search || `${item.source} ${item.results?.map((result) => result.text).join(" ")}`.toLocaleLowerCase("fr").includes(search);
      return matchesFilter && matchesSearch;
    });
  }, [history, historyFilter, historySearch]);

  function navigate(nextPage) {
    setPage(nextPage);
    setNotice("");
    if (nextPage === "settings") {
      fetch("/api/health")
        .then((response) => response.json())
        .then((data) => setHealth({ loading: false, configured: data.configured, model: data.model }))
        .catch(() => setHealth({ loading: false, configured: false, model: "" }));
    }
  }

  async function copyText(value, id) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(id);
      window.setTimeout(() => setCopied(""), 1600);
    } catch {
      setNotice("La copie n’a pas fonctionné. Vous pouvez sélectionner le texte manuellement.");
    }
  }

  function addToHistory(entry) {
    setHistory((previous) => [
      { ...entry, id: crypto.randomUUID(), createdAt: new Date().toISOString(), favorite: false },
      ...previous,
    ].slice(0, 100));
  }

  async function submitReformulation(event) {
    event.preventDefault();
    if (!text.trim()) {
      setNotice("Saisissez une phrase pour obtenir une reformulation.");
      return;
    }
    setLoading(true);
    setResults([]);
    setNotice("");
    setFeedback("");
    setCorrection("");
    try {
      const data = await postJson("/api/reformulate", {
        phrase: text.trim(),
        niveau: level,
        registre: register,
        contexte: context,
        multi_contextes: page === "styles",
      });
      setResults(data.reformulations);
      addToHistory({
        type: page,
        source: text.trim(),
        context,
        level,
        results: data.reformulations,
      });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Impossible de joindre le modèle.");
    } finally {
      setLoading(false);
    }
  }

  async function submitConversation(event) {
    event.preventDefault();
    const original = message.trim();
    if (!original) {
      setNotice("Saisissez un message pour poursuivre la conversation.");
      return;
    }
    setLoading(true);
    setNotice("");
    setMessage("");
    const nextConversation = [...conversation, { role: "user", content: original }];
    setConversation(nextConversation);
    try {
      const data = await postJson("/api/conversation", {
        message: original,
        messages: conversation,
        niveau: level,
        registre: register,
        contexte: context,
        adresse: address,
      });
      const completedConversation = [...nextConversation, { role: "assistant", content: data.text }];
      setConversation(completedConversation);
      addToHistory({
        type: "conversation",
        source: original,
        context,
        level,
        results: [{ ...registers.find((style) => style.name === register), text: data.text }],
      });
    } catch (error) {
      setConversation(conversation);
      setMessage(original);
      setNotice(error instanceof Error ? error.message : "Impossible de joindre le modèle.");
    } finally {
      setLoading(false);
    }
  }

  function saveFeedback(value) {
    setFeedback(value);
    if (value === "positive") setCorrection("");
  }

  function submitFeedback() {
    setFeedbackHistory((previous) => [
      { id: crypto.randomUUID(), phrase: text, feedback, correction: correction.trim(), createdAt: new Date().toISOString() },
      ...previous,
    ]);
    setNotice("Merci. Votre retour a été enregistré sur cet appareil.");
    setFeedback("");
    setCorrection("");
  }

  function toggleFavorite(id) {
    setHistory((previous) => previous.map((entry) => entry.id === id ? { ...entry, favorite: !entry.favorite } : entry));
  }

  function reopenHistoryItem(entry) {
    setText(entry.source);
    setContext(entry.context || "Général");
    setLevel(entry.level || "Soutenu");
    setResults(entry.results || []);
    navigate(entry.type === "styles" ? "styles" : "rewrite");
  }

  function clearHistory() {
    setHistory([]);
    setNotice("L’historique de cet appareil a été effacé.");
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); navigate("styles"); }} aria-label="Lexis, accueil">
          <span className="brand-name">Lexis<span className="brand-dot">.</span></span>
          <span className="brand-caption">ATELIER</span>
        </a>
        <nav className="desktop-nav" aria-label="Navigation principale">
          {navigation.filter((item) => item.id !== "settings").map((item) => (
            <button className={`nav-link ${page === item.id ? "is-active" : ""}`} key={item.id} onClick={() => navigate(item.id)} type="button">
              {item.label}
            </button>
          ))}
        </nav>
        <div className="topbar-right">
          <button className={`status-pill ${health.configured ? "is-configured" : ""}`} type="button" onClick={() => navigate("settings")}>
            <span />{health.loading ? "Vérification…" : health.configured ? "Clé configurée" : "IA à configurer"}
          </button>
          <button className={`profile-button ${page === "settings" ? "is-active" : ""}`} aria-label="Configuration de l’IA" onClick={() => navigate("settings")} type="button">
            <Icon name="settings" size={15} />
          </button>
        </div>
      </header>

      <main className="workspace">
        <section className="page-intro">
          <div className="eyebrow"><span className="eyebrow-dot" /> {eyebrow}</div>
          <div className="intro-row">
            <div><h1>{title}</h1><p>{subtitle}</p></div>
            {page === "styles" && <div className="sync-pill"><Icon name="layers" size={14} /> 5 registres disponibles</div>}
            {page === "history" && <div className="sync-pill"><Icon name="clock" size={14} /> {history.length} résultat{history.length === 1 ? "" : "s"}</div>}
          </div>
        </section>

        {(page === "rewrite" || page === "styles") && (
          <>
            <form className="compose-card" onSubmit={submitReformulation}>
              <div className="field-heading">
                <label htmlFor="source-text">ÉNONCÉ BRUT DE DÉPART</label>
                <span>{text.length} / 10 000 caractères</span>
              </div>
              <textarea id="source-text" value={text} onChange={(event) => setText(event.target.value)} placeholder="Écrivez ou collez votre phrase ici…" maxLength={10_000} />
              <div className="compose-footer">
                <div className="compose-hint"><Icon name="sparkle" size={15} /> Le sens de votre phrase est préservé.</div>
                <button className="primary-button" type="submit" disabled={loading}>
                  <Icon name="sparkle" size={16} />{loading ? "Reformulation en cours…" : page === "styles" ? "Reformuler en simultané" : "Reformuler ma phrase"}
                </button>
              </div>
              <div className="options-row">
                <label className="select-field"><span>REGISTRE</span>
                  <select value={register} onChange={(event) => setRegister(event.target.value)}>
                    {registers.map((style) => <option key={style.id}>{style.name}</option>)}
                  </select>
                </label>
                <label className="select-field"><span>NIVEAU</span>
                  <select value={level} onChange={(event) => setLevel(event.target.value)}>
                    <option>Courant</option><option>Soutenu</option><option>Très soutenu</option>
                  </select>
                </label>
                <label className="select-field"><span>CONTEXTE</span>
                  <select value={context} onChange={(event) => setContext(event.target.value)}>
                    <option>Général</option><option>Professionnel</option><option>Académique</option><option>Administratif</option><option>Personnel</option>
                  </select>
                </label>
                <span className="privacy-note">Traitement sécurisé via votre API.</span>
              </div>
            </form>

            {results.length > 0 && (
              <>
                <section className="results-section" aria-live="polite">
                  <div className="results-heading">
                    <div><h2>{page === "styles" ? "Nuancier des 5 déclinaisons" : "Votre reformulation"}</h2><span className="results-subtitle">Généré par l’IA · {level} · {context}</span></div>
                    <button className="quiet-button" type="button" onClick={() => copyText(results.map((item) => `${item.name} : ${item.text}`).join("\n\n"), "all")}>
                      <Icon name={copied === "all" ? "check" : "copy"} size={14} />{copied === "all" ? "Tout est copié" : "Tout copier"}
                    </button>
                  </div>
                  <div className={`results-grid ${results.length === 1 ? "single-result" : ""}`}>
                    {results.map((result) => <ResultCard key={result.id} result={result} copied={copied} onCopy={copyText} />)}
                  </div>
                </section>
                <section className="feedback-panel" aria-label="Votre avis">
                  <div className="feedback-copy"><span className="feedback-icon"><Icon name="message" size={15} /></span><div><strong>Cette reformulation vous convient-elle ?</strong><p>Votre retour est conservé sur cet appareil.</p></div></div>
                  <div className="feedback-actions">
                    <button className={`feedback-button ${feedback === "positive" ? "selected" : ""}`} type="button" onClick={() => saveFeedback("positive")}>Oui, merci</button>
                    <button className={`feedback-button ${feedback === "negative" ? "selected" : ""}`} type="button" onClick={() => saveFeedback("negative")}>À améliorer</button>
                    {feedback && <button className="feedback-submit" type="button" onClick={submitFeedback}>Enregistrer <Icon name="arrow" size={13} /></button>}
                  </div>
                </section>
                {feedback === "negative" && <div className="correction-panel"><label htmlFor="correction-text">Votre proposition de correction (facultatif)</label><textarea id="correction-text" value={correction} onChange={(event) => setCorrection(event.target.value)} placeholder="Partagez une formulation qui vous semblerait plus juste…" rows={2} /></div>}
              </>
            )}
          </>
        )}

        {page === "conversation" && (
          <section className="conversation-view">
            <div className="conversation-controls">
              <div className="segmented-control" role="group" aria-label="Adresse">
                {["Vouvoiement", "Tutoiement"].map((item) => <button key={item} type="button" className={address === item ? "selected" : ""} onClick={() => setAddress(item)}>{item}</button>)}
              </div>
              <label className="context-select"><span>REGISTRE</span><select value={register} onChange={(event) => setRegister(event.target.value)}>{registers.map((style) => <option key={style.id}>{style.name}</option>)}</select></label>
              <label className="context-select"><span>CONTEXTE</span><select value={context} onChange={(event) => setContext(event.target.value)}><option>Général</option><option>Professionnel</option><option>Académique</option><option>Administratif</option><option>Personnel</option></select></label>
              <span className="harmony-pill"><span /> Harmonie activée</span>
            </div>
            <div className="conversation-meta"><span>{conversation.filter((item) => item.role === "assistant").length} réplique{conversation.filter((item) => item.role === "assistant").length === 1 ? "" : "s"} harmonisée{conversation.filter((item) => item.role === "assistant").length === 1 ? "" : "s"}</span><span>Le fil conserve le contexte</span></div>
            {conversation.length ? (
              <div className="conversation-list">
                {Array.from({ length: Math.ceil(conversation.length / 2) }, (_, index) => {
                  const original = conversation[index * 2];
                  const rewritten = conversation[index * 2 + 1];
                  if (!original) return null;
                  return <article className="conversation-card" key={`${index}-${original.content}`}>
                    <div className="conversation-original"><span className="message-author">{original.role === "user" ? "Vous" : "Interlocuteur"}</span><span className="message-label">TEXTE ORIGINAL</span><p>« {original.content} »</p></div>
                    <span className="conversation-arrow">→</span>
                    <div className="conversation-rewrite"><div className="conversation-rewrite-heading"><span>FORMULATION HARMONISÉE</span>{rewritten && <button className="text-copy" type="button" onClick={() => copyText(rewritten.content, `conversation-${index}`)}><Icon name="copy" size={13} />{copied === `conversation-${index}` ? "Copié" : "Copier"}</button>}</div><p>« {rewritten?.content || (loading ? "Reformulation en cours…" : "En attente de votre réponse…")} »</p><span className="tone-note">✓ Registre {register.toLowerCase()} · {address.toLowerCase()} respecté</span></div>
                  </article>;
                })}
              </div>
            ) : (
              <div className="conversation-empty"><span className="empty-icon"><Icon name="message" size={20} /></span><strong>Votre conversation commence ici.</strong><p>Ajoutez une réplique : Lexis la reformulera en tenant compte du fil et de l’adresse choisie.</p></div>
            )}
            <form className="conversation-compose" onSubmit={submitConversation}>
              <label htmlFor="conversation-message">POURSUIVRE LA CONVERSATION</label>
              <textarea id="conversation-message" value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Ajoutez une réplique au fil…" rows={3} maxLength={5000} />
              <div className="conversation-compose-footer"><span>{message.length} / 5 000 caractères</span><button className="primary-button" type="submit" disabled={loading}><Icon name="send" size={15} />{loading ? "Harmonisation…" : "Harmoniser & insérer"}</button></div>
            </form>
            {conversation.length > 0 && <button className="quiet-button export-button" type="button" onClick={() => copyText(conversation.map((item) => `${item.role === "user" ? "Vous" : "Lexis"} : ${item.content}`).join("\n\n"), "transcript")}><Icon name="copy" size={14} />{copied === "transcript" ? "Dialogue copié" : "Copier tout le fil harmonisé"}</button>}
          </section>
        )}

        {page === "history" && (
          <section className="history-view">
            <div className="history-toolbar">
              <div className="history-filters">
                {["Tous", "Favoris"].map((filter) => <button className={historyFilter === filter ? "selected" : ""} type="button" key={filter} onClick={() => setHistoryFilter(filter)}>{filter}</button>)}
              </div>
              <input aria-label="Rechercher dans l’historique" value={historySearch} onChange={(event) => setHistorySearch(event.target.value)} placeholder="Rechercher dans vos formulations…" />
              {history.length > 0 && <button className="quiet-button delete-history" type="button" onClick={clearHistory}><Icon name="trash" size={14} /> Effacer</button>}
            </div>
            {filteredHistory.length ? <div className="history-list">{filteredHistory.map((entry) => <article className="history-card" key={entry.id}>
              <div className="history-card-top"><span className={`history-type ${entry.type}`}>{navigation.find((item) => item.id === entry.type)?.label || "Reformulation"}</span><time dateTime={entry.createdAt}>{new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(entry.createdAt))}</time></div>
              <p className="history-source">{entry.source}</p>
              <div className="history-result">{entry.results?.map((result, index) => <p key={`${entry.id}-${index}`}><span>{result.name}</span> « {result.text} »</p>)}</div>
              <div className="history-card-actions"><button className="quiet-button" type="button" onClick={() => reopenHistoryItem(entry)}><Icon name="arrow" size={14} /> Réutiliser</button><button className={`icon-button favorite-button ${entry.favorite ? "is-favorite" : ""}`} type="button" aria-label={entry.favorite ? "Retirer des favoris" : "Ajouter aux favoris"} onClick={() => toggleFavorite(entry.id)}><Icon name="star" size={16} /></button><button className="icon-button" type="button" aria-label="Supprimer cette entrée" onClick={() => setHistory((previous) => previous.filter((item) => item.id !== entry.id))}><Icon name="trash" size={15} /></button></div>
            </article>)}</div> : <div className="empty-results history-empty"><span className="empty-icon"><Icon name="clock" size={20} /></span><div><strong>{historyFilter === "Favoris" ? "Aucun favori pour le moment." : "Votre historique est encore vide."}</strong><p>Vos reformulations seront enregistrées ici, uniquement sur cet appareil.</p><button className="primary-button" type="button" onClick={() => navigate("styles")}>Commencer une reformulation <Icon name="arrow" size={14} /></button></div></div>}
          </section>
        )}

        {page === "settings" && (
          <section className="settings-view">
            <article className="settings-card model-status-card">
              <div className="settings-card-icon"><Icon name="sparkle" size={20} /></div>
              <div className="settings-card-main"><span className="settings-eyebrow">FOURNISSEUR IA</span><h2>{health.configured ? "Configuration prête" : "Configurez votre modèle"}</h2><p>{health.configured ? `Clé présente · Modèle ${health.model}. La disponibilité du fournisseur est vérifiée à chaque demande.` : "Lexis s’appuie sur une API compatible OpenAI. Configurez votre clé dans le fichier .env du serveur."}</p></div>
              <span className={`model-status ${health.configured ? "configured" : ""}`}><span />{health.loading ? "Vérification…" : health.configured ? "Clé configurée" : "Non configuré"}</span>
            </article>
            <article className="settings-card setup-card"><div className="settings-eyebrow">MISE EN ROUTE</div><h2>Reliez Lexis à votre modèle</h2><p>La clé API reste sur le serveur et n’est jamais envoyée au navigateur.</p><ol className="setup-steps"><li><span>1</span><div><strong>Créez votre fichier de configuration</strong><p>À la racine du projet, copiez <code>.env.example</code> vers <code>.env</code>.</p></div></li><li><span>2</span><div><strong>Ajoutez votre clé API</strong><p>Renseignez <code>OPENAI_API_KEY</code> et choisissez le modèle avec <code>OPENAI_MODEL</code>.</p></div></li><li><span>3</span><div><strong>Relancez Lexis</strong><p>Lancez <code>npm run dev</code>. Vous pouvez utiliser un fournisseur compatible OpenAI en adaptant <code>OPENAI_BASE_URL</code>.</p></div></li></ol><div className="settings-callout"><Icon name="settings" size={16} /><span>Le fichier <code>.env</code> ne doit jamais être ajouté au dépôt ni partagé.</span></div></article>
            <div className="settings-bottom"><article className="settings-card setting-stat"><span className="settings-eyebrow">VOTRE HISTORIQUE</span><strong>{history.length}</strong><p>Reformulations gardées sur cet appareil</p><button className="quiet-button" type="button" onClick={() => navigate("history")}>Consulter l’historique <Icon name="arrow" size={13} /></button></article><article className="settings-card setting-stat"><span className="settings-eyebrow">VOS RETOURS</span><strong>{feedbackHistory.length}</strong><p>Avis conservés localement</p><span className="local-only-note">Ces données ne quittent pas votre appareil.</span></article></div>
          </section>
        )}

        {notice && <div className={`notice ${notice.startsWith("Merci") || notice.startsWith("L’historique") ? "notice-success" : ""}`} role="status"><span>{notice}</span><button type="button" aria-label="Fermer le message" onClick={() => setNotice("")}><Icon name="close" size={15} /></button></div>}

        <footer className="page-footer"><span><strong>Lexis</strong> — Atelier de reformulation linguistique</span><span>Édition de prestige <b>·</b> Typographie française <b>·</b> Registre & nuances</span></footer>
      </main>

      <nav className="mobile-nav" aria-label="Navigation principale">
        {navigation.map((item) => <button className={page === item.id ? "is-active" : ""} key={item.id} onClick={() => navigate(item.id)} type="button"><Icon name={item.icon} size={19} /><span>{item.label}</span></button>)}
      </nav>
    </div>
  );
}

function ResultCard({ result, copied, onCopy }) {
  return <article className={`result-card ${result.color || "sand"}`}>
    <div className="result-card-top"><span className="style-tag"><span />{result.name}</span><button className="icon-button" type="button" onClick={() => onCopy(result.text, result.id)} aria-label={`Copier la version ${result.name}`}><Icon name={copied === result.id ? "check" : "copy"} size={15} /></button></div>
    <p className="result-quote">« {result.text} »</p>
    <div className="result-card-bottom"><span className="result-description">{result.description}</span><button className="text-copy" type="button" onClick={() => onCopy(result.text, result.id)}><Icon name={copied === result.id ? "check" : "copy"} size={13} />{copied === result.id ? "Copié" : "Copier"}</button></div>
  </article>;
}

export default App;
