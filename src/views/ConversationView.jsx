import { useState } from "react";
import { ADDRESSES, LIMITS } from "../../shared/options.js";
import Icon from "../components/Icon.jsx";
import { ComposeBox, CopyButton, EmptyState, Explanations, Segmented, StyleOptions, SubmitBar } from "../components/ui.jsx";
import { useLexis } from "../context.js";
import { callApi } from "../lib/api.js";
import { newId, useStoredState, useTask } from "../lib/storage.js";

const COMPOSER_MODES = [
  { id: "moi", name: "Ma réponse", icon: "sparkle" },
  { id: "interlocuteur", name: "Message reçu", icon: "message" },
];

export default function ConversationView() {
  const { options, setOption, styleRequest, notify, addHistory, getExamples } = useLexis();
  const task = useTask();
  const [thread, setThread] = useStoredState("lexis-thread", []);
  const [composer, setComposer] = useState("interlocuteur");
  const [draft, setDraft] = useState("");
  const [preview, setPreview] = useState("");

  async function submit() {
    const content = draft.trim();
    if (!content) {
      notify("error", composer === "moi" ? "Écrivez le brouillon de votre réponse." : "Collez le message reçu.");
      return;
    }
    if (composer === "interlocuteur") {
      setThread((items) => [...items, { id: newId(), author: "interlocuteur", text: content }]);
      setDraft("");
      setComposer("moi");
      return;
    }

    setPreview("");
    const outcome = await task.run((signal) => callApi(
      "/api/conversation",
      {
        ...styleRequest,
        brouillon: content,
        fil: thread.map((item) => ({ auteur: item.author, texte: item.text })),
        exemples: getExamples(options.registre),
      },
      { signal, onPartial: (partial) => setPreview(partial.text || "") },
    ));
    if (outcome.ok) {
      const { text, explanations } = outcome.value;
      setThread((items) => [...items, { id: newId(), author: "moi", text, original: content, explanations }]);
      setDraft("");
      addHistory({ type: "conversation", source: content, versions: [{ registerId: options.registre, text, explanations }] });
    } else if (outcome.error) {
      notify("error", outcome.error.message);
    }
  }

  function remove(id) {
    setThread((items) => items.filter((item) => item.id !== id));
  }

  return (
    <div className="view-stack">
      <section className="panel conversation-settings">
        <Segmented label="Adresse" options={ADDRESSES} value={options.adresse} onChange={(value) => setOption("adresse", value)} />
        <StyleOptions fields={["registre", "format", "variante", "inclusif"]} />
      </section>

      <section className="thread" aria-live="polite">
        {thread.length === 0 && !task.running ? (
          <EmptyState icon="message" title="Préparez une réponse qui tombe juste.">
            <p>Collez d’abord le message que vous avez reçu, puis écrivez votre réponse comme elle vient : Lexis l’ajuste au fil de l’échange, au registre et à l’adresse choisis.</p>
          </EmptyState>
        ) : (
          <>
            {thread.map((item) => (
              <article key={item.id} className={`bubble bubble-${item.author}`}>
                <header>
                  <span>{item.author === "moi" ? "Vous" : "Interlocuteur"}</span>
                  <div className="bubble-actions">
                    {item.author === "moi" && <CopyButton text={item.text} compact />}
                    <button className="icon-button" type="button" onClick={() => remove(item.id)} aria-label="Retirer ce message" title="Retirer ce message">
                      <Icon name="close" size={14} />
                    </button>
                  </div>
                </header>
                <p>{item.text}</p>
                {item.original && (
                  <details className="bubble-original">
                    <summary>Votre brouillon</summary>
                    <p>{item.original}</p>
                  </details>
                )}
                <Explanations items={item.explanations} />
              </article>
            ))}
            {task.running && (
              <article className="bubble bubble-moi is-pending">
                <header><span>Vous</span></header>
                <p>{preview || "…"}<span className="caret" aria-hidden="true" /></p>
              </article>
            )}
          </>
        )}
      </section>

      <section className="panel">
        <Segmented label="Type de message" options={COMPOSER_MODES} value={composer} onChange={setComposer} />
        <ComposeBox
          id="conversation-draft"
          label={composer === "moi" ? "Brouillon de votre réponse" : "Message reçu (ajouté tel quel au fil)"}
          value={draft}
          onChange={setDraft}
          onSubmit={submit}
          onCancel={task.cancel}
          running={task.running}
          max={LIMITS.message}
          rows={4}
          placeholder={composer === "moi" ? "Écrivez votre réponse comme elle vient…" : "Collez le message de votre interlocuteur…"}
        />
        <SubmitBar
          running={task.running}
          onSubmit={submit}
          onCancel={task.cancel}
          label={composer === "moi" ? "Ajuster ma réponse" : "Ajouter au fil"}
          runningLabel="Rédaction…"
          extra={thread.length > 0 && !task.running && (
            <button className="button button-quiet" type="button" onClick={() => setThread([])}>
              <Icon name="refresh" size={15} /> Nouvel échange
            </button>
          )}
        />
      </section>
    </div>
  );
}
