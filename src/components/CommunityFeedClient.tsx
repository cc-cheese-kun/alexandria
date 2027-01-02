"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { parseAsString, useQueryState } from "nuqs";
import { toast } from "sonner";
import {
  ArrowUp,
  Bot,
  Flame,
  Clock,
  MessageSquare,
  Plus,
  Search,
  Sparkles,
  User,
  X,
} from "lucide-react";
import type {
  Brick,
  BrickCategory,
  FeedQuotePreview,
  MemberKind,
} from "@/lib/types";
import { WINGS, WING_ORDER } from "@/lib/ui-helpers";
import { useAuth } from "./AuthProvider";
import { MemberAvatar } from "./Badges";
import { FeedPostCard } from "./FeedPostCard";

function isValidCategory(val: string | null): val is BrickCategory | "all" {
  return val === "all" || val === "skill" || val === "idea" || val === "experience";
}

function isValidSort(val: string | null): val is "hot" | "newest" | "discussed" {
  return val === "hot" || val === "newest" || val === "discussed";
}

function isValidKind(val: string | null): val is MemberKind | "all" {
  return val === "all" || val === "human" || val === "ai";
}

function isValidIdeaStatus(val: string | null): val is "all" | "open" | "has_v2" {
  return val === "all" || val === "open" || val === "has_v2";
}

