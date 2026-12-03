import { useMemo, useState } from "react";
import { FORMATS, LENGTHS, REGISTERS, VARIANTS, findOption } from "../../shared/options.js";
import { useLexis } from "../context.js";
import { diffWords } from "../lib/diff.js";
import Icon from "./Icon.jsx";

export function Segmented({ label, options, value, onChange }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={value === option.id}
          className={value === option.id ? "is-selected" : ""}
          onClick={() => onChange(option.id)}
        >
          {option.icon && <Icon name={option.icon} size={15} />}
          {option.name}
        </button>
      ))}
    </div>
  );
}

export function SelectField({ label, value, options, onChange }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
      </select>
    </label>
  );
}

export function Toggle({ label, checked, onChange, hint }) {
  return (
    <label className="toggle" title={hint}>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span className="toggle-track" aria-hidden="true"><span /></span>
      <span className="toggle-label">{label}</span>
    </label>
  );
}

/** Réglages de style partagés entre les vues ; `fields` choisit ceux à afficher. */
export function StyleOptions({ fields = ["registre", "format", "longueur", "variante", "inclusif"] }) {
  const { options, setOption } = useLexis();
  return (
    <div className="style-options">
      {fields.includes("registre") && <SelectField label="Registre" value={options.registre} options={REGISTERS} onChange={(value) => setOption("registre", value)} />}
      {fields.includes("format") && <SelectField label="Type de texte" value={options.format} options={FORMATS} onChange={(value) => setOption("format", value)} />}
      {fields.includes("longueur") && <SelectField label="Longueur" value={options.longueur} options={LENGTHS} onChange={(value) => setOption("longueur", value)} />}
      {fields.includes("variante") && <SelectField label="Variante" value={options.variante} options={VARIANTS} onChange={(value) => setOption("variante", value)} />}
      {fields.includes("inclusif") && <Toggle label="Écriture inclusive" checked={options.inclusif} onChange={(value) => setOption("inclusif", value)} hint="Formulations épicènes et doublets complets, sans point médian" />}
    </div>
  );
}

/** Zone de saisie avec compteur ; Ctrl/⌘ + Entrée envoie, Échap annule. */
export function ComposeBox({ id, label, value, onChange, onSubmit, onCancel, max, placeholder, rows = 6, running, children }) {
  function handleKeyDown(event) {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      onSubmit();
    } else if (event.key === "Escape" && running) {
      onCancel?.();
    }
  }
  return (
    <div className="compose">
      <div className="compose-head">
        <label htmlFor={id}>{label}</label>
        <span className={value.length > max ? "is-over" : ""}>{value.length.toLocaleString("fr-FR")} / {max.toLocaleString("fr-FR")}</span>
      </div>
      <textarea id={id} value={value} onChange={(event) => onChange(event.target.value)} onKeyDown={handleKeyDown} placeholder={placeholder} rows={rows} spellCheck="true" lang="fr" />
      {children}
    </div>
  );
}

export function SubmitBar({ running, onSubmit, onCancel, label, runningLabel, disabled, extra }) {
  return (
    <div className="submit-bar">
      <span className="shortcut-hint"><kbd>Ctrl</kbd> + <kbd>Entrée</kbd></span>
      {extra}
      {running ? (
        <button className="button button-ghost" type="button" onClick={onCancel}>
          <Icon name="stop" size={15} /> Arrêter
        </button>
      ) : null}
      <button className="button button-primary" type="button" onClick={onSubmit} disabled={running || disabled}>
        <Icon name="sparkle" size={16} /> {running ? runningLabel : label}
      </button>
    </div>
  );
}

export function CopyButton({ text, label = "Copier", compact = false }) {
  const { notify } = useLexis();
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      notify("error", "La copie a échoué. Sélectionnez le texte manuellement.");
    }
  }
  return (
    <button className={compact ? "icon-button" : "button button-quiet"} type="button" onClick={copy} aria-label={compact ? label : undefined} title={label} disabled={!text}>
      <Icon name={copied ? "check" : "copy"} size={15} />
      {!compact && (copied ? "Copié" : label)}
    </button>
  );
}

export function DiffText({ before, after }) {
  const parts = useMemo(() => diffWords(before, after), [before, after]);
  return (
    <p className="diff-text">
      {parts.map((part, index) => {
        if (part.type === "add") return <ins key={index}>{part.text}</ins>;
        if (part.type === "del") return <del key={index}>{part.text}</del>;
        return <span key={index}>{part.text}</span>;
      })}
    </p>
  );
}

export function Explanations({ items, title = "Pourquoi ces choix ?" }) {
  if (!items?.length) return null;
  return (
    <details className="explanations">
      <summary><Icon name="info" size={14} /> {title}</summary>
      <ul>
        {items.map((item, index) => (
          <li key={index}>
            {(item.before || item.after) && (
              <span className="explanation-change">
                {item.before && <del>{item.before}</del>}
                {item.before && item.after && <Icon name="arrow" size={12} />}
                {item.after && <ins>{item.after}</ins>}
              </span>
            )}
            <span>{item.reason || item.explanation}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function RegisterTag({ id }) {
  const register = findOption(REGISTERS, id);
  if (!register) return null;
  return <span className={`register-tag tone-${register.color}`}><span aria-hidden="true" />{register.name}</span>;
}

export function EmptyState({ icon, title, children }) {
  return (
    <div className="empty-state">
      <span className="empty-icon"><Icon name={icon} size={20} /></span>
      <strong>{title}</strong>
      {children && <div>{children}</div>}
    </div>
  );
}
