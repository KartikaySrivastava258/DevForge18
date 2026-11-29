import { PROMPT_HEAD, PROMPT_RULE, promptWords, ragPipeline, ranked, retrieved, supportFound, TOPICS, withinBudget, type RagAction, type RagState } from "../../../shared/simulations/langchain/rag-pipeline.ts";
import { translate, useI18n } from "../lib/i18n.tsx";
import { Field } from "./Field.tsx";
import type { SimulationEntry, ViewProps } from "./registry.ts";

function command(a: RagAction): string {
  return a.type === "setChunkSize" ? translate("sims.ragCmdChunkSize", { count: a.size }) : `as_retriever(similarity_top_k=${a.k})`;
}

function RagPipelineView({ state, dispatch }: ViewProps<RagState, RagAction>) {
  const hits = ranked(state);
  const top = new Set(retrieved(state).map((h) => h.chunk.id));
  const words = promptWords(state);
  const found = supportFound(state);
  const { t, contentLang } = useI18n();
  return (
    <div className="rag-sim">
      <dl className="k8s-sim__summary">
        <div>
          <dt>{t("sims.ragQuestion")}</dt>
          <dd lang={contentLang}>{state.question.text}</dd>
        </div>
        <div>
          <dt>{t("sims.ragQuestionVector")}</dt>
          <dd>
            [{state.question.vec.join(", ")}] <span className="airflow-sim__detail" lang={contentLang}>{TOPICS.join(", ")}</span>
          </dd>
        </div>
        <div>
          <dt>{t("sims.ragAnswerSentence")}</dt>
          <dd className={found ? "rag-sim__ok" : "rag-sim__bad"}>{found ? t("sims.ragInPrompt") : t("sims.ragNotRetrieved")}</dd>
        </div>
        <div>
          <dt>{t("sims.ragPromptLength")}</dt>
          <dd className={withinBudget(state) ? "rag-sim__ok" : "rag-sim__bad"}>
            {t("sims.ragPromptWords", { words, budget: state.budget })}
          </dd>
        </div>
      </dl>

      <div className="prom-sim__query">
        <Field label={t("sims.ragChunkSize")}>
          {(id) => (
            <select id={id} value={state.chunkSize} onChange={(e) => dispatch({ type: "setChunkSize", size: Number(e.target.value) })}>
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label={t("sims.ragK")}>
          {(id) => (
            <select id={id} value={state.k} onChange={(e) => dispatch({ type: "setK", k: Number(e.target.value) })}>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>

      <ol className="rag-sim__chunks" aria-label={t("sims.ragChunksLabel")}>
        {hits.map((h) => (
          <li key={h.chunk.id} className="rag-sim__chunk" data-retrieved={top.has(h.chunk.id) ? "true" : "false"}>
            <div className="rag-sim__meta">
              <strong>{h.chunk.id}</strong>
              <span>{t("sims.ragSimilarity", { score: h.score.toFixed(2) })}</span>
              <span>[{h.chunk.vec.join(", ")}]</span>
              {top.has(h.chunk.id) ? <span className="rag-sim__ok">{t("sims.ragRetrieved")}</span> : null}
            </div>
            <p lang={contentLang}>
              {h.chunk.sentences.map((s) => (
                <span key={s.id} className={s.id === state.question.support ? "rag-sim__support" : undefined}>
                  {s.text}{" "}
                </span>
              ))}
            </p>
          </li>
        ))}
      </ol>
      <p className="small muted">{t("sims.ragNote")}</p>

      <details className="rag-sim__prompt" open>
        <summary>{t("sims.ragPromptSummary")}</summary>
        <pre lang={contentLang}>
          {/* i18n-ignore-next-line: the prompt text as LlamaIndex builds it */}
          {[PROMPT_HEAD, "---------------------", ...retrieved(state).flatMap((h) => [`file: ${h.chunk.file}`, h.chunk.sentences.map((s) => s.text).join(" "), ""]), "---------------------", PROMPT_RULE, `Query: ${state.question.text}`, "Answer:"].join("\n")}
        </pre>
      </details>
    </div>
  );
}

const entry: SimulationEntry = { model: ragPipeline, View: RagPipelineView, command: (a) => command(a as RagAction) };
export default entry;
