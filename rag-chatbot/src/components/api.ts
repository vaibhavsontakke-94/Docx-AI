import type { ChatMessageRecord, ChatSession, DocumentRecord, SourceCitation } from "@/lib/types";

export type { ChatMessageRecord, ChatSession, DocumentRecord, SourceCitation };

export interface Identity {
  ownerUid: string;
  displayName: string;
  email: string | null;
}

export const GUEST_OWNER_UID = "default-user";
export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;

export const IDENTITY_STORAGE_KEY = "docx-ai-identity";
export const THEME_STORAGE_KEY = "docx-ai-theme";

export function ownerHeaders(ownerUid: string): Record<string, string> {
  return { "x-owner-uid": ownerUid };
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T>(
  path: string,
  ownerUid: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  Object.entries(ownerHeaders(ownerUid)).forEach(([key, value]) => headers.set(key, value));
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(path, { ...init, headers, cache: "no-store" });
  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }

  if (!res.ok) {
    const message =
      parsed && typeof parsed === "object" && "error" in parsed
        ? String((parsed as { error: unknown }).error)
        : `Request failed (${res.status})`;
    throw new ApiError(message, res.status);
  }

  return parsed as T;
}

export interface ChatStreamMeta {
  sessionId: string;
  title: string | null;
  userMessageId: string;
  userMessageCreatedAt: string;
  sources: SourceCitation[];
}

export interface ChatStreamCallbacks {
  onMeta: (meta: ChatStreamMeta) => void;
  onDelta: (content: string) => void;
  onDone: (payload: { sessionId: string; sources: SourceCitation[]; error: string | null }) => void;
  onError: (message: string) => void;
}

export async function streamChat(
  payload: {
    query: string;
    ownerUid: string;
    sessionId: string | null;
    documentId?: string | null;
    history?: Array<{ role: "user" | "assistant"; content: string }>;
  },
  callbacks: ChatStreamCallbacks
): Promise<void> {
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...ownerHeaders(payload.ownerUid),
    },
    body: JSON.stringify({
      query: payload.query,
      ownerUid: payload.ownerUid,
      sessionId: payload.sessionId,
      documentId: payload.documentId ?? null,
      history: payload.history ?? [],
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    let message = `Chat request failed (${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) message = data.error;
    } catch {
      // keep status message
    }
    throw new ApiError(message, res.status);
  }

  if (!res.body) throw new ApiError("No response stream from /api/chat", 500);

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const handleBlock = (block: string) => {
    const lines = block.split("\n");
    let event = "message";
    const dataLines: string[] = [];
    for (const line of lines) {
      if (line.startsWith("event: ")) event = line.slice(7).trim();
      else if (line.startsWith("data: ")) dataLines.push(line.slice(6));
    }
    if (dataLines.length === 0) return;
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(dataLines.join("\n")) as Record<string, unknown>;
    } catch {
      return;
    }

    if (event === "meta") {
      callbacks.onMeta(data as unknown as ChatStreamMeta);
    } else if (event === "delta") {
      if (typeof data.content === "string") callbacks.onDelta(data.content);
    } else if (event === "done") {
      callbacks.onDone({
        sessionId: String(data.sessionId || ""),
        sources: Array.isArray(data.sources) ? (data.sources as SourceCitation[]) : [],
        error: typeof data.error === "string" ? data.error : null,
      });
    } else if (event === "error") {
      callbacks.onError(String(data.error || "Streaming failed"));
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";
    for (const block of blocks) {
      if (block.trim()) handleBlock(block);
    }
  }
  if (buffer.trim()) handleBlock(buffer);
}
