"use client";

import { LogOut, Moon, Sun, X } from "lucide-react";

interface SettingsModalProps {
  theme: "dark" | "light";
  displayName: string;
  onToggleTheme: () => void;
  onLogout: () => void;
  onClose: () => void;
}

export default function SettingsModal({
  theme,
  displayName,
  onToggleTheme,
  onLogout,
  onClose,
}: SettingsModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md matte-elevated rounded-[26px] tactile p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-base font-medium text-[var(--text-primary)]">Settings</h3>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-xl tactile flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-2xl matte-surface px-4 py-3.5 flex items-center justify-between gap-4">
          <div>
            <div className="text-sm text-[var(--text-primary)]">Appearance</div>
            <div className="text-xs text-[var(--text-muted)]">
              Current theme: {theme === "dark" ? "Dark" : "Light"}
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="primary-button tactile rounded-xl px-3.5 py-2 text-xs font-medium flex items-center gap-2 hover:opacity-90"
          >
            {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            {theme === "dark" ? "Light mode" : "Dark mode"}
          </button>
        </div>

        <div className="mt-4 rounded-2xl matte-surface px-4 py-3.5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-sm text-[var(--text-primary)] truncate">{displayName}</div>
            <div className="text-xs text-[var(--text-muted)]">Active local session</div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="tactile rounded-xl px-3.5 py-2 text-xs font-medium border border-[var(--hairline)] bg-[var(--elevated)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] flex items-center gap-2"
          >
            <LogOut className="h-3.5 w-3.5" />
            Log Out
          </button>
        </div>
      </div>
    </div>
  );
}
