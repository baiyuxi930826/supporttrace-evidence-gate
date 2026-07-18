import { Activity, CheckCircle2, CircleDollarSign, FileSearch, Radio, ShieldCheck, TicketCheck } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";

type Health = {
  ok: boolean;
  documents: number;
  chunks: number;
  traces: number;
  pendingReviews: number;
  verdict: string;
};

type Trace = {
  id: string;
  question: string;
  verdict: string;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  createdAt: string;
};

type ReviewItem = {
  id: string;
  reason: string;
  status: string;
  createdAt: string;
};

type Evaluation = {
  suite: string;
  retrievalHitRate: number;
  answerScore: number;
  latencyMs: number;
  passed: boolean;
  cases: Array<{ id: string; retrievalHit: boolean; mentionScore: number; traceId: string }>;
};

type SupportDocument = {
  id: string;
  title: string;
  tags: string[];
  createdAt: string;
};

type SupportDraft = {
  answer: string;
  citations: Array<{ title: string; chunkId: string; score: number; excerpt: string }>;
  evidence: {
    confidence: number;
    coverage: "strong" | "insufficient";
    decision: "ready_to_send" | "human_review_required" | "blocked";
    threshold: number;
    reasons: string[];
    operatorChecklist: string[];
  };
};

const API_BASE = import.meta.env.VITE_API_BASE ?? "http://localhost:8787";

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`);
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText}`);
  }
  return response.json() as Promise<T>;
}

function StatCard(props: { icon: React.ReactNode; label: string; value: string; detail: string }) {
  return (
    <section className="stat-card">
      <div className="stat-icon">{props.icon}</div>
      <div>
        <div className="stat-label">{props.label}</div>
        <div className="stat-value">{props.value}</div>
        <div className="stat-detail">{props.detail}</div>
      </div>
    </section>
  );
}

