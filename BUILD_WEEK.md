# OpenAI Build Week Evidence

## Eligibility boundary

This repository started as a private portfolio project before OpenAI Build Week. The original commit is:

- Commit: `fdc91774e2b9f6aae865f5ba732eb1930c202fec`
- Authored: 2026-07-07 01:40:25 +08:00
- Original scope: deterministic RAG retrieval, streaming answers, tools, guardrails, traces, review queue, and golden-set evaluation

The hackathon submission should claim only the change set below, developed on 2026-07-18.

## Build Week change set

**Evidence-Gated Support Drafts** adds a complete operator workflow for deciding whether a drafted support response is safe to send:

- `POST /api/support/draft` returns an answer, exact source excerpts, a transparent citation-confidence heuristic, and a send decision.
- The evidence gate has three explicit outcomes: `ready_to_send`, `human_review_required`, and `blocked`.
- Low-confidence answers are held in the human review queue instead of silently presenting unrelated retrieval as fact.
- Policy-sensitive and personal-data signals retain the existing human-review requirement even when retrieval confidence is high.
- Prompt-injection requests remain blocked before retrieval or answer generation.
- The React dashboard exposes the decision, confidence, citations, reasons, and operator checklist in one judge-visible flow.
- Automated tests cover all three decision states.

The 0.40 relevance threshold is a deterministic demo policy, not a calibrated probability or production SLA. A production team would tune it with labeled support traffic and false-release/false-hold costs.

## How Codex and GPT-5.6 were used

Codex with GPT-5.6 (`gpt-5.6-sol`) was used during the submission period to:

- inspect the pre-existing repository and establish the eligible-change boundary;
- design the evidence decision state machine and operator-facing response contract;
- implement the API, evidence assessment, trace metadata, review routing, and dashboard;
- add regression tests for supported, unsupported, and malicious questions;
- run build, test, HTTP, and secret-scan verification;
- write reproducible installation, testing, and demo documentation.

Devpost `/feedback` session ID:

`019f734e-0c95-78a1-85c7-227b9d9a4ba9`

The feature itself intentionally runs without an OpenAI API key. GPT-5.6 was the development and review partner through Codex; this document does not claim that GPT-5.6 performs the deterministic runtime retrieval or confidence calculation.

## Human decisions

The human direction selected this existing project for a distinct Work & Productivity submission and required a public-safe, keyless, judge-testable Build Week increment. Codex proposed and implemented the detailed evidence-gate design. Any production deployment would still require human calibration of the confidence threshold, policy categories, and approval authority.

## Reproduce the result

```powershell
npm ci
npm test
npm run build
```

Expected result: 8 tests pass and both API and web packages build.

For the interactive three-state demo, follow [`docs/build-week-demo.md`](docs/build-week-demo.md).

## Security and privacy boundary

- No API key is required for the demo or tests.
- `.env`, `.env.local`, runtime logs, build output, and test artifacts are ignored.
- Seed documents and customer identifiers are synthetic.
- The public materials must not include local session JSONL, browser cookies, API tokens, or private job-search artifacts.
