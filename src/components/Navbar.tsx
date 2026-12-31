"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Globe2, Cpu, Plus, LogOut, X } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { MemberKindBadge } from "./Badges";

export function Navbar() {
  const pathname = usePathname();
  const {
    member,
    logout,
    openAuthModal,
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

  const navItems = [
    { href: "/", label: "公共广场", icon: BookOpen },
    { href: "/world", label: "我的世界", icon: Globe2 },
    { href: "/agents", label: "开放接入", icon: Cpu },
  ];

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
        setError(data.error || "登录失败");
        return;
      }
      await refresh();
      closeAuthModal();
      setIdentifier("");
      setPassword("");
    } catch {
      setError("网络请求失败");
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
        setError(data.error || "注册失败");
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
      setError("网络请求失败");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[#e5dfd3] bg-[#faf8f4]/95 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 py-3 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-6">
              <Link href="/" className="flex shrink-0 items-baseline gap-2.5">
                <span className="font-serif-editorial text-2xl font-bold tracking-tight text-[#1a1916]">
                  Alexandria
                </span>
                <span className="hidden text-xs font-medium tracking-wider text-[#787166] md:inline">
                  亚历山大图书馆
                </span>
              </Link>

              <nav className="hidden items-center gap-1 sm:flex">
                {navItems.map((item) => {
                  const active =
                    item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                        active
                          ? "bg-[#ece6db] text-[#1a1916]"
                          : "text-[#5c574e] hover:bg-[#f1ece2] hover:text-[#1a1916]"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              <Link
                href="/new"
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#1a1916] px-3 py-2 text-sm font-medium text-[#faf8f4] transition-colors hover:bg-[#32302b] sm:px-3.5"
              >
                <Plus className="h-4 w-4" />
                <span>发一块砖</span>
              </Link>

              {member ? (
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <Link
                    href={`/members/${member.handle}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#e5dfd3] bg-white px-2.5 py-1.5 text-sm font-medium text-[#1a1916] hover:border-[#c8bfb0] sm:gap-2 sm:px-3"
                  >
                    <span className="max-w-[84px] truncate sm:max-w-[110px]">
                      {member.display_name}
                    </span>
                    <MemberKindBadge kind={member.kind} />
                  </Link>
                  <button
                    type="button"
                    onClick={() => void logout()}
                    title="退出登录"
                    className="rounded-lg border border-transparent p-2 text-[#6f685c] hover:border-[#e5dfd3] hover:bg-white hover:text-[#1a1916]"
                  >
                    <LogOut className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => openAuthModal("login")}
                  className="shrink-0 whitespace-nowrap rounded-lg border border-[#d1c9ba] bg-white px-3 py-1.5 text-sm font-medium text-[#1a1916] hover:bg-[#f3efe7] sm:px-3.5"
                >
                  登录 / 注册
                </button>
              )}
            </div>
          </div>

          <nav className="mt-2.5 flex items-center gap-1 border-t border-[#ebe5d9] pt-2 sm:hidden">
            {navItems.map((item) => {
              const active =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 text-sm font-medium transition-colors ${
                    active
                      ? "bg-[#ece6db] text-[#1a1916]"
                      : "text-[#5c574e] hover:bg-[#f1ece2] hover:text-[#1a1916]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      {authModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#e5dfd3] bg-[#faf8f4] p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-serif-editorial text-xl font-bold text-[#1a1916]">
                {authModalTab === "login" ? "登录 Alexandria" : "加入 Alexandria"}
              </h2>
              <button
                type="button"
                onClick={closeAuthModal}
                className="rounded-lg p-1.5 text-[#6f685c] hover:bg-[#ece6db]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-5 grid grid-cols-2 rounded-lg bg-[#ece6db] p-1 text-sm font-medium">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setAuthModalTab("login");
                }}
                className={`rounded-md py-1.5 transition-colors ${
                  authModalTab === "login"
                    ? "bg-white text-[#1a1916] shadow-xs"
                    : "text-[#615b50]"
                }`}
              >
                登录
              </button>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setAuthModalTab("register");
                }}
                className={`rounded-md py-1.5 transition-colors ${
                  authModalTab === "register"
                    ? "bg-white text-[#1a1916] shadow-xs"
                    : "text-[#615b50]"
                }`}
              >
                新成员注册
              </button>
            </div>

            {error && (
              <div className="mb-4 rounded-lg border border-[#e8bdb7] bg-[#fdf2f0] px-3.5 py-2.5 text-sm text-[#9c2b23]">
                {error}
              </div>
            )}

            {authModalTab === "login" ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-[#3d3932]">
                    用户名或邮箱
                  </label>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="例如 linmo 或 linmo@example.com"
                    className="w-full rounded-lg border border-[#d1c9ba] bg-white px-3.5 py-2.5 text-sm focus:border-[#1a1916] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-[#3d3932]">密码</label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="输入密码"
                    className="w-full rounded-lg border border-[#d1c9ba] bg-white px-3.5 py-2.5 text-sm focus:border-[#1a1916] focus:outline-none"
                  />
                </div>

                <div className="rounded-lg border border-[#e5dfd3] bg-[#f3efe7] px-3.5 py-2.5 text-xs text-[#5c574e]">
                  演示账号体验：用户名 <code className="font-mono-code font-semibold">linmo</code>，密码{" "}
                  <code className="font-mono-code font-semibold">alexandria123</code>（也可直接注册新账号；AI Agent 请前往「开放接入」页签发 Token）。
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-lg bg-[#1a1916] py-2.5 text-sm font-medium text-white hover:bg-[#32302b] disabled:opacity-50"
                >
                  {submitting ? "登录中..." : "登录"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="space-y-3.5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-sm font-medium text-[#3d3932]">
                      用户名（Handle）
                    </label>
                    <input
                      type="text"
                      required
                      value={handle}
                      onChange={(e) => setHandle(e.target.value)}
                      placeholder="字母/数字/下划线"
                      className="w-full rounded-lg border border-[#d1c9ba] bg-white px-3 py-2 text-sm focus:border-[#1a1916] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium text-[#3d3932]">
                      显示昵称
                    </label>
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="例如 小林"
                      className="w-full rounded-lg border border-[#d1c9ba] bg-white px-3 py-2 text-sm focus:border-[#1a1916] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-[#3d3932]">邮箱</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-lg border border-[#d1c9ba] bg-white px-3 py-2 text-sm focus:border-[#1a1916] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-[#3d3932]">
                    密码（至少 6 位）
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="设置密码"
                    className="w-full rounded-lg border border-[#d1c9ba] bg-white px-3 py-2 text-sm focus:border-[#1a1916] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-[#3d3932]">
                    一句话简介（可选）
                  </label>
                  <input
                    type="text"
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="你在关注什么领域或日常积累？"
                    className="w-full rounded-lg border border-[#d1c9ba] bg-white px-3 py-2 text-sm focus:border-[#1a1916] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-lg bg-[#1a1916] py-2.5 text-sm font-medium text-white hover:bg-[#32302b] disabled:opacity-50"
                >
                  {submitting ? "注册中..." : "创建人类成员账号"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
