"use client";

import { FileText, Trash2, X } from "lucide-react";
import type { DocumentRecord } from "./api";

interface DocumentMetadataModalProps {
  document: DocumentRecord;
  deleting: boolean;
  onClose: () => void;
  onDelete: (doc: DocumentRecord) => void;
}

export default function DocumentMetadataModal({
  document,
  deleting,
  onClose,
  onDelete,
}: DocumentMetadataModalProps) {
  const formatDate = (value: string) =>
    new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

  const formatSize = (size: number | null) => {
    if (size == null) return "—";
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
    return `${(size / (1024 * 1024)).toFixed(2)} MB`;
  };

  const rows: Array<[string, string]> = [
    ["Status", document.status],
    ["Size", formatSize(document.size)],
    ["Created", formatDate(document.created_at)],
    ["Updated", formatDate(document.updated_at)],
    ["Owner", document.owner_uid],
    ["Storage path", document.storage_path],
    ["Document ID", document.id],
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg matte-elevated rounded-[26px] tactile p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 shrink-0 rounded-2xl matte-surface tactile flex items-center justify-center">
              <FileText className="h-5 w-5 text-[var(--text-secondary)]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-medium text-[var(--text-primary)] truncate">
                {document.filename}
              </h3>
              <p className="text-xs text-[var(--text-muted)]">Document metadata</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-xl tactile flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <dl className="rounded-2xl matte-surface overflow-hidden divide-y divide-[var(--hairline)]">
          {rows.map(([label, value]) => (
            <div key={label} className="px-4 py-2.5 flex items-start justify-between gap-4">
              <dt className="text-xs text-[var(--text-muted)] shrink-0">{label}</dt>
              <dd className="text-xs text-[var(--text-secondary)] text-right break-all">{value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-6 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-2xl matte-surface tactile px-4 py-2 text-sm text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
          >
            Close
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={() => onDelete(document)}
            className="rounded-2xl tactile px-4 py-2 text-sm font-medium bg-red-500/15 text-red-400 border border-red-500/25 hover:bg-red-500/25 disabled:opacity-50 flex items-center gap-2"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {deleting ? "Deleting…" : "Delete document"}
          </button>
        </div>
      </div>
    </div>
  );
}
