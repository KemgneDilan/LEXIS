import { useMemo, useState } from "react";
import { CORRECTION_CATEGORIES, LIMITS, findOption } from "../../shared/options.js";
import Icon from "../components/Icon.jsx";
import { ComposeBox, CopyButton, DiffText, EmptyState, StyleOptions, SubmitBar } from "../components/ui.jsx";
import { useLexis } from "../context.js";
import { callApi } from "../lib/api.js";
import { useTask } from "../lib/storage.js";

export default function CorrectView({ incoming }) {
  const { styleRequest, notify, addHistory } = useLexis();
  const task = useTask();
  const [text, setText] = useState("");
  const [result, setResult] = useState(null); // { source, text, corrections }
  const [preview, setPreview] = useState("");
  const [showDiff, setShowDiff] = useState(true);
  const [category, setCategory] = useState("toutes");

  const [appliedIncoming, setAppliedIncoming] = useState(null);
  if (incoming && incoming !== appliedIncoming) {
    setAppliedIncoming(incoming);
    setText(incoming.text);
  }

  async function submit() {
    const source = text.trim();
    if (!source) {
      notify("error", "Saisissez un texte à corriger.");
      return;
    }
    setResult(null);
    setPreview("");
    setCategory("toutes");
    const outcome = await task.run((signal) => callApi(
      "/api/correct",
      { texte: source, variante: styleRequest.variante },
      { signal, onPartial: (partial) => setPreview(partial.text || "") },
    ));
    if (outcome.ok) {
      const { text: corrected, corrections } = outcome.value;
      setResult({ source, text: corrected, corrections });
      addHistory({ type: "correction", source, versions: [{ registerId: null, text: corrected, explanations: [] }], corrections: corrections.length });
    } else if (outcome.error) {
      notify("error", outcome.error.message);
    }
  }

  const counts = useMemo(() => {
    const map = new Map();
    for (const item of result?.corrections || []) map.set(item.category, (map.get(item.category) || 0) + 1);
    return map;
  }, [result]);
  const visible = (result?.corrections || []).filter((item) => category === "toutes" || item.category === category);

  return (
    <div className="view-stack">
      <section className="panel">
        <ComposeBox
          id="correct-text"
          label="Texte à relire"
          value={text}
          onChange={setText}
          onSubmit={submit}
          onCancel={task.cancel}
          running={task.running}
          max={LIMITS.text}
          placeholder="Collez votre texte : Lexis corrige les fautes sans toucher à votre style…"
        />
        <StyleOptions fields={["variante"]} />
        <SubmitBar running={task.running} onSubmit={submit} onCancel={task.cancel} label="Corriger" runningLabel="Relecture…" />
      </section>

      {task.running && (
        <section className="results" aria-live="polite">
          <header className="results-head"><div><h2>Relecture en cours</h2><p>Orthographe, accords, conjugaison, anglicismes, ton…</p></div></header>
          <article className="version-card is-pending"><p className="version-text">{preview || "…"}<span className="caret" aria-hidden="true" /></p></article>
        </section>
      )}

      {result && !task.running && (
        <section className="results" aria-live="polite">
          <header className="results-head">
            <div>
              <h2>{result.corrections.length ? `${result.corrections.length} correction${result.corrections.length > 1 ? "s" : ""}` : "Aucune faute détectée"}</h2>
              <p>{result.corrections.length ? "Les passages modifiés sont surlignés." : "Votre texte est correct. Bravo !"}</p>
            </div>
            <div className="results-actions">
              <button className={`button button-quiet ${showDiff ? "is-active" : ""}`} type="button" onClick={() => setShowDiff((value) => !value)} aria-pressed={showDiff}>
                <Icon name="diff" size={15} /> Modifications
              </button>
              <CopyButton text={result.text} label="Copier le texte corrigé" />
            </div>
          </header>

          <article className="version-card">
            {showDiff ? <DiffText before={result.source} after={result.text} /> : <p className="version-text">{result.text}</p>}
          </article>

          {result.corrections.length > 0 && (
            <>
              <div className="chip-row" role="group" aria-label="Filtrer par catégorie">
                <button type="button" className={`chip ${category === "toutes" ? "is-selected" : ""}`} onClick={() => setCategory("toutes")}>
                  Toutes <span>{result.corrections.length}</span>
                </button>
                {CORRECTION_CATEGORIES.filter((item) => counts.has(item.id)).map((item) => (
                  <button key={item.id} type="button" className={`chip category-${item.id} ${category === item.id ? "is-selected" : ""}`} onClick={() => setCategory(item.id)}>
                    {item.name} <span>{counts.get(item.id)}</span>
                  </button>
                ))}
              </div>
              <ul className="correction-list">
                {visible.map((item, index) => (
                  <li key={index} className={`correction category-${item.category}`}>
                    <span className="correction-category">{findOption(CORRECTION_CATEGORIES, item.category)?.name}</span>
                    <span className="explanation-change">
                      {item.before && <del>{item.before}</del>}
                      {item.before && item.after && <Icon name="arrow" size={12} />}
                      {item.after && <ins>{item.after}</ins>}
                    </span>
                    <p>{item.explanation}</p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {!result && !task.running && (
        <EmptyState icon="spellcheck" title="Une relecture qui explique chaque correction.">
          <p>Accords, subjonctif, anglicismes, pléonasmes, ponctuation, mélange du tu et du vous : chaque correction est classée et justifiée.</p>
        </EmptyState>
      )}
    </div>
  );
}
