"use client";

import { useState, useEffect, type FormEvent } from "react";
import { ArrowRight, FileText, Lock, Mail, MessageSquare, ShieldCheck } from "lucide-react";
import {
  createUser,
  login,
  onAuthStateChangedListener,
  setDisplayName,
} from "@/lib/firebase/client";
import { Identity } from "./api";

interface EntryScreenProps {
  onContinue: (identity: Identity) => void;
}



export default function EntryScreen({ onContinue }: EntryScreenProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [hasCheckedAuth, setHasCheckedAuth] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChangedListener((user) => {
      if (user) {
        const identity: Identity = {
          ownerUid: user.uid,
          displayName: user.displayName || user.email?.split("@")[0] || "User",
          email: user.email || null,
        };
        onContinue(identity);
      } else {
        setHasCheckedAuth(true);
      }
    });
    return () => unsub();
  }, [onContinue]);

  const enterGuest = () => {
    onContinue({
      ownerUid: "default-user",
      displayName: "Guest User",
      email: null,
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (mode === "signin") {
      return handleSignInSubmit(event);
    }
    return handleSignUpSubmit(event);
  };

  const handleSignInSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    if (password.length < 4) {
      setError("Password must be at least 4 characters.");
      return;
    }
    setError(null);
    setIsLoggingIn(true);
    try {
      const user = await login(cleanEmail, password);
      if (fullName && fullName.trim()) {
        await setDisplayName(fullName.trim());
      }
      const identity: Identity = {
        ownerUid: user.user.uid,
        displayName: user.user.displayName || cleanEmail.split("@")[0],
        email: user.user.email,
      };
      onContinue(identity);
    } catch (e) {
      setError("Invalid email or password.");
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignUpSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    if (password.length < 4) {
      setError("Password must be at least 4 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setError(null);
    setIsLoggingIn(true);
    try {
      const user = await createUser(cleanEmail, password);
      if (fullName && fullName.trim()) {
        await setDisplayName(fullName.trim());
      }
      const identity: Identity = {
        ownerUid: user.user.uid,
        displayName: fullName?.trim() || cleanEmail.split("@")[0],
        email: user.user.email,
      };
      onContinue(identity);
    } catch (e) {
      setError("Signup failed. This email may already be in use.");
    } finally {
      setIsLoggingIn(false);
    }
  };

  useEffect(() => {
    if (hasCheckedAuth && !email) {
      // Auth state handler will set hasCheckedAuth=true when user signs in/out
    }
  }, [hasCheckedAuth, email]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--canvas)] px-4 py-10">
      <div className="w-full max-w-[420px] matte-elevated rounded-[28px] tactile p-8 sm:p-9">
        <div className="flex items-center gap-3 mb-8">
          <div className="h-10 w-10 rounded-2xl matte-surface tactile flex items-center justify-center">
            <MessageSquare className="h-5 w-5 text-[var(--text-primary)]" />
          </div>
          <div>
            <h1 className="text-[22px] font-medium tracking-tight text-[var(--text-primary)]">
              docx AI
            </h1>
            <p className="text-xs text-[var(--text-muted)]">Grounded document intelligence</p>
          </div>
        </div>

        <div className="mb-6">
          <h2 className="text-[15px] font-medium text-[var(--text-primary)]">
            {mode === "signin" ? "Welcome back" : "Create account"}
          </h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {mode === "signin"
              ? "Sign in for this session or jump straight into your documents."
              : "Get started by creating your free account."}
          </p>
        </div>

        {/* Mode tabs */}
        <div className="mb-5 flex gap-2">
          <button
            type="button"
            onClick={() => setMode("signin")}
            className={`flex-1 rounded-[20px] tactile px-4 py-2 text-sm font-medium transition-all duration-150 ${
              mode === "signin"
                ? "bg-[var(--surface)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                : "bg-transparent text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text-primary)]"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode("signup")}
            className={`flex-1 rounded-[20px] tactile px-4 py-2 text-sm font-medium transition-all duration-150 ${
              mode === "signup"
                ? "bg-[var(--surface)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                : "bg-transparent text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--text-primary)]"
            }`}
          >
            Sign Up
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === "signin" ? (
            <div>
              <label className="block">
                <span className="text-xs text-[var(--text-secondary)]">Email</span>
                <div className="mt-1.5 flex items-center gap-2.5 rounded-2xl matte-surface px-3.5 py-2.5 focus-within:border-[var(--text-muted)]">
                  <Mail className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
                  />
                </div>
              </label>

              <label className="block">
                <span className="text-xs text-[var(--text-secondary)]">Password</span>
                <div className="mt-1.5 flex items-center gap-2.5 rounded-2xl matte-surface px-3.5 py-2.5 focus-within:border-[var(--text-muted)]">
                  <Lock className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
                  />
                </div>
              </label>

              {error && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                  {error}
                </div>
              )}

              <div className="flex items-center justify-between">
                <button
                  type="submit"
                  className="w-full matte-surface tactile rounded-2xl py-3 px-4 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] active:scale-[0.98] transition-all duration-150"
                  disabled={isLoggingIn}
                >
                  {isLoggingIn ? "Signing in..." : "Continue with Email"}
                </button>
                <button
                  type="button"
                  onClick={() => setMode("signup")}
                  className="w-full matte-surface tactile rounded-2xl py-3 px-4 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] active:scale-[0.98] transition-all duration-150"
                >
                  Create account
                </button>
              </div>
            </div>
          ) : (
            <div>
              <label className="block">
                <span className="text-xs text-[var(--text-secondary)]">Full Name (optional)</span>
                <div className="mt-1.5 flex items-center gap-2.5 rounded-2xl matte-surface px-3.5 py-2.5 focus-within:border-[var(--text-muted)]">
                  <input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="John Doe"
                    autoComplete="name"
                    className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
                  />
                </div>
              </label>

              <label className="block">
                <span className="text-xs text-[var(--text-secondary)]">Email</span>
                <div className="mt-1.5 flex items-center gap-2.5 rounded-2xl matte-surface px-3.5 py-2.5 focus-within:border-[var(--text-muted)]">
                  <Mail className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
                  />
                </div>
              </label>

              <label className="block">
                <span className="text-xs text-[var(--text-secondary)]">Password</span>
                <div className="mt-1.5 flex items-center gap-2.5 rounded-2xl matte-surface px-3.5 py-2.5 focus-within:border-[var(--text-muted)]">
                  <Lock className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
                  />
                </div>
              </label>

              <label className="block">
                <span className="text-xs text-[var(--text-secondary)]">Confirm Password</span>
                <div className="mt-1.5 flex items-center gap-2.5 rounded-2xl matte-surface px-3.5 py-2.5 focus-within:border-[var(--text-muted)]">
                  <Lock className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
                  />
                </div>
              </label>

              {error && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                  {error}
                </div>
              )}

              <div className="flex items-center justify-between">
                <button
                  type="submit"
                  className="w-full matte-surface tactile rounded-2xl py-3 px-4 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] active:scale-[0.98] transition-all duration-150"
                  disabled={isLoggingIn}
                >
                  {isLoggingIn ? "Creating account..." : "Create account"}
                </button>
                <button
                  type="button"
                  onClick={() => setMode("signin")}
                  className="w-full matte-surface tactile rounded-2xl py-3 px-4 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] active:scale-[0.98] transition-all duration-150"
                >
                  Sign in instead
                </button>
              </div>
            </div>
          )}
        </form>

        <div className="mb-7">
          <button
            type="button"
            onClick={enterGuest}
            className="w-full primary-button tactile rounded-2xl py-3.5 px-4 text-sm font-medium flex items-center justify-center gap-2 hover:opacity-90 active:scale-[0.98] transition-all duration-150"
          >
            Continue as Guest
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="my-6 flex items-center gap-3">
          <div className="h-px flex-1 bg-[var(--hairline)]" />
          <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            or session email
          </span>
          <div className="h-px flex-1 bg-[var(--hairline)]" />
        </div>

        <div className="mt-7 flex items-center justify-center gap-4 text-[11px] text-[var(--text-muted)]">
          <span className="flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5" /> PDF · DOCX · TXT
          </span>
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" /> Session-local identity
          </span>
        </div>
      </div>
    </div>
  );
}