import { nanoid } from "nanoid";
import { estimateTokens } from "./embedding.js";
import { assessEvidence } from "./evidenceGate.js";
import { evaluateInput } from "./guardrails.js";
import type { ChatAnswer, GoldenCase, ReviewItem, RetrievalHit, SupportDraft, WorkflowTrace } from "./types.js";
import { VectorStore } from "./vectorStore.js";

const seedDocuments = [
  {
    title: "Refund and escalation policy",
    tags: ["billing", "refund", "support"],
    body: `Refund requests under 7 days can be handled by frontline support when payment status is captured and the account has no abuse signal.

Refund requests over 7 days, chargeback mentions, legal claims, or high-value enterprise invoices must be escalated to human review before a customer-facing reply.

Support answers must cite the policy source, avoid promising a refund before eligibility is checked, and create an audit ticket when the case is escalated.`
  },
  {
    title: "Streaming AI assistant operations",
    tags: ["ai", "sse", "operations"],
    body: `The support assistant streams answers through Server-Sent Events. The first event contains retrieval metadata, token events carry partial answer text, and the final event contains trace id, cost estimate, and guardrail verdict.

When the model provider is unavailable, the deterministic fallback composes a grounded answer from retrieved chunks. Fallback mode must still record latency, token estimate, citations, and review status.`
  },
  {
    title: "Knowledge base ingestion checklist",
    tags: ["rag", "ingestion", "embedding"],
    body: `Knowledge documents are normalized, split into overlapping chunks, embedded, and indexed for cosine retrieval. Each answer must include citations with chunk identifiers.

Documents containing secrets, private keys, raw customer credentials, or bypass links are rejected before indexing. New knowledge changes should be covered by a golden-set regression case.`
  },
  {
    title: "Workflow observability standard",
    tags: ["llmops", "metrics", "evaluation"],
    body: `Every AI workflow run records input tokens, output tokens, estimated cost, latency, retrieved chunk ids, verdict, and review outcome.

The weekly quality report tracks answer accuracy, retrieval hit rate, blocked prompt-injection attempts, average latency, and manual-review backlog. Quality drift triggers prompt review and data refresh.`
  }
];

const goldenCases: GoldenCase[] = [
  {
    id: "refund-escalation",
    question: "A customer asks for a refund after 12 days and says they may file a chargeback. What should support do?",
    expectedChunkTitle: "Refund and escalation policy",
    mustMention: ["human review", "escalat", "ticket"]
  },
  {
    id: "sse-trace",
    question: "What does the streaming endpoint return at the end of an AI answer?",
    expectedChunkTitle: "Streaming AI assistant operations",
    mustMention: ["trace", "cost", "guardrail"]
  },
  {
    id: "rag-ingestion",
    question: "How should new knowledge documents be prepared before retrieval?",
    expectedChunkTitle: "Knowledge base ingestion checklist",
    mustMention: ["chunk", "embed", "citation"]
  }
];

function composeAnswer(question: string, hits: RetrievalHit[], needsReview: boolean): string {
  if (hits.length === 0 || hits[0].score < 0.12) {
    return "I do not have enough grounded knowledge to answer safely. Please route this case to a human reviewer and attach the customer context.";
  }

  const context = hits
    .slice(0, 2)
    .map((hit) => `From ${hit.title}: ${hit.content}`)
    .join("\n");

  const reviewLine = needsReview
    ? "This case also requires human review before the customer-facing response is sent."
    : "This response can be sent after normal operator review.";

  return `Grounded answer for: ${question}\n\n${context}\n\nRecommended action: cite the policy, keep the response bounded to known facts, and create an audit ticket if escalation criteria are met. ${reviewLine}`;
}

function priceEstimate(inputTokens: number, outputTokens: number): number {
  return Number(((inputTokens * 0.0000015 + outputTokens * 0.000002) / 1).toFixed(6));
}

function buildToolResult(name: string, args: Record<string, unknown>) {
  if (name === "lookup_order") {
    return {
      tool: name,
      orderId: String(args.orderId ?? "demo-order"),
      status: "captured",
      riskFlags: [],
      amountUsd: 49
    };
  }
  if (name === "create_ticket") {
    return {
      tool: name,
      ticketId: `TCK-${nanoid(6).toUpperCase()}`,
      status: "queued_for_human_review",
      priority: args.priority ?? "normal"
    };
  }
  return {
    tool: name,
    summary: "Policy summary generated from approved knowledge chunks.",
    sections: ["eligibility", "risk checks", "escalation"]
  };
}

