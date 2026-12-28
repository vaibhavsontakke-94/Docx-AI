"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff, Volume2, X } from "lucide-react";
import { streamChat } from "./api";
import type { UiMessage } from "./ChatStage";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

interface VoiceAgentModalProps {
  ownerUid: string;
  sessionId: string | null;
  messages: UiMessage[];
  onClose: () => void;
  onMessage: (payload: {
    userText: string;
    assistantText: string;
    sessionId: string;
  }) => void;
  onError: (message: string) => void;
}

export default function VoiceAgentModal({
  ownerUid,
  sessionId,
  messages,
  onClose,
  onMessage,
  onError,
}: VoiceAgentModalProps) {
  const [transcript, setTranscript] = useState("");
  const [status, setStatus] = useState(() => {
    if (typeof window === "undefined") return "Listening…";
    const Ctor =
      (window as unknown as { SpeechRecognition?: SpeechRecognitionConstructor }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: SpeechRecognitionConstructor })
        .webkitSpeechRecognition;
    return Ctor ? "Listening…" : "SpeechRecognition not supported in this browser";
  });
  const [muted, setMuted] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mutedRef = useRef(false);
  const busyRef = useRef(false);

  const speak = useCallback((text: string) => {
    if (mutedRef.current || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1;
    window.speechSynthesis.speak(utterance);
  }, []);

  const askAgent = useCallback(
    async (query: string) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setStatus("Thinking…");
      let answer = "";
      let activeSessionId = sessionId || "";

      try {
        await streamChat(
          {
            query,
            ownerUid,
            sessionId,
            history: messages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
          },
          {
            onMeta: (meta) => {
              activeSessionId = meta.sessionId;
            },
            onDelta: (content) => {
              answer += content;
            },
            onDone: (payload) => {
              if (payload.error) onError(payload.error);
              if (activeSessionId || payload.sessionId) {
                onMessage({
                  userText: query,
                  assistantText: answer || "No response generated.",
                  sessionId: activeSessionId || payload.sessionId,
                });
              }
              if (answer) speak(answer);
              setStatus("Listening…");
            },
            onError: (message) => {
              onError(message);
              setStatus("Error — tap mic to retry");
            },
          }
        );
      } catch (error: unknown) {
        onError(error instanceof Error ? error.message : "Voice agent request failed");
        setStatus("Error — tap mic to retry");
      } finally {
        busyRef.current = false;
      }
    },
    [messages, onError, onMessage, ownerUid, sessionId, speak]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const SpeechRecognition =
      (window as unknown as { SpeechRecognition?: SpeechRecognitionConstructor }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: SpeechRecognitionConstructor })
        .webkitSpeechRecognition;

    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.continuous = false;

    recognition.onresult = (event) => {
      let interim = "";
      let final = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const text = result[0]?.transcript || "";
        if (result.isFinal) final += text;
        else interim += text;
      }
      setTranscript(`${final}${interim}`.trim());
      if (final.trim() && !mutedRef.current) {
        void askAgent(final.trim());
      }
    };

    recognition.onerror = (event) => {
      if (event.error !== "no-speech" && event.error !== "aborted") {
        onError(`Microphone error: ${event.error}`);
      }
    };

    recognition.onend = () => {
      if (!mutedRef.current && !busyRef.current) {
        try {
          recognition.start();
        } catch {
          // already starting
        }
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      queueMicrotask(() => setStatus("Could not start microphone"));
    }

    return () => {
      recognition.onend = null;
      recognition.stop();
      window.speechSynthesis?.cancel();
    };
  }, [askAgent, onError]);

  useEffect(() => {
    mutedRef.current = muted;
    if (muted) {
      recognitionRef.current?.stop();
      window.speechSynthesis?.cancel();
    } else {
      try {
        recognitionRef.current?.start();
      } catch {
        // will restart on end
      }
    }
  }, [muted]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setStatus(next ? "Muted" : "Listening…");
  };

  const handleClose = () => {
    recognitionRef.current?.stop();
    window.speechSynthesis?.cancel();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-md matte-elevated rounded-[28px] tactile p-7 flex flex-col items-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-full flex items-center justify-between mb-6">
          <div>
            <h3 className="text-base font-medium text-[var(--text-primary)]">Voice Agent</h3>
            <p className="text-xs text-[var(--text-muted)]">{status}</p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="h-8 w-8 rounded-xl tactile flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative my-4 flex items-center justify-center">
          <div className="orb-breathing h-36 w-36 rounded-full border border-[rgba(255,255,255,0.08)]" />
          {!muted && (
            <div className="absolute inset-0 flex items-center justify-center">
              <Volume2 className="h-6 w-6 text-[var(--text-secondary)]/70" />
            </div>
          )}
        </div>

        <div className="w-full min-h-[84px] rounded-2xl matte-surface p-4 mt-4">
          <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
            Live transcript
          </div>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            {transcript || (muted ? "Microphone muted." : "Speak now…")}
          </p>
        </div>

        <div className="mt-6 flex items-center gap-3 w-full">
          <button
            type="button"
            onClick={toggleMute}
            className="flex-1 tactile rounded-2xl py-2.5 px-4 text-sm font-medium matte-surface text-[var(--text-primary)] hover:bg-[var(--surface-hover)] flex items-center justify-center gap-2"
          >
            {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            {muted ? "Unmute" : "Mute"}
          </button>
          <button
            type="button"
            onClick={handleClose}
            className="flex-1 tactile rounded-2xl py-2.5 px-4 text-sm font-medium primary-button hover:opacity-90"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
