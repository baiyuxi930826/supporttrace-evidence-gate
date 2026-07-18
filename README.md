# SupportTrace Evidence Gate

A production-shaped customer-support RAG console with a Build Week Evidence Gate. It demonstrates a full-stack delivery loop: React dashboard, Fastify API, document ingestion, deterministic embeddings, vector retrieval, evidence-gated drafts, SSE streaming, function tools, guardrails, HITL review, workflow traces, golden-set evaluation, Docker, and CI.

## OpenAI Build Week Addition

The original portfolio project predates the hackathon period. The Build Week work adds an **Evidence-Gated Support Draft** flow that turns a retrieved answer into an explicit operator decision:

1. Generate a draft only from approved knowledge chunks.
2. Attach the exact source excerpts used by the deterministic answer composer.
3. Calculate a transparent citation-relevance confidence score.
4. Mark the draft `ready_to_send`, `human_review_required`, or `blocked`.
5. Put low-confidence, policy-sensitive, and unsafe cases into the appropriate review path.

This path is keyless and reproducible. It does not claim that the deterministic demo confidence is a calibrated probability. See [`BUILD_WEEK.md`](BUILD_WEEK.md) for the eligible change boundary and Codex evidence, and [`docs/build-week-demo.md`](docs/build-week-demo.md) for the judge walkthrough.

## Why This Project Exists

The target role asks for business system delivery plus AI workflow implementation. This repo packages those requirements into a reviewable B-side support console:

| Job requirement | Implementation evidence |
| --- | --- |
| Full-stack web app | `apps/web` React dashboard + `apps/api` Fastify API |
| RAG workflow | document chunking -> embeddings -> vector retrieval -> answer synthesis |
| LLM API patterns | streaming SSE endpoint, provider interface, structured tool calls |
| Function calling | `lookup_order`, `create_ticket`, `summarize_policy` tool router |
| Prompt engineering | business prompt template with citation, refusal, and escalation policy |
| Data and infra | Docker Compose with Postgres/pgvector and Redis services |
| Observability | traces, latency, token/cost estimate, health verdicts |
| Guardrails/HITL | prompt-injection checks, PII redaction hints, review queue |
| Evaluation | golden-set regression runner with retrieval hit rate and answer score |

The default model provider is deterministic, so the app, tests, and CI run without a private LLM key. A real OpenAI-compatible provider can be wired behind the provider interface in `apps/api/src/lib/workflow.ts`.

## Quick Start

```powershell
npm ci
npm test
npm run build
npm run dev
```

In another terminal:

```powershell
npm run dev:web
```

Open `http://localhost:5173`. The API runs at `http://localhost:8787`.

Supported for local review: Windows, macOS, and Linux with Node.js 20 or newer. Docker is optional.

## API Highlights

```http
GET  /health
GET  /api/docs
POST /api/ingest
POST /api/search
POST /api/chat
POST /api/support/draft
GET  /api/chat/stream?question=...
POST /api/tools/run
POST /api/evals/run
GET  /api/traces
GET  /api/reviews
POST /api/reviews/:id/approve
```

## Docker

```powershell
docker compose up --build
```

The code path uses an in-process vector store for deterministic local review. The compose file includes Postgres with pgvector and Redis to show the production deployment boundary and make it easy to replace the memory store with SQL-backed persistence.

## Verification

```powershell
npm test
npm run build
```

CI runs the same commands in `.github/workflows/ci.yml`. The automated suite covers retrieval, guardrails, evaluation, evidence release, low-confidence hold, and prompt-injection blocking.

## Repo Structure

```text
apps/api/   Fastify API, RAG pipeline, guardrails, tools, tests
apps/web/   React dashboard for traces, evaluation, review, and streaming chat
docs/       Architecture, data model, and role-fit notes
```
