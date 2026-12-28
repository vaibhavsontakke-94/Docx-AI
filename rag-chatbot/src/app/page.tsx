"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import ChatStage, { type UiMessage } from "@/components/ChatStage";
import DocumentMetadataModal from "@/components/DocumentMetadataModal";
import EntryScreen from "@/components/EntryScreen";
import InputDock from "@/components/InputDock";
import SettingsModal from "@/components/SettingsModal";
import Sidebar from "@/components/Sidebar";
import VoiceAgentModal from "@/components/VoiceAgentModal";
import {
  apiFetch,
  GUEST_OWNER_UID,
  IDENTITY_STORAGE_KEY,
  MAX_UPLOAD_BYTES,
  streamChat,
  THEME_STORAGE_KEY,
  type ChatMessageRecord,
  type ChatSession,
  type DocumentRecord,
  type Identity,
} from "@/components/api";

function toUiMessage(message: ChatMessageRecord): UiMessage {
  return {
    id: message.id,
    role: message.role,
    content: message.content,
    sources: Array.isArray(message.sources) ? message.sources : [],
    createdAt: message.created_at,
  };
}

export default function HomePage() {
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [inspectedDoc, setInspectedDoc] = useState<DocumentRecord | null>(null);
  const [deletingDoc, setDeletingDoc] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const uploadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    queueMicrotask(() => {
      let restored: Identity | null = null;
      try {
        const raw = sessionStorage.getItem(IDENTITY_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Identity;
          if (parsed?.ownerUid) restored = parsed;
        }
      } catch {
        // ignore stored identity read errors
      }
      setIdentity(restored);
      setTheme(document.documentElement.classList.contains("dark") ? "dark" : "light");
      setHydrated(true);
    });
  }, []);

  const refreshDocuments = useCallback(async (ownerUid: string) => {
    setDocumentsLoading(true);
    try {
      const data = await apiFetch<{ documents: DocumentRecord[] }>("/api/documents", ownerUid);
      setDocuments(data.documents || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load documents");
    } finally {
      setDocumentsLoading(false);
    }
  }, []);

  const refreshSessions = useCallback(async (ownerUid: string) => {
    try {
      const data = await apiFetch<{ sessions: ChatSession[] }>("/api/sessions", ownerUid);
      setSessions(data.sessions || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load chats");
    }
  }, []);

  useEffect(() => {
    if (!identity) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      void refreshDocuments(identity.ownerUid);
      void refreshSessions(identity.ownerUid);
    });
    return () => {
      active = false;
    };
  }, [identity, refreshDocuments, refreshSessions]);

  const showUploadStatus = useCallback((message: string | null) => {
    if (uploadTimerRef.current) clearTimeout(uploadTimerRef.current);
    setUploadStatus(message);
    if (message) {
      uploadTimerRef.current = setTimeout(() => setUploadStatus(null), 6000);
    }
  }, []);

  const handleContinue = (nextIdentity: Identity) => {
    try {
      sessionStorage.setItem(IDENTITY_STORAGE_KEY, JSON.stringify(nextIdentity));
    } catch {
      // session storage may be unavailable
    }
    setIdentity(nextIdentity);
    setMessages([]);
    setActiveSessionId(null);
    setError(null);
  };

  const handleLogout = () => {
    try {
      sessionStorage.removeItem(IDENTITY_STORAGE_KEY);
    } catch {
      // ignore
    }
    setSettingsOpen(false);
    setVoiceOpen(false);
    setIdentity(null);
    setDocuments([]);
    setSessions([]);
    setMessages([]);
    setActiveSessionId(null);
    setInput("");
    setError(null);
  };

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.classList.toggle("dark", next === "dark");
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const newChat = () => {
    setActiveSessionId(null);
    setMessages([]);
    setInput("");
    setError(null);
  };

  const sendMessage = useCallback(
    async (text: string, explicitSessionId?: string | null) => {
      if (!identity || loading || !text.trim()) return;

      const query = text.trim();
      const currentSessionId = explicitSessionId !== undefined ? explicitSessionId : activeSessionId;
      const history = messages.map((msg) => ({ role: msg.role, content: msg.content }));
      const assistantId = `assistant-${Date.now()}`;
      const userId = `user-${Date.now()}`;

      setInput("");
      setError(null);
      setLoading(true);
      setMessages((prev) => [
        ...prev,
        { id: userId, role: "user", content: query, sources: [] },
        { id: assistantId, role: "assistant", content: "", sources: [] },
      ]);

      let receivedAnyToken = false;

      try {
        await streamChat(
          {
            query,
            ownerUid: identity.ownerUid,
            sessionId: currentSessionId,
            history,
          },
          {
            onMeta: (meta) => {
              setActiveSessionId(meta.sessionId);
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === assistantId ? { ...msg, sources: meta.sources } : msg
                )
              );
              void refreshSessions(identity.ownerUid);
            },
            onDelta: (content) => {
              receivedAnyToken = true;
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === assistantId ? { ...msg, content: msg.content + content } : msg
                )
              );
            },
            onDone: (payload) => {
              if (payload.error) setError(payload.error);
              setActiveSessionId(payload.sessionId || currentSessionId);
              void refreshSessions(identity.ownerUid);
            },
            onError: (message) => setError(message),
          }
        );
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Chat request failed");
      } finally {
        if (!receivedAnyToken) {
          setMessages((prev) => prev.filter((msg) => msg.id !== assistantId));
        }
        setLoading(false);
      }
    },
    [activeSessionId, identity, loading, messages, refreshSessions]
  );

  const handleUpload = useCallback(
    async (file: File) => {
      if (!identity) return;
      setError(null);

      if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
        setError("File must be between 1 byte and 100 MB");
        return;
      }

      try {
        showUploadStatus(`Uploading ${file.name}…`);
        const formData = new FormData();
        formData.append("file", file);
        formData.append("ownerUid", identity.ownerUid);

        const upload = await apiFetch<{ documentId: string }>("/api/upload", identity.ownerUid, {
          method: "POST",
          body: formData,
        });

        showUploadStatus(`Ingesting ${file.name}…`);
        const ingest = await apiFetch<{ chunkCount: number; status: string }>(
          "/api/ingest",
          identity.ownerUid,
          {
            method: "POST",
            body: JSON.stringify({ documentId: upload.documentId, ownerUid: identity.ownerUid }),
          }
        );

        showUploadStatus(
          `${file.name} ready — ${ingest.chunkCount} indexed chunk${ingest.chunkCount === 1 ? "" : "s"}`
        );
        await refreshDocuments(identity.ownerUid);
      } catch (err: unknown) {
        showUploadStatus(null);
        setError(err instanceof Error ? err.message : "Upload or ingestion failed");
        await refreshDocuments(identity.ownerUid);
      }
    },
    [identity, refreshDocuments, showUploadStatus]
  );

  const handleDeleteDocument = useCallback(
    async (doc: DocumentRecord) => {
      if (!identity) return;
      setDeletingDoc(true);
      setError(null);
      try {
        const params = new URLSearchParams({ id: doc.id, ownerUid: identity.ownerUid });
        await apiFetch<{ success: boolean }>(`/api/documents?${params}`, identity.ownerUid, {
          method: "DELETE",
        });
        setInspectedDoc(null);
        await refreshDocuments(identity.ownerUid);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to delete document");
      } finally {
        setDeletingDoc(false);
      }
    },
    [identity, refreshDocuments]
  );

  const handleSelectSession = useCallback(
    async (sessionId: string) => {
      if (!identity) return;
      setError(null);
      try {
        const data = await apiFetch<{ messages: ChatMessageRecord[] }>(
          `/api/sessions/${sessionId}/messages`,
          identity.ownerUid
        );
        setActiveSessionId(sessionId);
        setMessages((data.messages || []).map(toUiMessage));
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to load chat");
      }
    },
    [identity]
  );

  const handleDeleteSession = useCallback(
    async (sessionId: string) => {
      if (!identity) return;
      setError(null);
      try {
        const params = new URLSearchParams({ id: sessionId, ownerUid: identity.ownerUid });
        await apiFetch<{ success: boolean }>(`/api/sessions?${params}`, identity.ownerUid, {
          method: "DELETE",
        });
        if (activeSessionId === sessionId) {
          setActiveSessionId(null);
          setMessages([]);
        }
        await refreshSessions(identity.ownerUid);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Failed to delete chat");
      }
    },
    [activeSessionId, identity, refreshSessions]
  );

  const handleVoiceMessage = useCallback(
    (payload: { userText: string; assistantText: string; sessionId: string }) => {
      const stamp = Date.now();
      setActiveSessionId(payload.sessionId);
      setMessages((prev) => [
        ...prev,
        { id: `voice-user-${stamp}`, role: "user", content: payload.userText, sources: [] },
        {
          id: `voice-assistant-${stamp}`,
          role: "assistant",
          content: payload.assistantText,
          sources: [],
        },
      ]);
      if (identity) void refreshSessions(identity.ownerUid);
    },
    [identity, refreshSessions]
  );

  if (!hydrated) {
    return <div className="min-h-screen bg-[var(--canvas)]" />;
  }

  if (!identity) {
    return <EntryScreen onContinue={handleContinue} />;
  }

  return (
    <div className="h-screen flex bg-[var(--canvas)] text-[var(--text-primary)] overflow-hidden">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
        documents={documents}
        documentsLoading={documentsLoading}
        sessions={sessions}
        activeSessionId={activeSessionId}
        displayName={identity.displayName || "Guest User"}
        onNewChat={newChat}
        onInspectDocument={setInspectedDoc}
        onDeleteDocument={handleDeleteDocument}
        onSelectSession={handleSelectSession}
        onDeleteSession={handleDeleteSession}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main className="flex-1 min-w-0 flex flex-col bg-[var(--canvas-alt)]">
        <header className="h-14 shrink-0 border-b border-[var(--hairline)] flex items-center justify-between px-5">
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <span className="font-medium text-[var(--text-secondary)]">
              {sessions.find((s) => s.id === activeSessionId)?.title || "New Chat"}
            </span>
          </div>
          <span className="text-[11px] text-[var(--text-muted)]">
            {documents.filter((d) => d.status === "ready").length} document
            {documents.filter((d) => d.status === "ready").length === 1 ? "" : "s"} ready
          </span>
        </header>

        <ChatStage
          messages={messages}
          loading={loading}
          error={error}
          onDismissError={() => setError(null)}
          onPrompt={(prompt) => void sendMessage(prompt)}
        />

        <InputDock
          value={input}
          onChange={setInput}
          onSend={(text) => void sendMessage(text)}
          onUpload={(file) => void handleUpload(file)}
          onOpenVoiceAgent={() => setVoiceOpen(true)}
          onError={setError}
          busy={loading}
          uploadStatus={uploadStatus}
        />
      </main>

      {inspectedDoc && (
        <DocumentMetadataModal
          document={inspectedDoc}
          deleting={deletingDoc}
          onClose={() => setInspectedDoc(null)}
          onDelete={handleDeleteDocument}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          theme={theme}
          displayName={identity.email || (identity.ownerUid === GUEST_OWNER_UID ? "Guest User" : identity.displayName)}
          onToggleTheme={toggleTheme}
          onLogout={handleLogout}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {voiceOpen && (
        <VoiceAgentModal
          ownerUid={identity.ownerUid}
          sessionId={activeSessionId}
          messages={messages.map(toUiMessage)}
          onClose={() => setVoiceOpen(false)}
          onMessage={handleVoiceMessage}
          onError={setError}
        />
      )}
    </div>
  );
}