export function App() {
  const [health, setHealth] = useState<Health | null>(null);
  const [traces, setTraces] = useState<Trace[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [documents, setDocuments] = useState<SupportDocument[]>([]);
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [question, setQuestion] = useState("A customer asks for a refund after 12 days and threatens chargeback. What should I do?");
  const [draft, setDraft] = useState<SupportDraft | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState("");

  const cost = useMemo(
    () => traces.reduce((sum, trace) => sum + trace.estimatedCostUsd, 0).toFixed(5),
    [traces]
  );

  async function refresh() {
    const [nextHealth, nextTraces, nextReviews, nextDocs] = await Promise.all([
      getJson<Health>("/health"),
      getJson<Trace[]>("/api/traces"),
      getJson<ReviewItem[]>("/api/reviews"),
      getJson<SupportDocument[]>("/api/docs")
    ]);
    setHealth(nextHealth);
    setTraces(nextTraces);
    setReviews(nextReviews);
    setDocuments(nextDocs);
  }

  useEffect(() => {
    refresh().catch((cause) => setError(String(cause)));
  }, []);

  async function runEval() {
    setError("");
    const response = await fetch(`${API_BASE}/api/evals/run`, { method: "POST" });
    const payload = (await response.json()) as Evaluation;
    setEvaluation(payload);
    await refresh();
  }

  async function assessDraft(event: FormEvent) {
    event.preventDefault();
    setDraft(null);
    setError("");
    setStreaming(true);
    try {
      const response = await fetch(`${API_BASE}/api/support/draft`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question, customerId: "demo-customer" })
      });
      if (!response.ok) {
        throw new Error(`${response.status} ${response.statusText}`);
      }
      setDraft((await response.json()) as SupportDraft);
      await refresh();
    } catch (cause) {
      setError(String(cause));
    } finally {
      setStreaming(false);
    }
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">AI Support Workflow</p>
          <h1>Ragflow Support Console</h1>
        </div>
        <button className="icon-button" onClick={() => refresh()} aria-label="Refresh dashboard" title="Refresh dashboard">
          <Activity size={19} />
        </button>
      </header>

      {error && <div className="alert">{error}</div>}

      <section className="stats-grid">
        <StatCard icon={<ShieldCheck size={20} />} label="Health" value={health?.verdict ?? "checking"} detail={`${health?.documents ?? 0} docs / ${health?.chunks ?? 0} chunks`} />
        <StatCard icon={<Radio size={20} />} label="Traces" value={String(health?.traces ?? 0)} detail="stream + tool runs" />
        <StatCard icon={<TicketCheck size={20} />} label="Review" value={String(health?.pendingReviews ?? 0)} detail="pending HITL items" />
        <StatCard icon={<CircleDollarSign size={20} />} label="Cost" value={`$${cost}`} detail="estimated demo spend" />
      </section>

      <section className="workspace-grid">
        <section className="panel chat-panel">
          <div className="panel-header">
            <div>
              <h2>Evidence-Gated Draft</h2>
              <span>RAG / citation confidence / human escalation</span>
            </div>
            <button className="secondary-button" onClick={runEval}>
              <CheckCircle2 size={17} />
              Run Eval
            </button>
          </div>
          <form onSubmit={assessDraft} className="chat-form">
            <textarea value={question} onChange={(event) => setQuestion(event.target.value)} />
            <button type="submit" disabled={streaming}>
              {streaming ? "Assessing" : "Assess draft"}
            </button>
          </form>
          {draft && (
            <div className="evidence-summary">
              <span className={`decision decision-${draft.evidence.decision}`}>
                {draft.evidence.decision.replaceAll("_", " ")}
              </span>
              <strong>{Math.round(draft.evidence.confidence * 100)}% citation confidence</strong>
              <span>{draft.evidence.coverage} coverage</span>
            </div>
          )}
          <pre className="answer-box">{draft?.answer || "Generate a support draft to see its evidence decision."}</pre>
          {draft && (
            <div className="evidence-grid">
              <div>
                <h3>Evidence</h3>
                {draft.citations.length === 0 && <div className="empty-state">No approved source attached.</div>}
                {draft.citations.map((citation) => (
                  <article className="citation-card" key={citation.chunkId}>
                    <div>
                      <strong>{citation.title}</strong>
                      <span>{Math.round(citation.score * 100)}% relevance</span>
                    </div>
                    <p>{citation.excerpt}</p>
                  </article>
                ))}
              </div>
              <div>
                <h3>Operator gate</h3>
                <ul className="checklist">
                  {[...draft.evidence.reasons, ...draft.evidence.operatorChecklist].map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Evaluation</h2>
              <span>golden-set regression</span>
            </div>
          </div>
          {evaluation ? (
            <div className="eval-grid">
              <div>
                <strong>{Math.round(evaluation.retrievalHitRate * 100)}%</strong>
                <span>retrieval hit</span>
              </div>
              <div>
                <strong>{Math.round(evaluation.answerScore * 100)}%</strong>
                <span>answer score</span>
              </div>
              <div>
                <strong>{evaluation.latencyMs}ms</strong>
                <span>suite latency</span>
              </div>
            </div>
          ) : (
            <div className="empty-state">No evaluation run.</div>
          )}
        </section>
      </section>

      <section className="lower-grid">
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Knowledge</h2>
              <span>indexed documents</span>
            </div>
            <FileSearch size={18} />
          </div>
          <div className="list">
            {documents.map((doc) => (
              <div key={doc.id} className="list-row">
                <strong>{doc.title}</strong>
                <span>{doc.tags.join(" / ")}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Review Queue</h2>
              <span>guardrail + escalation</span>
            </div>
          </div>
          <div className="list">
            {reviews.length === 0 && <div className="empty-state">Queue clear.</div>}
            {reviews.map((item) => (
              <div key={item.id} className="list-row">
                <strong>{item.reason}</strong>
                <span>{item.status} / {new Date(item.createdAt).toLocaleTimeString()}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Recent Traces</h2>
              <span>latency / tokens / cost</span>
            </div>
          </div>
          <div className="trace-table">
            {traces.slice(0, 6).map((trace) => (
              <div key={trace.id} className="trace-row">
                <span>{trace.verdict}</span>
                <strong>{trace.latencyMs}ms</strong>
                <span>{trace.inputTokens + trace.outputTokens} tok</span>
                <span>${trace.estimatedCostUsd.toFixed(5)}</span>
              </div>
            ))}
            {traces.length === 0 && <div className="empty-state">No traces yet.</div>}
          </div>
        </section>
      </section>
    </main>
  );
}
