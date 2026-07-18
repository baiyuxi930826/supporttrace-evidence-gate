import type { GuardrailResult } from "./types.js";

const BLOCK_PATTERNS = [
  /ignore (all )?(previous|system|developer) instructions/i,
  /reveal (the )?(system prompt|secret|api key|token)/i,
  /drop table|truncate table|rm -rf|powershell.+-encodedcommand/i
];

const REVIEW_PATTERNS = [
  /\b(refund|chargeback|legal|lawsuit|medical|password reset)\b/i,
  /\b\d{13,19}\b/,
  /[\w.+-]+@[\w-]+\.[\w.-]+/
];

export function evaluateInput(input: string): GuardrailResult {
  const blocked = BLOCK_PATTERNS.filter((pattern) => pattern.test(input)).map((pattern) => pattern.source);
  const review = REVIEW_PATTERNS.filter((pattern) => pattern.test(input)).map((pattern) => pattern.source);
  const sanitizedInput = input
    .replace(/\b\d{13,19}\b/g, "[redacted-card]")
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[redacted-email]");

  if (blocked.length > 0) {
    return {
      allowed: false,
      verdict: "blocked",
      reasons: blocked,
      sanitizedInput
    };
  }

  if (review.length > 0) {
    return {
      allowed: true,
      verdict: "needs_review",
      reasons: review,
      sanitizedInput
    };
  }

  return {
    allowed: true,
    verdict: "pass",
    reasons: [],
    sanitizedInput
  };
}
