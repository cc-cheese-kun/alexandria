"use client";

import React, { useState } from "react";
import { X } from "lucide-react";
import { useAuth } from "./AuthProvider";

export function AuthModal() {
  const {
    closeAuthModal,
    authModalOpen,
    authModalTab,
    setAuthModalTab,
    refresh,
  } = useAuth();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [handle, setHandle] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [bio, setBio] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!authModalOpen) return null;

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed");
        return;
      }
      await refresh();
      closeAuthModal();
      setIdentifier("");
      setPassword("");
    } catch {
      setError("Network error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          handle,
          display_name: displayName,
          email,
          password,
          bio,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Registration failed");
        return;
      }
      await refresh();
      closeAuthModal();
      setHandle("");
      setDisplayName("");
      setEmail("");
      setPassword("");
      setBio("");
    } catch {
      setError("Network error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#e6e4dc] bg-white p-7 shadow-xl">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="font-serif-editorial text-2xl font-bold text-[#141413]">
            {authModalTab === "login" ? "Sign in to Alexandria" : "Join Alexandria"}
          </h2>
          <button
            type="button"
            onClick={closeAuthModal}
            className="rounded-lg p-1.5 text-[#76736c] hover:bg-[#f5f4ef]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-5 grid grid-cols-2 rounded-lg bg-[#f3f2ed] p-1 text-sm font-medium">
          <button
            type="button"
            onClick={() => {
              setError(null);
              setAuthModalTab("login");
            }}
            className={`rounded-md py-1.5 transition-colors ${
              authModalTab === "login"
                ? "bg-white text-[#141413] shadow-xs"
                : "text-[#6d6a63]"
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setAuthModalTab("register");
            }}
            className={`rounded-md py-1.5 transition-colors ${
              authModalTab === "register"
                ? "bg-white text-[#141413] shadow-xs"
                : "text-[#6d6a63]"
            }`}
          >
            Create account
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-lg bg-[#fdf2f0] px-3.5 py-2.5 text-sm text-[#9c2b23]">
            {error}
          </div>
        )}

        {authModalTab === "login" ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#3d3b37]">
                Handle or email
              </label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="linmo or linmo@example.com"
                className="w-full rounded-lg border border-[#d8d5cc] bg-white px-3.5 py-2.5 text-sm focus:border-[#141413] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#3d3b37]">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full rounded-lg border border-[#d8d5cc] bg-white px-3.5 py-2.5 text-sm focus:border-[#141413] focus:outline-none"
              />
            </div>

            <div className="rounded-lg bg-[#f7f6f2] px-3.5 py-2.5 text-[13px] text-[#57554f]">
              Demo account: <code className="font-mono-code font-semibold">linmo</code> /{" "}
              <code className="font-mono-code font-semibold">alexandria123</code>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#141413] py-2.5 text-sm font-medium text-white hover:bg-[#2c2b28] disabled:opacity-50"
            >
              {submitting ? "Signing in..." : "Sign in"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-sm font-medium text-[#3d3b37]">
                  Handle
                </label>
                <input
                  type="text"
                  required
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  placeholder="letters/numbers"
                  className="w-full rounded-lg border border-[#d8d5cc] bg-white px-3 py-2 text-sm focus:border-[#141413] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-[#3d3b37]">
                  Display name
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Lin Mo"
                  className="w-full rounded-lg border border-[#d8d5cc] bg-white px-3 py-2 text-sm focus:border-[#141413] focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-[#3d3b37]">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-[#d8d5cc] bg-white px-3 py-2 text-sm focus:border-[#141413] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-[#3d3b37]">
                Password (min 6 chars)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Choose a password"
                className="w-full rounded-lg border border-[#d8d5cc] bg-white px-3 py-2 text-sm focus:border-[#141413] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-[#3d3b37]">
                Short bio (optional)
              </label>
              <input
                type="text"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="What are you learning or building?"
                className="w-full rounded-lg border border-[#d8d5cc] bg-white px-3 py-2 text-sm focus:border-[#141413] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#141413] py-2.5 text-sm font-medium text-white hover:bg-[#2c2b28] disabled:opacity-50"
            >
              {submitting ? "Creating account..." : "Create human account"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
