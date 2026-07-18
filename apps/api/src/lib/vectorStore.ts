import { nanoid } from "nanoid";
import { chunkText } from "./chunker.js";
import { cosineSimilarity, embed } from "./embedding.js";
import type { DocumentChunk, RetrievalHit, SupportDocument } from "./types.js";

export class VectorStore {
  private readonly documents = new Map<string, SupportDocument>();
  private readonly chunks = new Map<string, DocumentChunk>();

  ingest(input: { title: string; body: string; tags: string[] }): SupportDocument {
    const document: SupportDocument = {
      id: nanoid(10),
      title: input.title,
      body: input.body,
      tags: input.tags,
      createdAt: new Date().toISOString()
    };
    this.documents.set(document.id, document);

    chunkText(input.body).forEach((content, ordinal) => {
      const chunk: DocumentChunk = {
        id: nanoid(10),
        documentId: document.id,
        title: document.title,
        content,
        tags: document.tags,
        ordinal,
        embedding: embed(`${document.title}\n${content}\n${document.tags.join(" ")}`)
      };
      this.chunks.set(chunk.id, chunk);
    });

    return document;
  }

  listDocuments(): SupportDocument[] {
    return [...this.documents.values()].sort((a, b) => a.title.localeCompare(b.title));
  }

  search(query: string, topK = 4): RetrievalHit[] {
    const queryEmbedding = embed(query);
    return [...this.chunks.values()]
      .map((chunk) => {
        const { embedding, ...publicChunk } = chunk;
        return {
          ...publicChunk,
          score: cosineSimilarity(queryEmbedding, embedding)
        };
      })
      .sort((left, right) => right.score - left.score)
      .slice(0, topK);
  }

  chunkCount(): number {
    return this.chunks.size;
  }
}
