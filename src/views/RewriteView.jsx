import { useState } from "react";
import { FORMATS, LIMITS, REGISTERS, VARIANTS, findOption } from "../../shared/options.js";
import Icon from "../components/Icon.jsx";
import VersionCard from "../components/VersionCard.jsx";
import { ComposeBox, CopyButton, DiffText, EmptyState, Segmented, StyleOptions, SubmitBar } from "../components/ui.jsx";
import { useLexis } from "../context.js";
import { callApi } from "../lib/api.js";
import { newId, useTask } from "../lib/storage.js";

const MODES = [
  { id: "unique", name: "Un registre", icon: "sparkle" },
  { id: "comparer", name: "Comparer les registres", icon: "diff" },
  { id: "document", name: "Document long", icon: "document" },
];

export function splitParagraphs(text) {
  return text.split(/\n\s*\n/).map((paragraph) => paragraph.trim()).filter(Boolean);
}

export default function RewriteView({ incoming }) {
  const { options, styleRequest, notify, addHistory, getExamples } = useLexis();
  const task = useTask();
  const [mode, setMode] = useState("unique");
  const [text, setText] = useState("");
  const [result, setResult] = useState(null); // { mode, source, versions }
  const [partial, setPartial] = useState({});
  const [documentParts, setDocumentParts] = useState([]);
  const [documentDiff, setDocumentDiff] = useState(false);

  // Texte envoyé depuis l'historique (« Réutiliser ») : appliqué une seule fois par envoi.
  const [appliedIncoming, setAppliedIncoming] = useState(null);
  if (incoming && incoming !== appliedIncoming) {
    setAppliedIncoming(incoming);
    setText(incoming.text);
    if (incoming.mode) setMode(incoming.mode);
  }

  const max = mode === "document" ? LIMITS.document : LIMITS.text;

  function updatePart(index, patch) {
    setDocumentParts((parts) => parts.map((part, position) => (position === index ? { ...part, ...patch } : part)));
  }

  async function runDocument(source) {
    const paragraphs = splitParagraphs(source);
    if (paragraphs.some((paragraph) => paragraph.length > LIMITS.text)) {
      notify("error", `Un paragraphe dépasse ${LIMITS.text.toLocaleString("fr-FR")} caractères. Ajoutez des lignes vides pour le découper.`);
      return;
    }
    setResult({ mode: "document", source });
    setDocumentParts(paragraphs.map((paragraph) => ({ source: paragraph, text: "", explanations: [], status: "waiting" })));
    let current = 0;
    const outcome = await task.run(async (signal) => {
      const rewritten = [];
      for (current = 0; current < paragraphs.length; current += 1) {
        const index = current;
        updatePart(index, { status: "running" });
        const data = await callApi(
          "/api/reformulate",
          { ...styleRequest, texte: paragraphs[index], mode: "unique", exemples: getExamples(options.registre) },
          { signal, onPartial: (preview) => updatePart(index, { text: preview[options.registre] || "" }) },
        );
        const [version] = data.versions;
        updatePart(index, { status: "done", text: version.text, explanations: version.explanations });
        rewritten.push(version.text);
      }
      return rewritten;
    });

    if (outcome.ok) {
      addHistory({ type: "document", source, versions: [{ registerId: options.registre, text: outcome.value.join("\n\n"), explanations: [] }] });
    } else {
      updatePart(current, { status: outcome.cancelled ? "cancelled" : "error" });
      if (outcome.error) notify("error", outcome.error.message);
    }
  }

  async function submit() {
    const source = text.trim();
    if (!source) {
      notify("error", "Saisissez un texte à reformuler.");
      return;
    }
    if (source.length > max) {
      notify("error", `Le texte dépasse ${max.toLocaleString("fr-FR")} caractères.`);
      return;
    }
    if (mode === "document") {
      await runDocument(source);
      return;
    }

    const runId = newId();
    setResult({ id: runId, mode, source, versions: [], registerId: options.registre });
    setPartial({});
    const outcome = await task.run((signal) => callApi(
      "/api/reformulate",
      { ...styleRequest, texte: source, mode, exemples: getExamples(options.registre) },
      { signal, onPartial: setPartial },
    ));
    setPartial({});
    if (outcome.ok) {
      setResult({ id: runId, mode, source, versions: outcome.value.versions, registerId: options.registre });
      addHistory({ type: mode === "comparer" ? "comparaison" : "reformulation", source, versions: outcome.value.versions });
    } else {
      setResult(null);
      if (outcome.error) notify("error", outcome.error.message);
    }
  }

  const pendingVersions = result && task.running && result.mode !== "document"
    ? (result.mode === "comparer" ? REGISTERS.map((item) => item.id) : [result.registerId])
      .map((registerId) => ({ registerId, text: partial[registerId] || "", explanations: [] }))
    : [];
  const shownVersions = task.running ? pendingVersions : result?.versions || [];
  const summary = [
    result?.mode === "comparer" ? "6 registres" : findOption(REGISTERS, options.registre)?.name,
    findOption(FORMATS, options.format)?.name,
    findOption(VARIANTS, options.variante)?.name,
  ].filter(Boolean).join(" · ");
  const documentText = documentParts.map((part) => part.text).join("\n\n");
  const documentDone = documentParts.filter((part) => part.status === "done").length;

  return (
    <div className="view-stack">
      <section className="panel">
        <Segmented label="Mode" options={MODES} value={mode} onChange={setMode} />
        <ComposeBox
          id="rewrite-text"
          label={mode === "document" ? "Votre document (paragraphes séparés par une ligne vide)" : "Votre texte"}
          value={text}
          onChange={setText}
          onSubmit={submit}
          onCancel={task.cancel}
          running={task.running}
          max={max}
          rows={mode === "document" ? 12 : 6}
          placeholder={mode === "document" ? "Collez un document entier : chaque paragraphe sera reformulé à son tour…" : "Écrivez ou collez le texte à reformuler…"}
        />
        <StyleOptions fields={mode === "comparer" ? ["format", "longueur", "variante", "inclusif"] : undefined} />
        <SubmitBar
          running={task.running}
          onSubmit={submit}
          onCancel={task.cancel}
          label={mode === "comparer" ? "Comparer les registres" : mode === "document" ? "Reformuler le document" : "Reformuler"}
          runningLabel={mode === "document" ? `Paragraphe ${Math.min(documentDone + 1, documentParts.length)} / ${documentParts.length}…` : "Rédaction…"}
        />
      </section>

      {result?.mode === "document" && documentParts.length > 0 && (
        <section className="results" aria-live="polite">
          <header className="results-head">
            <div>
              <h2>Document reformulé</h2>
              <p>{documentDone} / {documentParts.length} paragraphes · {summary}</p>
            </div>
            <div className="results-actions">
              <button className={`button button-quiet ${documentDiff ? "is-active" : ""}`} type="button" onClick={() => setDocumentDiff((value) => !value)} aria-pressed={documentDiff}>
                <Icon name="diff" size={15} /> Modifications
              </button>
              <CopyButton text={documentText} label="Copier le document" />
            </div>
          </header>
          <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={documentParts.length} aria-valuenow={documentDone}>
            <span style={{ width: `${(documentDone / documentParts.length) * 100}%` }} />
          </div>
          <div className="document-parts">
            {documentParts.map((part, index) => (
              <article className={`document-part is-${part.status}`} key={index}>
                <span className="document-index">{index + 1}</span>
                {part.status === "done" && documentDiff
                  ? <DiffText before={part.source} after={part.text} />
                  : <p>{part.text || (part.status === "waiting" ? part.source : part.status === "error" ? "Échec de ce paragraphe." : part.status === "cancelled" ? "Interrompu." : "…")}</p>}
              </article>
            ))}
          </div>
        </section>
      )}

      {result && result.mode !== "document" && (
        <section className="results" aria-live="polite">
          <header className="results-head">
            <div>
              <h2>{result.mode === "comparer" ? "Le texte dans chaque registre" : "Votre reformulation"}</h2>
              <p>{summary}</p>
            </div>
            {!task.running && result.versions.length > 1 && (
              <CopyButton text={result.versions.map((version) => `${findOption(REGISTERS, version.registerId)?.name} : ${version.text}`).join("\n\n")} label="Tout copier" />
            )}
          </header>
          <div className={`version-grid ${shownVersions.length === 1 ? "is-single" : ""}`}>
            {shownVersions.map((version) => (
              <VersionCard
                key={`${result.id}-${version.registerId}`}
                source={result.source}
                version={version}
                pending={task.running}
                onChange={(next) => setResult((current) => ({ ...current, versions: current.versions.map((item) => (item.registerId === next.registerId ? next : item)) }))}
              />
            ))}
          </div>
        </section>
      )}

      {!result && (
        <EmptyState icon="sparkle" title="Le sens est préservé, seule la forme change.">
          <p>Choisissez un registre et un type de texte, ou comparez les six registres d’un coup. Marquez d’une étoile les versions qui vous plaisent : Lexis s’en inspirera ensuite.</p>
        </EmptyState>
      )}
    </div>
  );
}
