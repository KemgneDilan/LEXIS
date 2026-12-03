import { useState } from "react";
import { REGISTERS, findOption } from "../../shared/options.js";
import { useLexis } from "../context.js";
import Icon from "./Icon.jsx";
import { CopyButton, DiffText, Explanations, RegisterTag } from "./ui.jsx";

/**
 * Une version reformulée : texte (ou différences avec l'original), explications,
 * et actions « Garder » / « Ajuster » qui alimentent la personnalisation.
 */
export default function VersionCard({ source, version, pending = false, onChange }) {
  const { keepPreference } = useLexis();
  const [showDiff, setShowDiff] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [kept, setKept] = useState(false);
  const register = findOption(REGISTERS, version.registerId);

  function keep(text = version.text) {
    keepPreference({ source, text, registerId: version.registerId });
    setKept(true);
  }

  function saveEdit() {
    const text = draft.trim();
    if (!text) return;
    onChange?.({ ...version, text });
    keep(text);
    setEditing(false);
  }

  return (
    <article className={`version-card tone-${register?.color || "slate"} ${pending ? "is-pending" : ""}`}>
      <header className="version-head">
        <RegisterTag id={version.registerId} />
        {!pending && (
          <div className="version-actions">
            <button className={`icon-button ${showDiff ? "is-active" : ""}`} type="button" onClick={() => setShowDiff((value) => !value)} aria-pressed={showDiff} title="Voir les modifications" aria-label="Voir les modifications">
              <Icon name="diff" size={15} />
            </button>
            <button className="icon-button" type="button" onClick={() => { setDraft(version.text); setEditing(true); }} title="Ajuster cette version" aria-label="Ajuster cette version">
              <Icon name="edit" size={15} />
            </button>
            <button className={`icon-button ${kept ? "is-kept" : ""}`} type="button" onClick={() => keep()} disabled={kept} title={kept ? "Préférence enregistrée" : "Garder : Lexis s’inspirera de ce style"} aria-label="Garder cette version">
              <Icon name="star" size={15} />
            </button>
            <CopyButton text={version.text} compact />
          </div>
        )}
      </header>

      {editing ? (
        <div className="version-edit">
          <textarea value={draft} onChange={(event) => setDraft(event.target.value)} rows={4} aria-label="Votre version ajustée" lang="fr" />
          <div className="version-edit-actions">
            <button className="button button-quiet" type="button" onClick={() => setEditing(false)}>Annuler</button>
            <button className="button button-primary small" type="button" onClick={saveEdit}>Enregistrer ma version</button>
          </div>
        </div>
      ) : showDiff ? (
        <DiffText before={source} after={version.text} />
      ) : (
        <p className="version-text">{version.text || "…"}{pending && <span className="caret" aria-hidden="true" />}</p>
      )}

      {!pending && !editing && <Explanations items={version.explanations} />}
    </article>
  );
}