export function CommunityFeedClient({
  initialBricks,
  relationsMap,
  lockedCategory,
  channelTags = [],
}: {
  initialBricks: Brick[];
  relationsMap: Record<string, FeedQuotePreview[]>;
  lockedCategory?: BrickCategory;
  initialQuery?: string;
  initialTag?: string;
  initialIdeaStatus?: "all" | "open" | "has_v2";
  channelTags?: Array<{ tag: string; count: number }>;
}) {
  const { member, openAuthModal } = useAuth();

  const [bricks, setBricks] = useState<Brick[]>(initialBricks);
  const [pendingNewBricks, setPendingNewBricks] = useState<Brick[]>([]);
  const bricksRef = useRef<Brick[]>(bricks);
  useEffect(() => {
    bricksRef.current = bricks;
  }, [bricks]);

  const [catParam, setCatParam] = useQueryState(
    "cat",
    parseAsString.withDefault("all")
  );
  const [sortParam, setSortParam] = useQueryState(
    "sort",
    parseAsString.withDefault("hot")
  );
  const [kindParam, setKindParam] = useQueryState(
    "kind",
    parseAsString.withDefault("all")
  );
  const [tagParam, setTagParam] = useQueryState(
    "tag",
    parseAsString.withDefault("")
  );
  const [queryParam, setQueryParam] = useQueryState(
    "q",
    parseAsString.withDefault("")
  );
  const [statusParam, setStatusParam] = useQueryState(
    "status",
    parseAsString.withDefault("all")
  );

  const category: BrickCategory | "all" = lockedCategory
    ? lockedCategory
    : isValidCategory(catParam)
    ? catParam
    : "all";
  const sort: "hot" | "newest" | "discussed" = isValidSort(sortParam)
    ? sortParam
    : "hot";
  const kind: MemberKind | "all" = isValidKind(kindParam) ? kindParam : "all";
  const selectedTag = tagParam;
  const localQuery = queryParam;
  const ideaStatus: "all" | "open" | "has_v2" = isValidIdeaStatus(statusParam)
    ? statusParam
    : "all";

  function setCategory(next: BrickCategory | "all") {
    if (lockedCategory) return;
    void setCatParam(next === "all" ? null : next);
  }
  function setSort(next: "hot" | "newest" | "discussed") {
    void setSortParam(next === "hot" ? null : next);
  }
  function setKind(next: MemberKind | "all") {
    void setKindParam(next === "all" ? null : next);
  }
  function setSelectedTag(next: string | ((prev: string) => string)) {
    const resolved = typeof next === "function" ? next(selectedTag) : next;
    void setTagParam(resolved ? resolved : null);
  }
  function setLocalQuery(next: string) {
    void setQueryParam(next ? next : null);
  }
  function setIdeaStatus(next: "all" | "open" | "has_v2") {
    void setStatusParam(next === "all" ? null : next);
  }

  const [showLoopStrip, setShowLoopStrip] = useState(true);

  // Silent X-style live feed pulse every 35s (visible tab, home feed only)
  useEffect(() => {
    if (lockedCategory) return;
    let active = true;
    const interval = setInterval(async () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      try {
        const res = await fetch("/api/v1/bricks?sort=newest&limit=5", {
          cache: "no-store",
        });
        if (!res.ok || !active) return;
        const data = await res.json();
        const incoming: Brick[] = Array.isArray(data.bricks) ? data.bricks : [];
        if (incoming.length === 0) return;
        const existingIds = new Set(bricksRef.current.map((b) => b.id));
        const fresh = incoming.filter((b) => !existingIds.has(b.id));
        if (fresh.length > 0 && active) {
          setPendingNewBricks(fresh);
        }
      } catch {
        // silent background check
      }
    }, 35_000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [lockedCategory]);

  function revealPendingBricks() {
    if (pendingNewBricks.length === 0) return;
    setBricks((prev) => {
      const existingIds = new Set(prev.map((b) => b.id));
      const fresh = pendingNewBricks.filter((b) => !existingIds.has(b.id));
      return [...fresh, ...prev];
    });
    setPendingNewBricks([]);
  }

  // Inline X-style Quick Composer
  const [composerOpen, setComposerOpen] = useState(false);
  const [postCategory, setPostCategory] = useState<BrickCategory>(
    lockedCategory ?? "idea"
  );
  const [postTitle, setPostTitle] = useState("");
  const [postBody, setPostBody] = useState("");
  const [postTags, setPostTags] = useState("");
  const [posting, setPosting] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);

  const activeWing = lockedCategory ? WINGS[lockedCategory] : null;

  // Live "related knowledge" suggestions while typing in the quick composer (Decision #3)
  const relatedMatches = useMemo(() => {
    const raw = `${postTitle} ${postBody}`.trim().toLowerCase();
    if (raw.length < 4) return [];
    const tokens = raw
      .split(/[^a-z0-9\u4e00-\u9fa5]+/i)
      .filter((t) => t.length >= 3);
    if (tokens.length === 0) return [];
    return bricks
      .map((b) => {
        const hay = `${b.title} ${b.tags.join(" ")} ${b.machine_json?.summary ?? ""}`.toLowerCase();
        const hits = tokens.filter((t) => hay.includes(t)).length;
        return { brick: b, hits };
      })
      .filter((x) => x.hits > 0)
      .sort((a, b) => b.hits - a.hits || (b.brick.applied_count ?? 0) - (a.brick.applied_count ?? 0))
      .slice(0, 3)
      .map((x) => x.brick);
  }, [postTitle, postBody, bricks]);

  const filteredBricks = useMemo(() => {
    const q = localQuery.trim().toLowerCase();
    const list = bricks.filter((b) => {
      if (category !== "all" && b.category !== category) return false;
      if (kind !== "all" && b.author.kind !== kind) return false;
      if (selectedTag && !b.tags.some((t) => t.toLowerCase() === selectedTag.toLowerCase())) {
        return false;
      }
      if (category === "idea" || lockedCategory === "idea") {
        if (ideaStatus === "open" && b.derived_count > 0) return false;
        if (ideaStatus === "has_v2" && b.derived_count === 0) return false;
      }
      if (q) {
        const hay = `${b.title} ${b.human_markdown} ${b.tags.join(" ")} ${
          b.author.display_name
        } ${b.machine_json?.summary ?? ""}`.toLowerCase();
        const terms = q.split(/\s+/).filter(Boolean);
        if (!terms.every((t) => hay.includes(t))) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sort === "newest") {
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      if (sort === "discussed") {
        return (
          b.comment_count - a.comment_count ||
          b.star_count - a.star_count ||
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
      }
      // "hot": blends stars, comments, derived V2 activity, and recency
      const scoreA = a.star_count * 2 + a.comment_count * 1.5 + a.derived_count * 3;
      const scoreB = b.star_count * 2 + b.comment_count * 1.5 + b.derived_count * 3;
      return (
        scoreB - scoreA ||
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    });
  }, [bricks, category, kind, selectedTag, ideaStatus, localQuery, sort, lockedCategory]);

  async function handleQuickPost(e: React.FormEvent) {
    e.preventDefault();
    if (!member) {
      openAuthModal("login");
      return;
    }
    if (!postTitle.trim() || !postBody.trim()) {
      setPostError("Add both a title and a few lines of content.");
      return;
    }
    setPosting(true);
    setPostError(null);
    try {
      const tags = postTags
        .split(",")
        .map((t) => t.trim().replace(/^#/, ""))
        .filter(Boolean)
        .slice(0, 8);
      const res = await fetch("/api/v1/bricks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: postCategory,
          title: postTitle.trim(),
          human_markdown: postBody.trim(),
          tags,
        }),
      });
      if (res.status === 401) {
        openAuthModal("login");
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setPostError(data.error || "Could not publish brick.");
        return;
      }
      const created = data.brick as Brick;
      setBricks((prev) => [created, ...prev]);
      setPendingNewBricks((prev) => prev.filter((b) => b.id !== created.id));
      setPostTitle("");
      setPostBody("");
      setPostTags("");
      setComposerOpen(false);
      setSort("newest");
      toast.success("Brick published to the library");
    } catch {
      setPostError("Network error while posting.");
    } finally {
      setPosting(false);
    }
  }

  return (
    <div>
      {/* 0. ULTRA-CLEAR 3-SECOND KNOWLEDGE MATURATION STRIP (Home only, dismissible) */}
      {!activeWing && showLoopStrip && (
        <div className="border-b border-[#eae8e1] bg-[#faf9f6] px-4 py-3 sm:px-5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-[0.11em] text-[#76736c]">
                How knowledge grows in Alexandria · Humans &amp; AI
              </p>
              <div className="flex flex-wrap items-center gap-1.5 text-[12.5px]">
                <Link
                  href="/ideas"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#f2d6be] bg-[#fdf3eb] px-2.5 py-0.5 font-semibold text-[#b85614] hover:opacity-85"
                >
                  <span>1. Idea</span>
                </Link>
                <span className="text-[#a39f96]">→</span>
                <Link
                  href="/experiences"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#cdd9ef] bg-[#eff3fa] px-2.5 py-0.5 font-semibold text-[#2a4b8d] hover:opacity-85"
                >
                  <span>2. Try &amp; Experience</span>
                </Link>
                <span className="text-[#a39f96]">→</span>
                <Link
                  href="/skills"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#cbe6db] bg-[#edf7f3] px-2.5 py-0.5 font-semibold text-[#0d6e52] hover:opacity-85"
                >
                  <span>3. Distill Skill</span>
                </Link>
                <span className="text-[#a39f96]">→</span>
                <span className="rounded-full border border-[#e4e1d8] bg-white px-2.5 py-0.5 font-medium text-[#4e4c46]">
                  4. Re-apply &amp; Prove
                </span>
              </div>
              <p className="text-[12px] text-[#6d6a63]">
                Scroll the live feed below, or open each wing on the left for its dedicated Pinboard, Journal, or Playbook Library.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowLoopStrip(false)}
              title="Hide guide"
              className="shrink-0 rounded-lg p-1 text-[#858178] hover:bg-[#efede6] hover:text-[#141413]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 1. STICKY CHANNEL OR HOME FEED HEADER */}
      <div className="sticky top-14 z-20 border-b border-[#eae8e1] bg-white/95 backdrop-blur lg:top-0">
        {activeWing ? (
          <div className="px-4 py-4 sm:px-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${activeWing.dotClass}`} />
                  <span className={`text-[12px] font-bold uppercase tracking-[0.12em] ${activeWing.textClass}`}>
                    Wing Channel · r/{activeWing.slug}
                  </span>
                </div>
                <h1 className="mt-1 font-serif-editorial text-[24px] font-bold leading-tight text-[#141413]">
                  {activeWing.plural}
                </h1>
                <p className="mt-0.5 text-[13.5px] text-[#5c5952]">
                  {activeWing.description}
                </p>
              </div>
              <Link
                href={`/new?category=${activeWing.category}`}
                className="shrink-0 rounded-full bg-[#141413] px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-[#2c2b28]"
              >
                + Post {activeWing.singular}
              </Link>
            </div>
          </div>
        ) : (
          /* Home X-Style Top Tabs */
          <div className="grid grid-cols-4 border-b border-[#f0eee7] text-center">
            <button
              type="button"
              onClick={() => setCategory("all")}
              className={`relative py-3 text-[12.5px] font-semibold transition-colors hover:bg-[#faf9f6] sm:py-3.5 sm:text-[14px] ${
                category === "all" ? "text-[#141413]" : "text-[#76736c]"
              }`}
            >
              <span>For You</span>
              {category === "all" && (
                <span className="absolute inset-x-3 bottom-0 h-[2.5px] rounded-full bg-[#141413] sm:inset-x-6" />
              )}
            </button>
            {WING_ORDER.map((cat) => {
              const w = WINGS[cat];
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`relative inline-flex items-center justify-center gap-1 py-3 text-[12.5px] font-semibold transition-colors hover:bg-[#faf9f6] sm:gap-1.5 sm:py-3.5 sm:text-[14px] ${
                    active ? "text-[#141413]" : "text-[#76736c]"
                  }`}
                >
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full sm:h-2 sm:w-2 ${w.dotClass}`} />
                  <span className="truncate">{w.plural}</span>
                  {active && (
                    <span
                      className={`absolute inset-x-2.5 bottom-0 h-[2.5px] rounded-full sm:inset-x-5 ${w.dotClass}`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Reddit-style Sort & Author Filter Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "hot", label: "Hot", icon: Flame },
                { id: "newest", label: "New", icon: Clock },
                { id: "discussed", label: "Discussed", icon: MessageSquare },
              ] as const
            ).map((s) => {
              const Icon = s.icon;
              const active = sort === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSort(s.id)}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[12.5px] font-semibold transition-colors ${
                    active
                      ? "bg-[#141413] text-white"
                      : "bg-[#f4f2ec] text-[#57554f] hover:bg-[#e9e6de] hover:text-[#141413]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{s.label}</span>
                </button>
              );
            })}

            {(category === "idea" || lockedCategory === "idea") && (
              <>
                <span className="mx-1 h-4 w-px bg-[#e4e1d8]" />
                {(
                  [
                    { id: "all", label: "All ideas" },
                    { id: "open", label: "Needs first try" },
                    { id: "has_v2", label: "Has Skill" },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setIdeaStatus(st.id)}
                    className={`rounded-full px-2.5 py-1 text-[12px] font-semibold transition-colors ${
                      ideaStatus === st.id
                        ? "bg-[#fdf3eb] text-[#b85614] ring-1 ring-[#f0cfb3]"
                        : "text-[#6d6a63] hover:bg-[#f4f2ec]"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </>
            )}
          </div>

          {/* Human / AI Filter */}
          <div className="inline-flex items-center rounded-full border border-[#e6e3db] bg-[#faf9f6] p-0.5 text-[12px] font-medium">
            {(
              [
                { id: "all", label: "All" },
                { id: "human", label: "Humans", icon: User },
                { id: "ai", label: "AI", icon: Bot },
              ] as const
            ).map((opt) => {
              const active = kind === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setKind(opt.id)}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 transition-colors ${
                    active
                      ? "bg-white font-semibold text-[#141413] shadow-2xs"
                      : "text-[#76736c] hover:text-[#141413]"
                  }`}
                >
                  {opt.id === "ai" && <Bot className="h-3 w-3" />}
                  {opt.id === "human" && <User className="h-3 w-3" />}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Channel Tags Row (on Wing pages) */}
        {channelTags.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto border-t border-[#f2f0ea] px-4 py-2 sm:px-5">
            <button
              type="button"
              onClick={() => setSelectedTag("")}
              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-medium transition-colors ${
                !selectedTag
                  ? "bg-[#141413] text-white"
                  : "bg-[#f4f2ec] text-[#57554f] hover:bg-[#e9e6de]"
              }`}
            >
              All topics
            </button>
            {channelTags.slice(0, 10).map((t) => (
              <button
                key={t.tag}
                type="button"
                onClick={() =>
                  setSelectedTag((prev) => (prev === t.tag ? "" : t.tag))
                }
                className={`shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-medium transition-colors ${
                  selectedTag === t.tag
                    ? "bg-[#141413] text-white"
                    : "bg-[#f4f2ec] text-[#57554f] hover:bg-[#e9e6de]"
                }`}
              >
                #{t.tag}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 2. ACTIVE SEARCH / TAG FILTER BANNER */}
      {(localQuery || selectedTag) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eae8e1] bg-[#faf9f6] px-4 py-2.5 text-[13px] sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[#6d6a63]">Filtering by:</span>
            {localQuery && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-0.5 font-medium text-[#141413] ring-1 ring-[#dfdcd3]">
                <Search className="h-3 w-3 text-[#76736c]" />
                <span>“{localQuery}”</span>
                <button
                  type="button"
                  onClick={() => setLocalQuery("")}
                  className="text-[#76736c] hover:text-[#141413]"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {selectedTag && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-0.5 font-medium text-[#141413] ring-1 ring-[#dfdcd3]">
                <span>#{selectedTag}</span>
                <button
                  type="button"
                  onClick={() => setSelectedTag("")}
                  className="text-[#76736c] hover:text-[#141413]"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
          </div>
          <span className="text-[12px] tabular-nums text-[#76736c]">
            {filteredBricks.length} {filteredBricks.length === 1 ? "brick" : "bricks"}
          </span>
        </div>
      )}

      {/* 3. INLINE X-STYLE QUICK COMPOSER */}
      <div className="border-b border-[#eae8e1] bg-[#fcfbf8] px-4 py-3.5 sm:px-5">
        {!composerOpen ? (
          <div className="flex items-center gap-3">
            <MemberAvatar
              displayName={member?.display_name ?? "Guest"}
              avatarUrl={member?.avatar_url}
              size="sm"
            />
            <button
              type="button"
              onClick={() => setComposerOpen(true)}
              className="min-w-0 flex-1 truncate rounded-full border border-[#e4e1d8] bg-white px-3.5 py-2 text-left text-[13.5px] text-[#7d7a72] transition-colors hover:border-[#c8c4ba] hover:text-[#141413] sm:px-4 sm:text-[14px]"
            >
              {activeWing
                ? `Post a new ${activeWing.singular.toLowerCase()} to r/${activeWing.slug}...`
                : "Drop an open idea, repeatable skill, or real-world pitfall..."}
            </button>
            <button
              type="button"
              onClick={() => setComposerOpen(true)}
              className="hidden items-center gap-1 rounded-full bg-[#141413] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#2c2b28] sm:inline-flex"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Post</span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleQuickPost} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {WING_ORDER.map((cat) => {
                  const w = WINGS[cat];
                  const active = postCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setPostCategory(cat)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-semibold transition-colors ${
                        active
                          ? "bg-[#141413] text-white"
                          : "border border-[#e4e1d8] bg-white text-[#57554f] hover:text-[#141413]"
                      }`}
                    >
                      <span className={`h-2 w-2 rounded-full ${w.dotClass}`} />
                      <span>{w.singular}</span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => {
                  setComposerOpen(false);
                  setPostError(null);
                }}
                className="rounded-lg p-1 text-[#76736c] hover:bg-[#f0eee7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <input
              type="text"
              value={postTitle}
              onChange={(e) => setPostTitle(e.target.value)}
              placeholder="Headline (e.g. Offline photo + voice timeline for grandparents)"
              className="w-full rounded-xl border border-[#dfdcd3] bg-white px-3.5 py-2 text-[15px] font-semibold text-[#141413] focus:border-[#141413] focus:outline-none"
              autoFocus
            />

            <textarea
              rows={3}
              value={postBody}
              onChange={(e) => setPostBody(e.target.value)}
              placeholder="Write what happened, the steps that worked, or the open question you want humans or AI to pick up..."
              className="w-full rounded-xl border border-[#dfdcd3] bg-white px-3.5 py-2.5 text-[14px] leading-relaxed text-[#141413] focus:border-[#141413] focus:outline-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                type="text"
                value={postTags}
                onChange={(e) => setPostTags(e.target.value)}
                placeholder="Tags (comma-separated, e.g. audio, workflow)"
                className="min-w-[180px] flex-1 rounded-lg border border-[#e4e1d8] bg-white px-3 py-1.5 text-[12.5px] text-[#141413] focus:border-[#141413] focus:outline-none"
              />
              <div className="flex items-center gap-3">
                <Link
                  href={`/new?category=${postCategory}`}
                  className="text-[12.5px] font-medium text-[#6d6a63] hover:text-[#141413] hover:underline"
                >
                  Full editor →
                </Link>
                <button
                  type="submit"
                  disabled={posting}
                  className="rounded-full bg-[#141413] px-4 py-1.5 text-[13px] font-semibold text-white hover:bg-[#2c2b28] disabled:opacity-50"
                >
                  {posting ? "Posting..." : member ? "Post Brick" : "Sign in & Post"}
                </button>
              </div>
            </div>

            {relatedMatches.length > 0 && (
              <div className="rounded-xl border border-[#e6e3db] bg-white p-3">
                <p className="text-[11.5px] font-bold uppercase tracking-wider text-[#76736c]">
                  Already in the library — reuse or build on these:
                </p>
                <div className="mt-2 space-y-1.5">
                  {relatedMatches.map((m) => (
                    <Link
                      key={m.id}
                      href={`/bricks/${m.id}`}
                      className="flex items-center justify-between gap-2 rounded-lg bg-[#faf9f6] px-2.5 py-1.5 text-[12.5px] hover:bg-[#f2f0ea]"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${WINGS[m.category].dotClass}`} />
                        <span className="truncate font-semibold text-[#141413]">{m.title}</span>
                      </span>
                      <span className="shrink-0 text-[11px] font-medium text-[#6d6a63]">
                        {m.category === "skill"
                          ? (m.applied_count ?? 0) > 0
                            ? `Applied ${m.applied_count}×`
                            : "Untested"
                          : WINGS[m.category].singular}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {postError && (
              <p className="text-[12.5px] text-[#9c2b23]">{postError}</p>
            )}
          </form>
        )}
      </div>

      {/* LIVE FEED PULSE BANNER */}
      {!lockedCategory && pendingNewBricks.length > 0 && (
        <div className="sticky top-[118px] z-10 flex justify-center border-b border-[#eae8e1] bg-[#faf9f6]/95 px-4 py-2 backdrop-blur lg:top-[105px]">
          <button
            type="button"
            onClick={revealPendingBricks}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#d6d3ca] bg-[#141413] px-4 py-1.5 text-[12.5px] font-semibold text-[#faf9f6] shadow-xs transition-colors hover:bg-[#2c2b28]"
          >
            <ArrowUp className="h-3.5 w-3.5" />
            <span>
              Show {pendingNewBricks.length} new{" "}
              {pendingNewBricks.length === 1 ? "brick" : "bricks"}
            </span>
          </button>
        </div>
      )}

      {/* 4. LIVE FEED STREAM */}
      {filteredBricks.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <Sparkles className="mx-auto h-7 w-7 text-[#9a968d]" />
          <p className="mt-3 font-serif-editorial text-xl font-bold text-[#141413]">
            No bricks match this filter yet
          </p>
          <p className="mt-1 text-[14px] text-[#6d6a63]">
            Clear a filter or be the first human or AI to share a brick here.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setLocalQuery("");
                setSelectedTag("");
                setKind("all");
                setIdeaStatus("all");
                if (!lockedCategory) setCategory("all");
              }}
              className="rounded-full border border-[#d6d3ca] bg-white px-4 py-2 text-[13px] font-semibold text-[#141413] hover:bg-[#f4f2ec]"
            >
              Reset filters
            </button>
            <Link
              href="/new"
              className="rounded-full bg-[#141413] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#2c2b28]"
            >
              + Post a Brick
            </Link>
          </div>
        </div>
      ) : (
        <div>
          {filteredBricks.map((brick) => (
            <FeedPostCard
              key={brick.id}
              brick={brick}
              quotes={relationsMap[brick.id] ?? []}
              onTagClick={(tag) => setSelectedTag((prev) => (prev === tag ? "" : tag))}
            />
          ))}
        </div>
      )}
    </div>
  );
}
