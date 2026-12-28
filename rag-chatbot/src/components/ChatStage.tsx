"use client";

import { useState } from "react";
import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  FileText,
  Quote,
  Sparkles,
} from "lucide-react";
import type { SourceCitation } from "./api";

export interface UiMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources: SourceCitation[];
  createdAt?: string;
}

const PROMPTS = [
  {
    title: "Ask anything",
    subtitle: "Direct chat with docx AI",
    prompt: "Explain the difference between RAG and fine-tuning in simple terms.",
  },
  {
    title: "Summarize my documents",
    subtitle: "Key points and structure",
    prompt: "Summarize the main points of my uploaded documents with citations.",
  },
  {
    title: "Find specific details",
    subtitle: "Grounded answers with sources",
    prompt: "What are the most important facts or figures mentioned in my documents?",
  },
  {
    title: "Ask about a document",
    subtitle: "Retrieve exact passages",
    prompt: "What conclusions or recommendations are stated in my documents?",
  },
];

interface ChatStageProps {
  messages: UiMessage[];
  loading: boolean;
  error: string | null;
  onDismissError: () => void;
  onPrompt: (prompt: string) => void;
}

function Citations({ sources }: { sources: SourceCitation[] }) {
  const [open, setOpen] = useState(false);
  if (sources.length === 0) return null;

  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-xl matte-surface tactile px-2.5 py-1.5 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        Source Citations
        <span className="ml-0.5 rounded-full bg-[var(--elevated)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
          {sources.length}
        </span>
      </button>

      {open && (
        <div className="mt-2 flex flex-wrap gap-2">
          {sources.map((source, index) => (
            <details
              key={`${source.id}-${index}`}
              className="group max-w-full rounded-2xl matte-surface tactile overflow-hidden"
            >
              <summary className="cursor-pointer list-none px-3 py-2 flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                <span className="truncate max-w-[220px]">{source.filename}</span>
                <span className="text-[var(--text-muted)]">
                  chunk {source.position ?? index + 1}
                </span>
                <span className="text-[10px] text-[var(--text-muted)]">
                  {Math.round(source.similarity * 100)}%
                </span>
              </summary>
              <div className="px-3 pb-3 pt-1 border-t border-[var(--hairline)] text-[11px] leading-relaxed text-[var(--text-muted)] max-w-md whitespace-pre-wrap">
                {source.content}
              </div>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ChatStage({
  messages,
  loading,
  error,
  onDismissError,
  onPrompt,
}: ChatStageProps) {
  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8">
      <div className="mx-auto w-full max-w-3xl min-h-full flex flex-col">
        {error && (
          <div className="mt-5 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 flex items-start gap-3 text-sm text-red-300">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span className="flex-1">{error}</span>
            <button
              type="button"
              onClick={onDismissError}
              className="text-xs text-red-300/80 hover:text-red-200"
            >
              Dismiss
            </button>
          </div>
        )}

        {messages.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-16">
            <div className="h-12 w-12 rounded-2xl matte-surface tactile flex items-center justify-center mb-5">
              <Sparkles className="h-5 w-5 text-[var(--text-secondary)]" />
            </div>
            <h2 className="text-[30px] sm:text-[36px] font-medium tracking-tight text-[var(--text-primary)] text-center">
              Hello, how can I help?
            </h2>
            <p className="mt-2 text-sm text-[var(--text-muted)] text-center max-w-md">
              Chat directly with docx AI, or upload a PDF, DOCX, or TXT file and ask questions
              grounded in its content.
            </p>

            <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
              {PROMPTS.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => onPrompt(item.prompt)}
                  className="matte-surface tactile-card rounded-2xl p-4 text-left hover:border-[var(--text-muted)]"
                >
                  <div className="text-sm font-medium text-[var(--text-primary)]">{item.title}</div>
                  <div className="mt-1 text-xs text-[var(--text-muted)]">{item.subtitle}</div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="py-8 space-y-6">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[88%] rounded-[22px] px-5 py-3.5 text-sm leading-relaxed ${
                    message.role === "user"
                      ? "matte-elevated tactile text-[var(--text-primary)]"
                      : "text-[var(--text-primary)]"
                  }`}
                >
                  {message.role === "assistant" && (
                    <div className="flex items-center gap-2 mb-2 text-xs text-[var(--text-muted)]">
                      <Quote className="h-3.5 w-3.5" />
                      docx AI
                    </div>
                  )}
                  <div className="whitespace-pre-wrap break-words">{message.content.replace(/\*\*/g, "").replace(/\*/g, "").replace(/^\s*#{1,6}\s*/gm, "").replace(/`/g, "")}</div>
                  {message.role === "assistant" && <Citations sources={message.sources} />}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex justify-start">
                <div className="matte-surface rounded-[22px] px-5 py-3.5 flex items-center gap-2 text-xs text-[var(--text-muted)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--text-muted)] animate-pulse" />
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--text-muted)] animate-pulse [animation-delay:150ms]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--text-muted)] animate-pulse [animation-delay:300ms]" />
                  <span className="ml-1">Retrieving sources and generating answer…</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
