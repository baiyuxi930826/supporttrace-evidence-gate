export type SupportDocument = {
  id: string;
  title: string;
  body: string;
  tags: string[];
  createdAt: string;
};

export type DocumentChunk = {
  id: string;
  documentId: string;
  title: string;
  content: string;
  tags: string[];
  ordinal: number;
  embedding: number[];
};

export type RetrievalHit = Omit<DocumentChunk, "embedding"> & {
  score: number;
};

export type GuardrailResult = {
  allowed: boolean;
  verdict: "pass" | "blocked" | "needs_review";
  reasons: string[];
  sanitizedInput: string;
};

export type WorkflowTrace = {
  id: string;
  question: string;
  verdict: string;
  retrievedChunkIds: string[];
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  evidenceConfidence?: number;
  evidenceDecision?: EvidenceDecision;
  createdAt: string;
};

export type ReviewItem = {
  id: string;
  traceId?: string;
  reason: string;
  status: "pending" | "approved";
  payload: Record<string, unknown>;
  createdAt: string;
};

export type GoldenCase = {
  id: string;
  question: string;
  expectedChunkTitle: string;
  mustMention: string[];
};

export type ChatAnswer = {
  answer: string;
  citations: Array<{ title: string; chunkId: string; score: number; excerpt: string }>;
  guardrail: GuardrailResult;
  trace: WorkflowTrace;
};

export type EvidenceDecision = "ready_to_send" | "human_review_required" | "blocked";

export type EvidenceAssessment = {
  confidence: number;
  coverage: "strong" | "insufficient";
  decision: EvidenceDecision;
  threshold: number;
  reasons: string[];
  operatorChecklist: string[];
};

export type SupportDraft = ChatAnswer & {
  evidence: EvidenceAssessment;
};
