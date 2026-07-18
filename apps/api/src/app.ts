import cors from "@fastify/cors";
import Fastify from "fastify";
import { z } from "zod";
import { buildWorkflowService } from "./lib/workflow.js";

const ingestSchema = z.object({
  title: z.string().min(2),
  body: z.string().min(20),
  tags: z.array(z.string()).default([])
});

const searchSchema = z.object({
  query: z.string().min(2),
  topK: z.number().int().min(1).max(8).default(4)
});

const chatSchema = z.object({
  question: z.string().min(2),
  customerId: z.string().optional()
});

const toolSchema = z.object({
  name: z.enum(["lookup_order", "create_ticket", "summarize_policy"]),
  arguments: z.record(z.string(), z.unknown()).default({})
});

export function buildApp() {
  const app = Fastify({ logger: true });
  const workflow = buildWorkflowService();

  app.register(cors, { origin: true });

  app.get("/health", async () => workflow.health());

  app.get("/api/docs", async () => workflow.listDocuments());

  app.post("/api/ingest", async (request, reply) => {
    const parsed = ingestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "invalid_ingest_payload", issues: parsed.error.issues });
    }
    return workflow.ingestDocument(parsed.data);
  });

  app.post("/api/search", async (request, reply) => {
    const parsed = searchSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "invalid_search_payload", issues: parsed.error.issues });
    }
    return workflow.search(parsed.data.query, parsed.data.topK);
  });

  app.post("/api/chat", async (request, reply) => {
    const parsed = chatSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "invalid_chat_payload", issues: parsed.error.issues });
    }
    return workflow.answer(parsed.data.question, parsed.data.customerId);
  });

  app.post("/api/support/draft", async (request, reply) => {
    const parsed = chatSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "invalid_support_draft_payload", issues: parsed.error.issues });
    }
    return workflow.prepareSupportDraft(parsed.data.question, parsed.data.customerId);
  });

  app.get("/api/chat/stream", async (request, reply) => {
    const query = z.object({ question: z.string().min(2) }).safeParse(request.query);
    if (!query.success) {
      return reply.code(400).send({ error: "missing_question" });
    }

    reply.raw.writeHead(200, {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive"
    });

    for await (const event of workflow.streamAnswer(query.data.question)) {
      reply.raw.write(`event: ${event.type}\n`);
      reply.raw.write(`data: ${JSON.stringify(event.payload)}\n\n`);
    }

    reply.raw.end();
  });

  app.post("/api/tools/run", async (request, reply) => {
    const parsed = toolSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "invalid_tool_payload", issues: parsed.error.issues });
    }
    return workflow.runTool(parsed.data.name, parsed.data.arguments);
  });

  app.post("/api/evals/run", async () => workflow.runEvaluation());

  app.get("/api/traces", async () => workflow.listTraces());

  app.get("/api/reviews", async () => workflow.listReviews());

  app.post("/api/reviews/:id/approve", async (request, reply) => {
    const params = z.object({ id: z.string().min(1) }).safeParse(request.params);
    if (!params.success) {
      return reply.code(400).send({ error: "missing_review_id" });
    }
    const approved = workflow.approveReview(params.data.id);
    if (!approved) {
      return reply.code(404).send({ error: "review_not_found" });
    }
    return approved;
  });

  return app;
}
