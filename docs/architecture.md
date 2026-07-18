# Architecture

```mermaid
flowchart LR
  A["Support operator"] --> B["React console"]
  B --> C["Fastify API"]
  C --> D["Guardrails"]
  D --> E["RAG workflow"]
  E --> F["Chunk store / pgvector-ready schema"]
  E --> G["Model provider interface"]
  E --> H["Tool router"]
  C --> I["Trace collector"]
  C --> J["Review queue"]
  C --> K["Golden-set evaluator"]
```

## Workflow

1. Documents are chunked with stable overlap and embedded with a deterministic local embedding function.
2. Search uses cosine similarity over normalized vectors.
3. Guardrails block prompt-injection patterns and route risky cases into review.
4. The answer composer only uses retrieved chunks, adds citations, and escalates when confidence is low.
5. The API records latency, estimated tokens, estimated cost, retrieved chunk IDs, and verdict.
6. Golden-set evaluation reruns representative questions and reports retrieval hit rate plus answer accuracy.

## Production Boundary

The included schema and compose file are ready for Postgres + pgvector and Redis. The current implementation deliberately keeps persistence in memory so reviewers can run it without credentials or local database setup. Swapping the store is isolated behind `VectorStore`.
