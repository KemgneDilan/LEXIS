import { useMemo, useState } from "react";
import Icon from "../components/Icon.jsx";
import { CopyButton, EmptyState, RegisterTag, Segmented } from "../components/ui.jsx";
import { useLexis } from "../context.js";

export const HISTORY_TYPES = {
  reformulation: "Reformulation",
  comparaison: "Comparaison",
  document: "Document",
  correction: "Correction",
  conversation: "Conversation",
};

const FILTERS = [
  { id: "tous", name: "Tout" },
  { id: "favoris", name: "Favoris" },
];

const dateFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" });

export default function HistoryView({ onReuse }) {
  const { history, setHistory } = useLexis();
  const [filter, setFilter] = useState("tous");
  const [search, setSearch] = useState("");

  const entries = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("fr");
    return history.filter((entry) => {
      if (filter === "favoris" && !entry.favorite) return false;
      if (!query) return true;
      return `${entry.source} ${entry.versions.map((version) => version.text).join(" ")}`.toLocaleLowerCase("fr").includes(query);
    });
  }, [history, filter, search]);

  function toggleFavorite(id) {
    setHistory((items) => items.map((entry) => (entry.id === id ? { ...entry, favorite: !entry.favorite } : entry)));
  }

  function clearAll() {
    if (window.confirm("Effacer tout l’historique de cet appareil ? Les favoris seront aussi supprimés.")) setHistory([]);
  }

  return (
    <div className="view-stack">
      <section className="panel history-toolbar">
        <Segmented label="Filtre" options={FILTERS} value={filter} onChange={setFilter} />
        <input className="search" type="search" aria-label="Rechercher dans l’historique" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Rechercher…" />
        {history.length > 0 && (
          <button className="button button-quiet danger" type="button" onClick={clearAll}><Icon name="trash" size={15} /> Tout effacer</button>
        )}
      </section>

      {entries.length === 0 ? (
        <EmptyState icon="clock" title={filter === "favoris" ? "Aucun favori pour le moment." : search ? "Aucun résultat." : "Votre historique est vide."}>
          <p>Les 100 derniers travaux sont conservés uniquement sur cet appareil.</p>
        </EmptyState>
      ) : (
        <div className="history-list">
          {entries.map((entry) => (
            <article className="history-card" key={entry.id}>
              <header>
                <span className={`history-type type-${entry.type}`}>{HISTORY_TYPES[entry.type] || "Reformulation"}</span>
                <time dateTime={entry.createdAt}>{dateFormat.format(new Date(entry.createdAt))}</time>
              </header>
              <p className="history-source">{entry.source}</p>
              <div className="history-versions">
                {entry.versions.map((version, index) => (
                  <div key={index} className="history-version">
                    {version.registerId && <RegisterTag id={version.registerId} />}
                    <p>{version.text}</p>
                  </div>
                ))}
                {entry.type === "correction" && <span className="history-note">{entry.corrections || 0} correction(s)</span>}
              </div>
              <footer>
                <button className="button button-quiet" type="button" onClick={() => onReuse(entry)}><Icon name="arrow" size={15} /> Réutiliser</button>
                {entry.versions.length === 1 && <CopyButton text={entry.versions[0].text} compact />}
                <button className={`icon-button ${entry.favorite ? "is-kept" : ""}`} type="button" onClick={() => toggleFavorite(entry.id)} aria-pressed={Boolean(entry.favorite)} aria-label={entry.favorite ? "Retirer des favoris" : "Ajouter aux favoris"}>
                  <Icon name="star" size={15} />
                </button>
                <button className="icon-button" type="button" onClick={() => setHistory((items) => items.filter((item) => item.id !== entry.id))} aria-label="Supprimer cette entrée">
                  <Icon name="trash" size={15} />
                </button>
              </footer>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
