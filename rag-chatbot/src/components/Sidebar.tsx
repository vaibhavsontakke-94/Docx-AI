"use client";

import {
  CheckCircle2,
  Clock3,
  FileText,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Trash2,
  XCircle,
} from "lucide-react";
import type { ChatSession, DocumentRecord } from "./api";

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  documents: DocumentRecord[];
  documentsLoading: boolean;
  sessions: ChatSession[];
  activeSessionId: string | null;
  displayName: string;
  onNewChat: () => void;
  onInspectDocument: (doc: DocumentRecord) => void;
  onDeleteDocument: (doc: DocumentRecord) => void;
  onSelectSession: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => void;
  onOpenSettings: () => void;
}

function StatusBadge({ status }: { status: DocumentRecord["status"] }) {
  if (status === "ready") {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400/90">
        <CheckCircle2 className="h-3 w-3" /> ready
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] text-red-400/90">
        <XCircle className="h-3 w-3" /> failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
      <Clock3 className="h-3 w-3" /> processing
    </span>
  );
}

export default function Sidebar({
  collapsed,
  onToggleCollapse,
  documents,
  documentsLoading,
  sessions,
  activeSessionId,
  displayName,
  onNewChat,
  onInspectDocument,
  onDeleteDocument,
  onSelectSession,
  onDeleteSession,
  onOpenSettings,
}: SidebarProps) {
  if (collapsed) {
    return (
      <aside className="w-[68px] shrink-0 bg-[var(--sidebar)] border-r border-[var(--hairline)] flex flex-col items-center py-4 gap-3">
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Expand sidebar"
          className="h-10 w-10 rounded-2xl matte-surface tactile flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <PanelLeftOpen className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onNewChat}
          title="New Chat"
          className="h-10 w-10 rounded-2xl primary-button tactile flex items-center justify-center hover:opacity-90"
        >
          <Plus className="h-4 w-4" />
        </button>
        <div className="flex-1" />
        <button
          type="button"
          onClick={onOpenSettings}
          title="Settings"
          className="h-10 w-10 rounded-2xl matte-surface tactile flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <Settings className="h-4 w-4" />
        </button>
      </aside>
    );
  }

  return (
    <aside className="w-[276px] shrink-0 bg-[var(--sidebar)] border-r border-[var(--hairline)] flex flex-col h-full">
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-xl matte-surface tactile flex items-center justify-center">
            <MessageSquare className="h-4 w-4 text-[var(--text-primary)]" />
          </div>
          <span className="text-sm font-medium text-[var(--text-primary)]">docx AI</span>
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Collapse sidebar"
          className="h-8 w-8 rounded-xl tactile flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      <div className="px-3 pb-3">
        <button
          type="button"
          onClick={onNewChat}
          className="w-full primary-button tactile rounded-2xl px-4 py-2.5 text-sm font-medium flex items-center gap-2 hover:opacity-90 active:scale-[0.98] transition-all duration-150"
        >
          <Plus className="h-4 w-4" />
          New Chat
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-5">
        <section>
          <div className="px-2 pb-2 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Document History
          </div>
          {documentsLoading ? (
            <div className="px-2 py-2 text-xs text-[var(--text-muted)]">Loading documents…</div>
          ) : documents.length === 0 ? (
            <div className="px-2 py-2 text-xs text-[var(--text-muted)]">No documents yet</div>
          ) : (
            <ul className="space-y-1">
              {documents.map((doc) => (
                <li key={doc.id} className="group flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onInspectDocument(doc)}
                    className="flex-1 min-w-0 tactile-card rounded-xl px-2.5 py-2 text-left flex items-center gap-2.5 hover:bg-[var(--surface-hover)]"
                  >
                    <FileText className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs text-[var(--text-primary)]">{doc.filename}</div>
                      <StatusBadge status={doc.status} />
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteDocument(doc)}
                    title="Delete document"
                    className="h-8 w-8 shrink-0 rounded-lg flex items-center justify-center text-[var(--text-muted)] opacity-0 group-hover:opacity-100 hover:text-red-400 hover:bg-[var(--surface-hover)] transition-all duration-150"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <div className="px-2 pb-2 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Recent Chats
          </div>
          {sessions.length === 0 ? (
            <div className="px-2 py-2 text-xs text-[var(--text-muted)]">No conversations yet</div>
          ) : (
            <ul className="space-y-1">
              {sessions.map((session) => (
                <li key={session.id} className="group flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onSelectSession(session.id)}
                    className={`flex-1 min-w-0 tactile-card rounded-xl px-2.5 py-2 text-left flex items-center gap-2.5 hover:bg-[var(--surface-hover)] ${
                      activeSessionId === session.id ? "matte-surface" : ""
                    }`}
                  >
                    <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                    <span className="truncate text-xs text-[var(--text-secondary)]">
                      {session.title || "New Chat"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSession(session.id)}
                    title="Delete chat"
                    className="h-8 w-8 shrink-0 rounded-lg flex items-center justify-center text-[var(--text-muted)] opacity-0 group-hover:opacity-100 hover:text-red-400 hover:bg-[var(--surface-hover)] transition-all duration-150"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="border-t border-[var(--hairline)] p-3 flex items-center gap-2.5">
        <div className="h-9 w-9 shrink-0 rounded-full matte-surface tactile flex items-center justify-center text-xs font-medium text-[var(--text-primary)]">
          {displayName.slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-medium text-[var(--text-primary)]">{displayName}</div>
          <div className="text-[10px] text-[var(--text-muted)]">Local session</div>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          title="Settings"
          className="h-9 w-9 shrink-0 rounded-xl tactile flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>
    </aside>
  );
}
