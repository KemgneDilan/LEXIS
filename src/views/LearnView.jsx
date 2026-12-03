import { useMemo, useState } from "react";
import { DIFFICULTIES, REGISTERS } from "../../shared/options.js";
import Icon from "../components/Icon.jsx";
import { ComposeBox, DiffText, RegisterTag, SelectField, SubmitBar } from "../components/ui.jsx";
import { useLexis } from "../context.js";
import { callApi } from "../lib/api.js";
import { useTask } from "../lib/storage.js";

function average(scores) {
  return scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : null;
}

export default function LearnView() {
  const { notify, progress, recordScore } = useLexis();
  const exerciseTask = useTask();
  const evaluationTask = useTask();
  const [target, setTarget] = useState("soutenu");
  const [difficulty, setDifficulty] = useState("intermediaire");
  const [exercise, setExercise] = useState(null);
  const [answer, setAnswer] = useState("");
  const [showHint, setShowHint] = useState(false);
  const [evaluation, setEvaluation] = useState(null);

  async function newExercise() {
    setEvaluation(null);
    setAnswer("");
    setShowHint(false);
    const outcome = await exerciseTask.run((signal) => callApi("/api/exercise", { registre: target, difficulte: difficulty }, { signal }));
    if (outcome.ok) setExercise(outcome.value);
    else if (outcome.error) notify("error", outcome.error.message);
  }

  async function evaluate() {
    if (!exercise) return;
    if (!answer.trim()) {
      notify("error", "Écrivez votre transposition avant de la faire évaluer.");
      return;
    }
    const outcome = await evaluationTask.run((signal) => callApi(
      "/api/evaluate",
      { registre: exercise.targetRegisterId, phrase: exercise.sentence, reponse: answer.trim() },
      { signal },
    ));
    if (outcome.ok) {
      setEvaluation(outcome.value);
      recordScore(exercise.targetRegisterId, outcome.value.score);
    } else if (outcome.error) {
      notify("error", outcome.error.message);
    }
  }

  const stats = useMemo(() => REGISTERS.map((register) => {
    const scores = progress.filter((item) => item.registerId === register.id).slice(0, 10).map((item) => item.score);
    return { register, count: progress.filter((item) => item.registerId === register.id).length, average: average(scores) };
  }), [progress]);
  const overall = average(progress.slice(0, 20).map((item) => item.score));

  return (
    <div className="learn-layout">
      <div className="view-stack">
        <section className="panel">
          <div className="style-options">
            <SelectField label="Registre à atteindre" value={target} options={REGISTERS} onChange={setTarget} />
            <SelectField label="Niveau" value={difficulty} options={DIFFICULTIES} onChange={setDifficulty} />
          </div>
          <div className="submit-bar">
            <button className="button button-primary" type="button" onClick={newExercise} disabled={exerciseTask.running}>
              <Icon name={exercise ? "refresh" : "learn"} size={16} /> {exerciseTask.running ? "Préparation…" : exercise ? "Autre exercice" : "Commencer un exercice"}
            </button>
          </div>
        </section>

        {exercise && (
          <section className="panel exercise">
            <div className="exercise-head">
              <span className="eyebrow">Transposez au registre</span>
              <RegisterTag id={exercise.targetRegisterId} />
              {exercise.situation && <span className="exercise-situation">{exercise.situation}</span>}
            </div>
            <blockquote>
              {exercise.sourceRegisterId && <RegisterTag id={exercise.sourceRegisterId} />}
              <p>{exercise.sentence}</p>
            </blockquote>
            {exercise.hint && (showHint
              ? <p className="exercise-hint"><Icon name="info" size={14} /> {exercise.hint}</p>
              : <button className="button button-quiet" type="button" onClick={() => setShowHint(true)}><Icon name="info" size={15} /> Afficher un indice</button>)}
            <ComposeBox
              id="exercise-answer"
              label="Votre transposition"
              value={answer}
              onChange={setAnswer}
              onSubmit={evaluate}
              onCancel={evaluationTask.cancel}
              running={evaluationTask.running}
              max={1_200}
              rows={3}
              placeholder="Réécrivez la phrase dans le registre demandé…"
            />
            <SubmitBar running={evaluationTask.running} onSubmit={evaluate} onCancel={evaluationTask.cancel} label="Évaluer" runningLabel="Évaluation…" disabled={Boolean(evaluation)} />
          </section>
        )}

        {evaluation && (
          <section className="panel evaluation" aria-live="polite">
            <div className="evaluation-score">
              <span className={`score score-${evaluation.score >= 8 ? "high" : evaluation.score >= 5 ? "mid" : "low"}`}>{evaluation.score}<small>/10</small></span>
              <p>{evaluation.comment}</p>
            </div>
            <div className="evaluation-columns">
              {evaluation.strengths.length > 0 && (
                <div><h3>Points forts</h3><ul>{evaluation.strengths.map((item, index) => <li key={index}>{item}</li>)}</ul></div>
              )}
              {evaluation.improvements.length > 0 && (
                <div><h3>À travailler</h3><ul>{evaluation.improvements.map((item, index) => <li key={index}>{item}</li>)}</ul></div>
              )}
            </div>
            {evaluation.proposal && (
              <div className="evaluation-proposal">
                <h3>Proposition de Lexis <small>(comparée à votre réponse)</small></h3>
                <DiffText before={answer} after={evaluation.proposal} />
              </div>
            )}
            <button className="button button-primary" type="button" onClick={newExercise} disabled={exerciseTask.running}>
              <Icon name="arrow" size={16} /> Exercice suivant
            </button>
          </section>
        )}

        {!exercise && (
          <section className="panel register-guide">
            <h2>Les six registres de Lexis</h2>
            <dl>
              {REGISTERS.map((register) => (
                <div key={register.id}><dt><RegisterTag id={register.id} /></dt><dd>{register.description}</dd></div>
              ))}
            </dl>
          </section>
        )}
      </div>

      <aside className="panel progress-panel" aria-label="Vos progrès">
        <h2>Vos progrès</h2>
        <p className="progress-overall">
          <strong>{overall === null ? "—" : overall.toFixed(1)}</strong>
          <span>moyenne récente · {progress.length} exercice{progress.length > 1 ? "s" : ""}</span>
        </p>
        <ul className="progress-list">
          {stats.map(({ register, count, average: value }) => (
            <li key={register.id}>
              <span>{register.name}</span>
              <span className={`meter tone-${register.color}`}><span style={{ width: `${(value ?? 0) * 10}%` }} /></span>
              <span className="meter-value">{value === null ? "—" : value.toFixed(1)}<small> · {count}</small></span>
            </li>
          ))}
        </ul>
        <p className="progress-tip">Moyenne calculée sur vos 10 derniers exercices par registre.</p>
      </aside>
    </div>
  );
}
