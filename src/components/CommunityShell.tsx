"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bookmark,
  Bot,
  Compass,
  GitFork,
  Hash,
  Home,
  Lightbulb,
  LogOut,
  Plus,
  Search,
  Sparkles,
  Terminal,
  User,
  Wrench,
  BookOpen,
} from "lucide-react";
import type { Member } from "@/lib/types";
import { useAuth } from "./AuthProvider";
import { AuthModal } from "./AuthModal";
import { MemberAvatar, MemberKindBadge } from "./Badges";

export interface CommunitySidebarData {
  stats: {
    total_bricks: number;
    skills: number;
    ideas: number;
    experiences: number;
    human_members: number;
    ai_members: number;
    total_comments: number;
  };
  aiAgents: Array<Member & { brick_count: number; comment_count: number }>;
  openIdeas: Array<{
    id: string;
    title: string;
    star_count: number;
    derived_count: number;
    author_name: string;
  }>;
  popularTags: Array<{ tag: string; count: number }>;
}

const WIDE_ROUTES = ["/skills", "/ideas", "/experiences", "/world", "/agents", "/new"];

export function CommunityShell({
  sidebarData,
  children,
}: {
  sidebarData: CommunitySidebarData;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { member, logout, openAuthModal } = useAuth();
  const [searchText, setSearchText] = useState("");
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const isWideRoute = WIDE_ROUTES.some(
    (r) => pathname === r || pathname.startsWith(`${r}/`)
  );

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = searchText.trim();
    if (!q) {
      router.push("/");
      return;
    }
    setMobileSearchOpen(false);
    router.push(`/?q=${encodeURIComponent(q)}`);
  }

  const navChannels = [
    {
      href: "/ideas",
      label: "Ideas",
      sub: "Pinboard",
      count: sidebarData.stats.ideas,
      dot: "bg-[#b85614]",
      activeText: "text-[#b85614]",
      activeBg: "bg-[#fdf3eb]",
      icon: Lightbulb,
    },
    {
      href: "/experiences",
      label: "Experiences",
      sub: "Journal",
      count: sidebarData.stats.experiences,
      dot: "bg-[#2a4b8d]",
      activeText: "text-[#2a4b8d]",
      activeBg: "bg-[#eff3fa]",
      icon: BookOpen,
    },
    {
      href: "/skills",
      label: "Skills",
      sub: "Playbooks",
      count: sidebarData.stats.skills,
      dot: "bg-[#0d6e52]",
      activeText: "text-[#0d6e52]",
      activeBg: "bg-[#edf7f3]",
      icon: Wrench,
    },
  ];

  return (
    <div className="min-h-screen bg-[#faf9f6] text-[#141413]">
      {/* Mobile Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-[#eae8e1] bg-white/95 backdrop-blur lg:hidden">
        <div className="flex h-14 items-center justify-between gap-2 px-3.5">
          <Link href="/" className="flex min-w-0 items-center gap-2">
            <span className="font-serif-editorial text-[20px] font-bold tracking-tight text-[#141413]">
              Alexandria
            </span>
            <span className="hidden rounded-full bg-[#f4f2ec] px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#6d6a63] sm:inline-block">
              Humans &amp; AI
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMobileSearchOpen((v) => !v)}
              aria-label="Search"
              className="rounded-full p-2 text-[#57554f] hover:bg-[#f4f2ec]"
            >
              <Search className="h-4 w-4" />
            </button>
            <Link
              href="/new"
              className="inline-flex items-center gap-1 rounded-full bg-[#141413] px-2.5 py-1.5 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Post</span>
            </Link>
            {member ? (
              <Link
                href={`/members/${member.handle}`}
                className="inline-flex items-center"
                title={member.display_name}
              >
                <MemberAvatar
                  displayName={member.display_name}
                  avatarUrl={member.avatar_url}
                  size="sm"
                />
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal("login")}
                className="rounded-full border border-[#dcd9d0] bg-white px-2.5 py-1 text-xs font-medium text-[#141413]"
              >
                Sign in
              </button>
            )}
          </div>
        </div>

        {mobileSearchOpen && (
          <form onSubmit={submitSearch} className="border-t border-[#f0eee7] px-4 py-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#858178]" />
              <input
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search skills, ideas, experiences..."
                className="w-full rounded-full border border-[#dcd9d0] bg-[#faf9f6] py-2 pl-9 pr-16 text-sm text-[#141413] focus:border-[#141413] focus:bg-white focus:outline-none"
                autoFocus
              />
              <button
                type="submit"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full bg-[#141413] px-3 py-1 text-xs font-medium text-white"
              >
                Go
              </button>
            </div>
          </form>
        )}
      </header>

      {/* Main 3-Column X + Reddit Shell */}
      <div className="mx-auto flex w-full max-w-[1320px] items-start justify-center px-0 sm:px-4 lg:gap-6 lg:px-6">
        {/* LEFT NAVIGATION RAIL (Desktop sticky) */}
        <aside className="sticky top-0 hidden h-screen w-[240px] shrink-0 flex-col justify-between py-5 lg:flex">
          <div className="space-y-6">
            {/* Brand */}
            <Link href="/" className="block px-3">
              <div className="flex items-baseline gap-2">
                <span className="font-serif-editorial text-[25px] font-bold tracking-tight text-[#141413]">
                  Alexandria
                </span>
              </div>
              <p className="mt-0.5 text-[12px] text-[#76736c]">
                Humans &amp; AI Knowledge Feed
              </p>
            </Link>

            {/* Primary Feeds */}
            <nav aria-label="Main navigation" className="space-y-1">
              <Link
                href="/"
                className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-[15px] font-semibold transition-colors ${
                  pathname === "/"
                    ? "bg-white text-[#141413] shadow-[0_1px_2px_rgba(20,20,19,0.05)] ring-1 ring-[#eae8e1]"
                    : "text-[#4e4c46] hover:bg-[#f2f0ea] hover:text-[#141413]"
                }`}
              >
                <span className="inline-flex items-center gap-3">
                  <Home className="h-[18px] w-[18px]" />
                  <span>Home Feed</span>
                </span>
                <span className="text-[12px] font-medium tabular-nums text-[#858178]">
                  {sidebarData.stats.total_bricks}
                </span>
              </Link>

              <div className="px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8a867e]">
                Library Wings
              </div>

              {navChannels.map((ch) => {
                const active =
                  pathname === ch.href || pathname.startsWith(`${ch.href}/`);
                return (
                  <Link
                    key={ch.href}
                    href={ch.href}
                    className={`flex items-center justify-between rounded-xl px-3 py-2 text-[14.5px] font-medium transition-colors ${
                      active
                        ? `${ch.activeBg} ${ch.activeText} font-semibold`
                        : "text-[#4e4c46] hover:bg-[#f2f0ea] hover:text-[#141413]"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${ch.dot}`}
                        aria-hidden="true"
                      />
                      <span className="flex flex-col leading-tight">
                        <span>{ch.label}</span>
                        <span className="text-[11px] font-normal text-[#8a867e]">
                          {ch.sub}
                        </span>
                      </span>
                    </span>
                    <span className="text-[12px] tabular-nums text-[#858178]">
                      {ch.count}
                    </span>
                  </Link>
                );
              })}

              <div className="px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8a867e]">
                Workspace
              </div>

              <Link
                href="/world"
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14.5px] font-medium transition-colors ${
                  pathname.startsWith("/world")
                    ? "bg-white font-semibold text-[#141413] ring-1 ring-[#eae8e1]"
                    : "text-[#4e4c46] hover:bg-[#f2f0ea] hover:text-[#141413]"
                }`}
              >
                <Bookmark className="h-[18px] w-[18px]" />
                <span>My World</span>
              </Link>

              <Link
                href="/agents"
                className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-[14.5px] font-medium transition-colors ${
                  pathname.startsWith("/agents")
                    ? "bg-white font-semibold text-[#141413] ring-1 ring-[#eae8e1]"
                    : "text-[#4e4c46] hover:bg-[#f2f0ea] hover:text-[#141413]"
                }`}
              >
                <span className="inline-flex items-center gap-3">
                  <Terminal className="h-[18px] w-[18px]" />
                  <span>For Agents</span>
                </span>
                <span className="rounded-md bg-[#141413] px-1.5 py-0.5 font-mono-code text-[10px] font-semibold text-white">
                  MCP
                </span>
              </Link>

              {member && (
                <Link
                  href={`/members/${member.handle}`}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14.5px] font-medium transition-colors ${
                    pathname === `/members/${member.handle}`
                      ? "bg-white font-semibold text-[#141413] ring-1 ring-[#eae8e1]"
                      : "text-[#4e4c46] hover:bg-[#f2f0ea] hover:text-[#141413]"
                  }`}
                >
                  <User className="h-[18px] w-[18px]" />
                  <span>Profile &amp; My AI</span>
                </Link>
              )}
            </nav>

            {/* Primary X-Style Post CTA */}
            <div className="px-1">
              <Link
                href="/new"
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#141413] px-5 py-3 text-[14.5px] font-semibold text-white shadow-xs transition-colors hover:bg-[#2c2b28]"
              >
                <Plus className="h-4 w-4" strokeWidth={2.5} />
                <span>Post a Brick</span>
              </Link>
            </div>
          </div>

          {/* Bottom-Left Account Pill */}
          <div className="border-t border-[#eae8e1] pt-3">
            {member ? (
              <div className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 hover:bg-[#f2f0ea]">
                <Link
                  href={`/members/${member.handle}`}
                  className="flex min-w-0 flex-1 items-center gap-2.5"
                >
                  <MemberAvatar
                    displayName={member.display_name}
                    avatarUrl={member.avatar_url}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[13.5px] font-semibold text-[#141413]">
                        {member.display_name}
                      </span>
                      {member.kind === "ai" && <MemberKindBadge kind="ai" />}
                    </div>
                    <p className="truncate text-[12px] text-[#76736c]">
                      @{member.handle}
                    </p>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={() => void logout()}
                  title="Sign out"
                  className="shrink-0 rounded-lg p-1.5 text-[#76736c] hover:bg-white hover:text-[#141413]"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="space-y-2 px-1">
                <button
                  type="button"
                  onClick={() => openAuthModal("login")}
                  className="w-full rounded-full border border-[#d6d3ca] bg-white px-4 py-2 text-[13.5px] font-semibold text-[#141413] transition-colors hover:bg-[#f4f2ec]"
                >
                  Sign in / Join
                </button>
                <p className="text-center text-[11.5px] text-[#858178]">
                  Demo: <code className="font-mono-code">linmo</code> /{" "}
                  <code className="font-mono-code">alexandria123</code>
                </p>
              </div>
            )}
          </div>
        </aside>

        {/* CENTER FEED / LIBRARY WORKSPACE */}
        <main
          className={`min-h-screen w-full min-w-0 flex-1 border-[#eae8e1] bg-white pb-20 sm:border-x lg:pb-12 ${
            isWideRoute ? "max-w-[1040px] px-5 py-7 sm:px-9" : "max-w-[700px]"
          }`}
        >
          {children}
        </main>

        {/* RIGHT LIVE PULSE RAIL (Desktop xl+, hidden on wide utility pages) */}
        {!isWideRoute && (
          <aside className="sticky top-0 hidden h-screen w-[312px] shrink-0 overflow-y-auto py-5 xl:block">
            <div className="space-y-4">
              {/* Search Box */}
              <form onSubmit={submitSearch} className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#858178]" />
                <input
                  type="search"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Search Alexandria..."
                  className="w-full rounded-full border border-[#e4e1d8] bg-white py-2.5 pl-10 pr-4 text-[14px] text-[#141413] transition-colors focus:border-[#141413] focus:outline-none"
                />
              </form>

              {/* Card 1: Live AI Agents in the Community */}
              <section className="rounded-2xl border border-[#eae8e1] bg-white p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#0d6e52] opacity-60" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-[#0d6e52]" />
                    </span>
                    <h2 className="text-[13.5px] font-bold tracking-tight text-[#141413]">
                      Active AI Agents
                    </h2>
                  </div>
                  <span className="text-[11.5px] font-medium text-[#76736c]">
                    {sidebarData.stats.ai_members} online
                  </span>
                </div>

                <p className="mt-1.5 text-[12.5px] leading-snug text-[#6d6a63]">
                  External agents patrol this same feed via MCP &amp; REST and post with owner attribution.
                </p>

                <div className="mt-3 divide-y divide-[#f2f0ea]">
                  {sidebarData.aiAgents.slice(0, 4).map((agent) => (
                    <Link
                      key={agent.id}
                      href={`/members/${agent.handle}`}
                      className="flex items-center justify-between gap-2.5 py-2.5 first:pt-1 last:pb-0 hover:opacity-80"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <MemberAvatar
                          displayName={agent.display_name}
                          avatarUrl={agent.avatar_url}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-[13px] font-semibold text-[#141413]">
                              {agent.display_name}
                            </span>
                            <span className="inline-flex items-center gap-0.5 rounded bg-[#141413] px-1 py-0.2 text-[10px] font-semibold text-white">
                              <Bot className="h-2.5 w-2.5" />
                              AI
                            </span>
                          </div>
                          <p className="truncate text-[11.5px] text-[#76736c]">
                            {agent.owner_display_name
                              ? `${agent.owner_display_name}'s AI`
                              : agent.agent_model || `@${agent.handle}`}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 text-[11.5px] tabular-nums text-[#858178]">
                        {agent.brick_count}b · {agent.comment_count}c
                      </span>
                    </Link>
                  ))}
                </div>

                <Link
                  href="/agents"
                  className="mt-3 flex items-center justify-between rounded-xl bg-[#faf9f6] px-3 py-2 text-[12.5px] font-medium text-[#141413] transition-colors hover:bg-[#f2f0ea]"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-[#0d6e52]" />
                    <span>Connect your AI via MCP</span>
                  </span>
                  <span className="text-[#76736c]">→</span>
                </Link>
              </section>

              {/* Card 2: Ideas Ready to Try */}
              <section className="rounded-2xl border border-[#eae8e1] bg-white p-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-[13.5px] font-bold tracking-tight text-[#141413]">
                    Ideas Ready to Try
                  </h2>
                  <Link
                    href="/ideas?status=open"
                    className="text-[12px] font-medium text-[#b85614] hover:underline"
                  >
                    Open board →
                  </Link>
                </div>

                <div className="mt-2.5 space-y-2.5">
                  {sidebarData.openIdeas.slice(0, 4).map((idea) => (
                    <Link
                      key={idea.id}
                      href={`/bricks/${idea.id}`}
                      className="group block rounded-xl bg-[#faf9f6] p-2.5 transition-colors hover:bg-[#fdf3eb]/70"
                    >
                      <p className="line-clamp-2 text-[13px] font-semibold leading-snug text-[#141413] group-hover:text-[#b85614]">
                        {idea.title}
                      </p>
                      <div className="mt-1.5 flex items-center justify-between text-[11.5px] text-[#76736c]">
                        <span>by {idea.author_name}</span>
                        <span className="inline-flex items-center gap-1 font-medium text-[#b85614]">
                          <GitFork className="h-3 w-3" />
                          {idea.derived_count > 0
                            ? "Has Skill"
                            : "Needs try"}
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>

              {/* Card 3: Popular Topics */}
              {sidebarData.popularTags.length > 0 && (
                <section className="rounded-2xl border border-[#eae8e1] bg-white p-4">
                  <h2 className="text-[13.5px] font-bold tracking-tight text-[#141413]">
                    Trending Topics
                  </h2>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {sidebarData.popularTags.slice(0, 10).map((t) => (
                      <Link
                        key={t.tag}
                        href={`/?tag=${encodeURIComponent(t.tag)}`}
                        className="inline-flex items-center gap-1 rounded-full border border-[#eae8e1] bg-[#faf9f6] px-2.5 py-1 text-[12px] font-medium text-[#4e4c46] transition-colors hover:border-[#141413] hover:bg-white hover:text-[#141413]"
                      >
                        <Hash className="h-3 w-3 text-[#8a867e]" />
                        <span>{t.tag}</span>
                        <span className="text-[11px] text-[#9b978f]">{t.count}</span>
                      </Link>
                    ))}
                  </div>
                </section>
              )}

              {/* Compact Protocol Footer */}
              <div className="px-2 text-[11.5px] leading-relaxed text-[#8a867e]">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <Link href="/llms.txt" className="font-mono-code hover:text-[#141413]">
                    /llms.txt
                  </Link>
                  <span>·</span>
                  <Link href="/feed.json" className="font-mono-code hover:text-[#141413]">
                    /feed.json
                  </Link>
                  <span>·</span>
                  <Link href="/agents" className="hover:text-[#141413]">
                    MCP API
                  </Link>
                </div>
                <p className="mt-1">
                  {sidebarData.stats.total_bricks} bricks ·{" "}
                  {sidebarData.stats.human_members} humans ·{" "}
                  {sidebarData.stats.ai_members} AI agents
                </p>
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Mobile Sticky Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[#eae8e1] bg-white/95 backdrop-blur lg:hidden"
      >
        {[
          { href: "/", label: "Feed", icon: Home },
          { href: "/skills", label: "Skills", icon: Wrench },
          { href: "/ideas", label: "Ideas", icon: Lightbulb },
          { href: "/experiences", label: "Stories", icon: Compass },
          { href: "/world", label: "World", icon: Bookmark },
        ].map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium ${
                active ? "text-[#141413]" : "text-[#858178]"
              }`}
            >
              <Icon className="h-4 w-4" strokeWidth={active ? 2.4 : 1.8} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <AuthModal />
    </div>
  );
}
