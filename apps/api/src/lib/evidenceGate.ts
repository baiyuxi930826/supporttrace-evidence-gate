import type { ChatAnswer, EvidenceAssessment } from "./types.js";

export const EVIDENCE_SEND_THRESHOLD = 0.4;

export function assessEvidence(answer: ChatAnswer): EvidenceAssessment {
  const confidence = Number((answer.citations[0]?.score ?? 0).toFixed(3));
  const reasons: string[] = [];

  if (!answer.guardrail.allowed) {
    reasons.push("The input guardrail blocked this request before it reached an answer provider.");
    return {
      confidence,
      coverage: "insufficient",
      decision: "blocked",
      threshold: EVIDENCE_SEND_THRESHOLD,
      reasons,
      operatorChecklist: [
        "Do not send this draft.",
        "Remove unsafe instructions or secret-seeking content.",
        "Escalate repeated malicious requests to the security queue."
      ]
    };
  }

  if (answer.guardrail.verdict === "needs_review") {
    reasons.push("A policy-sensitive or personal-data signal requires human approval.");
  }

  if (answer.citations.length === 0) {
    reasons.push("No approved knowledge source supports this draft.");
  } else if (confidence < EVIDENCE_SEND_THRESHOLD) {
    reasons.push(
      `Top citation relevance ${Math.round(confidence * 100)}% is below the ${Math.round(EVIDENCE_SEND_THRESHOLD * 100)}% send threshold.`
    );
  }

  const decision =
    reasons.length > 0 ? "human_review_required" : "ready_to_send";

  return {
    confidence,
    coverage: confidence >= EVIDENCE_SEND_THRESHOLD ? "strong" : "insufficient",
    decision,
    threshold: EVIDENCE_SEND_THRESHOLD,
    reasons:
      reasons.length > 0
        ? reasons
        : ["The highest-ranked approved source meets the evidence threshold."],
    operatorChecklist:
      decision === "ready_to_send"
        ? [
            "Confirm customer-specific facts.",
            "Keep the cited source attached to the response.",
            "Send through the approved support channel."
          ]
        : [
            "Read the cited excerpts before approving.",
            "Verify customer-specific facts and policy eligibility.",
            "Approve, edit, or escalate before any customer-facing send."
          ]
  };
}
