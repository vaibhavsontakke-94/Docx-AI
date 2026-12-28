"use client";

import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { AudioLines, Mic, Paperclip, SendHorizontal, X } from "lucide-react";

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

interface InputDockProps {
  value: string;
  onChange: (value: string) => void;
  onSend: (text: string) => void;
  onUpload: (file: File) => void;
  onOpenVoiceAgent: () => void;
  onError: (message: string) => void;
  busy: boolean;
  uploadStatus: string | null;
}

export default function InputDock({
  value,
  onChange,
  onSend,
  onUpload,
  onOpenVoiceAgent,
  onError,
  busy,
  uploadStatus,
}: InputDockProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const [listening, setListening] = useState(false);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [value]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const submit = () => {
    const text = value.trim();
    if (!text || busy) return;
    onSend(text);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) onUpload(file);
  };

  const toggleDictation = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const Ctor =
      (window as unknown as { SpeechRecognition?: SpeechRecognitionConstructor }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: SpeechRecognitionConstructor })
        .webkitSpeechRecognition;

    if (!Ctor) {
      onError("SpeechRecognition is not supported in this browser.");
      return;
    }

    const recognition = new Ctor();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onresult = (event) => {
      const text = event.results[0]?.[0]?.transcript || "";
      if (text) onChange(`${value ? `${value} ` : ""}${text}`);
    };
    recognition.onerror = (event) => {
      if (event.error !== "no-speech" && event.error !== "aborted") {
        onError(`Dictation failed: ${event.error}`);
      }
      setListening(false);
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      onError("Could not start dictation.");
    }
  };

  return (
    <div className="px-4 sm:px-8 pb-5 pt-2">
      <div className="mx-auto w-full max-w-3xl">
        {uploadStatus && (
          <div className="mb-2.5 flex items-center justify-between gap-3 rounded-2xl matte-elevated tactile px-4 py-2 text-xs text-[var(--text-secondary)]">
            <span>{uploadStatus}</span>
          </div>
        )}

        <div className="rounded-[28px] matte-elevated tactile p-2.5">
          <textarea
            ref={textareaRef}
            rows={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask anything about your documents…"
            className="w-full resize-none bg-transparent px-3 py-2.5 text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none max-h-[180px]"
          />

          <div className="flex items-center justify-between gap-2 pt-1 px-1">
            <div className="flex items-center gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.txt,.md"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Upload PDF, DOCX, or TXT"
                className="h-9 w-9 rounded-2xl tactile flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
              >
                <Paperclip className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={toggleDictation}
                title={listening ? "Stop dictation" : "Speech to text"}
                className={`h-9 w-9 rounded-2xl tactile flex items-center justify-center hover:bg-[var(--surface-hover)] ${
                  listening
                    ? "bg-[var(--elevated)] text-[var(--text-primary)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                {listening ? <X className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={onOpenVoiceAgent}
                title="Voice Agent"
                className="h-9 w-9 rounded-2xl tactile flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
              >
                <AudioLines className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={submit}
              disabled={!value.trim() || busy}
              title="Send message"
              className="h-10 w-10 rounded-full primary-button tactile flex items-center justify-center hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <SendHorizontal className="h-4 w-4" />
            </button>
          </div>
        </div>

        <p className="mt-2.5 text-center text-[10px] text-[var(--text-muted)]">
          Enter to send · Shift+Enter for a new line · Answers grounded in your uploaded documents
        </p>
      </div>
    </div>
  );
}