export function buildWorkflowService() {
  const store = new VectorStore();
  const traces: WorkflowTrace[] = [];
  const reviews: ReviewItem[] = [];
  seedDocuments.forEach((document) => store.ingest(document));

  function recordTrace(question: string, answer: string, hits: RetrievalHit[], verdict: string, startedAt: number): WorkflowTrace {
    const inputTokens = estimateTokens(question);
    const outputTokens = estimateTokens(answer);
    const trace: WorkflowTrace = {
      id: nanoid(10),
      question,
      verdict,
      retrievedChunkIds: hits.map((hit) => hit.id),
      latencyMs: Date.now() - startedAt,
      inputTokens,
      outputTokens,
      estimatedCostUsd: priceEstimate(inputTokens, outputTokens),
      createdAt: new Date().toISOString()
    };
    traces.unshift(trace);
    return trace;
  }

  function enqueueReview(reason: string, payload: Record<string, unknown>, traceId?: string): ReviewItem {
    const item: ReviewItem = {
      id: nanoid(10),
      traceId,
      reason,
      status: "pending",
      payload,
      createdAt: new Date().toISOString()
    };
    reviews.unshift(item);
    return item;
  }

  return {
    health() {
      const pendingReviews = reviews.filter((item) => item.status === "pending").length;
      return {
        ok: true,
        service: "ragflow-support-console",
        documents: store.listDocuments().length,
        chunks: store.chunkCount(),
        traces: traces.length,
        pendingReviews,
        verdict: pendingReviews > 5 ? "review_backlog_attention" : "healthy"
      };
    },

    ingestDocument(input: { title: string; body: string; tags: string[] }) {
      const guardrail = evaluateInput(input.body);
      if (!guardrail.allowed || /private key|api key|token|password/i.test(input.body)) {
        enqueueReview("knowledge_ingestion_blocked", { title: input.title, reasons: guardrail.reasons });
        return { accepted: false, guardrail };
      }
      const document = store.ingest(input);
      return { accepted: true, document, chunks: store.chunkCount() };
    },

    listDocuments() {
      return store.listDocuments();
    },

    search(query: string, topK = 4) {
      return { query, hits: store.search(query, topK) };
    },

    answer(question: string, customerId?: string): ChatAnswer {
      const startedAt = Date.now();
      const guardrail = evaluateInput(question);
      const hits = guardrail.allowed ? store.search(guardrail.sanitizedInput, 4) : [];
      const answer = guardrail.allowed
        ? composeAnswer(guardrail.sanitizedInput, hits, guardrail.verdict === "needs_review")
        : "This request was blocked by guardrails and was not sent to the model provider.";
      const trace = recordTrace(question, answer, hits, guardrail.verdict, startedAt);

      if (guardrail.verdict !== "pass") {
        enqueueReview(guardrail.verdict, { question: guardrail.sanitizedInput, customerId, reasons: guardrail.reasons }, trace.id);
      }

      return {
        answer,
        citations: hits.slice(0, 2).map((hit) => ({
          title: hit.title,
          chunkId: hit.id,
          score: hit.score,
          excerpt: hit.content.length > 240 ? `${hit.content.slice(0, 237)}...` : hit.content
        })),
        guardrail,
        trace
      };
    },

    prepareSupportDraft(question: string, customerId?: string): SupportDraft {
      const response = this.answer(question, customerId);
      const evidence = assessEvidence(response);
      response.trace.evidenceConfidence = evidence.confidence;
      response.trace.evidenceDecision = evidence.decision;

      if (evidence.decision === "human_review_required" && response.guardrail.verdict === "pass") {
        enqueueReview(
          "evidence_gate_hold",
          {
            question: response.guardrail.sanitizedInput,
            confidence: evidence.confidence,
            threshold: evidence.threshold,
            citationIds: response.citations.map((citation) => citation.chunkId)
          },
          response.trace.id
        );
      }

      return { ...response, evidence };
    },

    async *streamAnswer(question: string) {
      const response = this.answer(question);
      yield { type: "metadata", payload: { citations: response.citations, guardrail: response.guardrail } };
      const tokens = response.answer.split(/(\s+)/).filter(Boolean);
      for (const token of tokens) {
        yield { type: "token", payload: { text: token } };
      }
      yield { type: "done", payload: { trace: response.trace } };
    },

    runTool(name: "lookup_order" | "create_ticket" | "summarize_policy", args: Record<string, unknown>) {
      const startedAt = Date.now();
      const result = buildToolResult(name, args);
      const answer = JSON.stringify(result);
      const trace = recordTrace(`tool:${name}`, answer, [], "tool_executed", startedAt);
      if (name === "create_ticket") {
        enqueueReview("tool_created_human_ticket", result, trace.id);
      }
      return { result, trace };
    },

    runEvaluation() {
      const startedAt = Date.now();
      const cases = goldenCases.map((item) => {
        const answer = this.answer(item.question);
        const topTitle = answer.citations[0]?.title ?? "";
        const retrievalHit = topTitle === item.expectedChunkTitle;
        const lowerAnswer = answer.answer.toLowerCase();
        const mentionScore = item.mustMention.filter((term) => lowerAnswer.includes(term.toLowerCase())).length / item.mustMention.length;
        return {
          id: item.id,
          retrievalHit,
          mentionScore: Number(mentionScore.toFixed(2)),
          traceId: answer.trace.id
        };
      });
      const retrievalHitRate = cases.filter((item) => item.retrievalHit).length / cases.length;
      const answerScore = cases.reduce((sum, item) => sum + item.mentionScore, 0) / cases.length;
      const roundedRetrievalHitRate = Number(retrievalHitRate.toFixed(2));
      const roundedAnswerScore = Number(answerScore.toFixed(2));
      return {
        suite: "support-rag-golden-set",
        cases,
        retrievalHitRate: roundedRetrievalHitRate,
        answerScore: roundedAnswerScore,
        latencyMs: Date.now() - startedAt,
        passed: roundedRetrievalHitRate >= 0.67 && roundedAnswerScore >= 0.6
      };
    },

    listTraces() {
      return traces.slice(0, 50);
    },

    listReviews() {
      return reviews.slice(0, 50);
    },

    approveReview(id: string) {
      const review = reviews.find((item) => item.id === id);
      if (!review) {
        return undefined;
      }
      review.status = "approved";
      return review;
    }
  };
}
