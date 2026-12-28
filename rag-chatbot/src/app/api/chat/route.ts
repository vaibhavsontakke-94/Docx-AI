import { z } from "zod";
import { errorResponse, getErrorMessage, readJsonBody } from "@/lib/http";
import { isGroqConfigured, streamChatResponse } from "@/lib/llm/groq";
import { createEmbedding } from "@/lib/rag/embeddings";
import { resolveOwnerUid } from "@/lib/owner";
import { isSupabaseConfigured, supabaseServer } from "@/lib/supabase/server";
import type { SourceCitation } from "@/lib/types";

export const maxDuration = 60;

const chatSchema = z.object({
  query: z.string().trim().min(1).max(8000),
  documentId: z.string().uuid().optional().nullable(),
  sessionId: z.string().uuid().optional().nullable(),
  ownerUid: z.string().optional(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string(),
      })
    )
    .optional(),
});

function sse(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

const STOP_WORDS = new Set([
  "the", "and", "for", "what", "which", "who", "when", "where", "why", "how",
  "with", "from", "that", "this", "about", "does", "did", "are", "was", "were",
  "have", "has", "can", "could", "would", "should", "your", "their", "there",
  "please", "tell", "give", "explain", "summarize", "document", "documents",
]);

function keywordScore(query: string, content: string): number {
  const terms = Array.from(
    new Set(
      query
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((word) => word.length >= 3 && !STOP_WORDS.has(word))
    )
  );
  if (terms.length === 0) return 0;
  const haystack = content.toLowerCase();
  const hits = terms.filter((term) => haystack.includes(term)).length;
  return hits / terms.length;
}

export async function POST(req: Request) {
  try {
    if (!isSupabaseConfigured) {
      return errorResponse("Supabase is not configured", 503);
    }
    if (!isGroqConfigured) {
      return errorResponse("GROQ_API_KEY is not configured", 503);
    }

    const body = await readJsonBody(req);
    const parsed = chatSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse("A non-empty query is required", 400);
    }

    const { query, documentId, sessionId, history } = parsed.data;
    const ownerUid = resolveOwnerUid(req, parsed.data);

    if (documentId) {
      const { data: doc, error: docError } = await supabaseServer
        .from("documents")
        .select("id, owner_uid")
        .eq("id", documentId)
        .eq("owner_uid", ownerUid)
        .single();

      if (docError || !doc) {
        return errorResponse("Forbidden: Document not found or access denied", 403);
      }
    }

    let activeSessionId: string | null = sessionId ?? null;
    let sessionTitle: string | null = null;

    if (activeSessionId) {
      const { data: session, error: sessionError } = await supabaseServer
        .from("chat_sessions")
        .select("id, title")
        .eq("id", activeSessionId)
        .eq("owner_uid", ownerUid)
        .single();

      if (sessionError || !session) {
        return errorResponse("Forbidden: Session not found or access denied", 403);
      }
      sessionTitle = session.title;
    } else {
      const { data: newSession, error: createError } = await supabaseServer
        .from("chat_sessions")
        .insert([
          {
            owner_uid: ownerUid,
            title: query.slice(0, 60),
          },
        ])
        .select("id, title")
        .single();

      if (createError || !newSession) {
        return errorResponse(`Failed to create chat session: ${createError?.message}`, 500);
      }
      activeSessionId = newSession.id;
      sessionTitle = newSession.title;
    }

    const { data: userMessage, error: userMessageError } = await supabaseServer
      .from("chat_messages")
      .insert([
        {
          session_id: activeSessionId,
          role: "user",
          content: query,
          sources: [],
        },
      ])
      .select("id, created_at")
      .single();

    if (userMessageError || !userMessage) {
      return errorResponse(`Failed to save message: ${userMessageError?.message}`, 500);
    }

    const encoder = new TextEncoder();

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let closed = false;
        const push = (event: string, data: unknown) => {
          if (!closed) controller.enqueue(encoder.encode(sse(event, data)));
        };

        try {
          const queryEmbedding = await createEmbedding(query);

          const { data: matches, error: matchError } = await supabaseServer.rpc(
            "match_document_chunks",
            {
              p_query_embedding: queryEmbedding,
              p_match_count: 10,
              p_document_id: documentId ?? null,
              p_owner_uid: ownerUid,
            }
          );

          if (matchError) {
            throw new Error(`Vector search failed: ${matchError.message}`);
          }

          const candidates = new Map<string, SourceCitation>();
          for (const match of (matches || []) as Array<Record<string, unknown>>) {
            candidates.set(String(match.id), {
              id: String(match.id),
              documentId: String(match.document_id),
              filename: String(match.filename || "Document"),
              content: String(match.content || ""),
              similarity: Number(match.similarity || 0),
              position: match.position == null ? null : Number(match.position),
            });
          }

          const { data: readyDocs } = await supabaseServer
            .from("documents")
            .select("id, filename")
            .eq("owner_uid", ownerUid)
            .eq("status", "ready")
            .limit(10);

          const scopedDocIds = documentId
            ? [documentId]
            : (readyDocs || []).map((doc) => doc.id);

          if (scopedDocIds.length > 0) {
            const { data: extraChunks } = await supabaseServer
              .from("document_chunks")
              .select("id, document_id, content, position")
              .in("document_id", scopedDocIds)
              .limit(40);

            const filenameById = new Map((readyDocs || []).map((doc) => [doc.id, doc.filename]));
            for (const chunk of extraChunks || []) {
              if (candidates.has(chunk.id)) continue;
              candidates.set(chunk.id, {
                id: chunk.id,
                documentId: chunk.document_id,
                filename: filenameById.get(chunk.document_id) || "Document",
                content: chunk.content,
                similarity: 0,
                position: chunk.position ?? null,
              });
            }
          }

          // Keyword enrichment: search chunks in all ready docs that contain significant query words
          const keywords = (query || "")
            .toLowerCase()
            .match(/\b[a-z]{4,}\b/g) || [];
          if (keywords.length > 0) {
            const keywordClauses = keywords.slice(0, 5).map((kw) =>
              `.content.ilike.%${kw}%`
            );
            const { data: keywordChunks } = await supabaseServer
              .from("document_chunks")
              .select("id, document_id, content, position")
              .or(keywordClauses.join(","))
              .limit(40);

            const keywordFilenameById = new Map((readyDocs || []).map((doc) => [doc.id, doc.filename]));
            for (const chunk of keywordChunks || []) {
              if (candidates.has(chunk.id)) continue;
              candidates.set(chunk.id, {
                id: chunk.id,
                documentId: chunk.document_id,
                filename: keywordFilenameById.get(chunk.document_id) || "Document",
                content: chunk.content,
                similarity: 0,
                position: chunk.position ?? null,
              });
            }
          }

          const ranked = Array.from(candidates.values())
            .map((source) => ({
              ...source,
              similarity: Math.min(
                1,
                Math.max(0, source.similarity) + keywordScore(query, source.content) * 0.6
              ),
            }))
            .sort((a, b) => b.similarity - a.similarity)
            .slice(0, 5);

          const relevantSources = ranked.filter(
            (source) => source.similarity >= 0.12 || keywordScore(query, source.content) > 0
          );
          const sources: SourceCitation[] = relevantSources;

          push("meta", {
            sessionId: activeSessionId,
            title: sessionTitle,
            userMessageId: userMessage.id,
            userMessageCreatedAt: userMessage.created_at,
            sources,
          });

          const context = sources
            .map((source) => `[${source.filename}, chunk ${source.position ?? 1}]\n${source.content}`)
            .join("\n\n");

          const previousMessages = history
            ? history.slice(-8).map((msg) => ({ role: msg.role, content: msg.content }))
            : [];

          const messages = [
            {
              role: "system" as const,
              content:
                "You are docx AI, a helpful assistant. Respond in clean, professional plain text." +
                " Do not use Markdown formatting (no `**`, `*`, `#`, or backticks)." +
                " Use clear paragraph breaks, proper capitalization, and plain dashes (-) or numbers (1.) for lists when needed." +
                " Provide direct answers without parenthetical option labels like (option 4)." +
                " When the Document Context contains information relevant to the question, answer from it and " +
                "cite factual statements as '[filename, chunk X]' where X is the chunk position. " +
                "Do not invent document facts. When the Document Context is empty or does not cover the question " +
                "(such as general knowledge, writing, coding, math, or casual chat), answer normally from your own " +
                "knowledge without refusing and without document citations. Be concise and direct.",
            },
            ...previousMessages,
            {
              role: "user" as const,
              content: context
                ? `Document Context:\n${context}\n\nQuestion: ${query}`
                : `Question: ${query}`,
            },
          ];

          let answer = "";

          await streamChatResponse(
            messages,
            (token) => {
              answer += token;
              push("delta", { content: token });
            },
            () => undefined,
            (error) => {
              throw error;
            }
          );

          const { data: assistantMessage, error: assistantError } = await supabaseServer
            .from("chat_messages")
            .insert([
              {
                session_id: activeSessionId,
                role: "assistant",
                content: answer || "No response generated.",
                sources,
              },
            ])
            .select("id, created_at")
            .single();

          await supabaseServer
            .from("chat_sessions")
            .update({ updated_at: new Date().toISOString() })
            .eq("id", activeSessionId)
            .eq("owner_uid", ownerUid);

          push("done", {
            sessionId: activeSessionId,
            assistantMessageId: assistantMessage?.id,
            assistantMessageCreatedAt: assistantMessage?.created_at,
            sources,
            error: assistantError?.message ?? null,
          });
        } catch (error: unknown) {
          push("error", { error: getErrorMessage(error) });
        } finally {
          closed = true;
          controller.close();
        }
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error: unknown) {
    return errorResponse(getErrorMessage(error), 500);
  }
}
