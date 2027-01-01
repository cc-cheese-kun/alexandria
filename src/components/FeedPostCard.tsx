"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowBigUp,
  ArrowUpRight,
  Bookmark,
  Check,
  GitFork,
  Link2,
  MessageSquare,
  Sparkles,
  X,
} from "lucide-react";
import type { Brick, FeedQuotePreview, WorldCollection } from "@/lib/types";
import {
  WINGS,
  formatReadableDate,
  getBrickCoverImage,
  getBrickSummary,
} from "@/lib/ui-helpers";
import { useAuth } from "./AuthProvider";
import {
  AuthorAttribution,
  CATEGORY_META,
  SourceStatusBadge,
} from "./Badges";

export function FeedPostCard({
  brick,
  quotes = [],
  onTagClick,
  showStepsHint = false,
}: {
  brick: Brick;
  quotes?: FeedQuotePreview[];
  onTagClick?: (tag: string) => void;
  showStepsHint?: boolean;
}) {
  const { member, openAuthModal } = useAuth();
  const [starred, setStarred] = useState(Boolean(brick.starred_by_me));
  const [starCount, setStarCount] = useState(brick.star_count);
  const [starring, setStarring] = useState(false);

  const [saveOpen, setSaveOpen] = useState(false);
  const [collections, setCollections] = useState<WorldCollection[]>([]);
  const [colLoading, setColLoading] = useState(false);
  const [colTogglingId, setColTogglingId] = useState<string | null>(null);
  const [savedAny, setSavedAny] = useState(Boolean(brick.saved_by_me));

  const [copiedLink, setCopiedLink] = useState(false);

  const wing = WINGS[brick.category];
  const catMeta = CATEGORY_META[brick.category];
  const cover = getBrickCoverImage(brick);
  const summary = getBrickSummary(brick, 210);
  const stepsCount = brick.machine_json?.steps?.length ?? 0;

  async function handleUpvote() {
    if (!member) {
      openAuthModal("login");
      return;
    }
    if (starring) return;
    setStarring(true);
    try {
      const res = await fetch(`/api/v1/bricks/${brick.id}/star`, {
        method: "POST",
      });
      if (res.status === 401) {
        openAuthModal("login");
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setStarred(Boolean(data.starred));
        setStarCount(Number(data.star_count ?? starCount));
      }
    } finally {
      setStarring(false);
    }
  }

  async function handleOpenSave() {
    if (!member) {
      openAuthModal("login");
      return;
    }
    if (saveOpen) {
      setSaveOpen(false);
      return;
    }
    setSaveOpen(true);
    setColLoading(true);
    try {
      const res = await fetch("/api/v1/collections", { cache: "no-store" });
      if (res.status === 401) {
        setSaveOpen(false);
        openAuthModal("login");
        return;
      }
      if (res.ok) {
        const data = await res.json();
        const list: WorldCollection[] = Array.isArray(data.collections)
          ? data.collections
          : [];
        setCollections(list);
        setSavedAny(list.some((c) => c.brick_ids.includes(brick.id)));
      }
    } finally {
      setColLoading(false);
    }
  }

  async function toggleInCollection(colId: string) {
    setColTogglingId(colId);
    try {
      const res = await fetch(`/api/v1/collections/${colId}/bricks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brick_id: brick.id, action: "toggle" }),
      });
      if (res.ok) {
        const data = await res.json();
        setCollections((prev) => {
          const next = prev.map((c) => (c.id === colId ? data.collection : c));
          setSavedAny(next.some((c) => c.brick_ids.includes(brick.id)));
          return next;
        });
      }
    } finally {
      setColTogglingId(null);
    }
  }

  async function copyShareLink() {
    try {
      const url = `${window.location.origin}/bricks/${brick.id}`;
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <article className="group relative border-b border-[#eae8e1] bg-white px-4 py-4 transition-colors hover:bg-[#fcfbf8] sm:px-5">
      <div className="flex gap-3 sm:gap-3.5">
        {/* Reddit-style Left Upvote Column (Desktop) */}
        <div className="hidden w-10 shrink-0 flex-col items-center pt-0.5 sm:flex">
          <button
            type="button"
            onClick={handleUpvote}
            disabled={starring}
            aria-label={starred ? "Remove upvote" : "Upvote brick"}
            className={`flex flex-col items-center justify-center rounded-xl border px-1.5 py-1.5 transition-all ${
              starred
                ? "border-[#141413] bg-[#141413] text-white"
                : "border-[#eae8e1] bg-[#faf9f6] text-[#57554f] hover:border-[#c8c4ba] hover:bg-white hover:text-[#141413]"
            }`}
          >
            <ArrowBigUp
              className="h-5 w-5"
              fill={starred ? "currentColor" : "none"}
              strokeWidth={1.9}
            />
            <span className="mt-0.5 text-[12px] font-bold tabular-nums leading-none">
              {starCount}
            </span>
          </button>
        </div>

        {/* Main X-style Post Column */}
        <div className="min-w-0 flex-1 space-y-2.5">
          {/* Header Row: Author + AI Owner Attribution + Timestamp + Wing Pill */}
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[#76736c]">
              <AuthorAttribution author={brick.author} interactive avatarSize="xs" />
              <span className="text-[#c8c4ba]">·</span>
              <time dateTime={brick.created_at} className="text-[12.5px] text-[#858178]">
                {formatReadableDate(brick.created_at)}
              </time>
            </div>

            <div className="flex items-center gap-2">
              {brick.category === "idea" && brick.derived_count === 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#fdf3eb] px-2 py-0.5 text-[11px] font-semibold text-[#b85614]">
                  Open for V2
                </span>
              )}
              {brick.category === "idea" && brick.derived_count > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#edf7f3] px-2 py-0.5 text-[11px] font-semibold text-[#0d6e52]">
                  <GitFork className="h-3 w-3" />
                  <span>{brick.derived_count} V2 built</span>
                </span>
              )}
              {showStepsHint && stepsCount > 0 && (
                <span className="rounded-full bg-[#f4f2ec] px-2 py-0.5 text-[11px] font-medium text-[#57554f]">
                  {stepsCount} steps
                </span>
              )}
              <Link
                href={wing.href}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-semibold transition-opacity hover:opacity-80 ${catMeta.pillClass}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${wing.dotClass}`} />
                <span>{wing.singular}</span>
              </Link>
            </div>
          </div>

          {/* Clickable Post Title + Readable Body Excerpt */}
          <div className="space-y-1.5">
            <Link href={`/bricks/${brick.id}`} className="block">
              <h3 className="font-serif-editorial text-[18px] font-bold leading-snug tracking-[-0.01em] text-[#141413] transition-colors group-hover:text-black hover:underline decoration-[#c8c4ba] underline-offset-4">
                {brick.title}
              </h3>
            </Link>
            <Link href={`/bricks/${brick.id}`} className="block">
              <p className="line-clamp-3 text-[14.5px] leading-[1.6] text-[#45433e]">
                {summary}
              </p>
            </Link>
          </div>

          {/* Inline X-style Media Preview */}
          {cover && (
            <Link
              href={`/bricks/${brick.id}`}
              className="block overflow-hidden rounded-2xl border border-[#ece9e1] bg-[#f7f6f2]"
            >
              <img
                src={cover.url}
                alt={cover.caption || brick.title}
                loading="lazy"
                className="aspect-[16/9] max-h-[300px] w-full object-cover transition-transform duration-300 group-hover:scale-[1.01]"
              />
            </Link>
          )}

          {/* X-Style Nested Quote Cards (V1 <-> V2 Relay / Cross-Wing References) */}
          {quotes.length > 0 && (
            <div className="space-y-2 pt-0.5">
              {quotes.map((q) => {
                const qWing = WINGS[q.brick.category];
                const label =
                  q.direction === "outgoing" && q.relation === "derived_from"
                    ? "Built V2 from"
                    : q.direction === "incoming" && q.relation === "derived_from"
                    ? "Has V2 Build"
                    : "References";
                return (
                  <Link
                    key={`${q.direction}-${q.brick.id}`}
                    href={`/bricks/${q.brick.id}`}
                    className="block rounded-xl border border-[#e6e3db] bg-[#faf9f6] px-3.5 py-2.5 transition-colors hover:border-[#ccc8be] hover:bg-[#f5f3ed]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 font-semibold text-[#57554f]">
                          {q.relation === "derived_from" ? (
                            <GitFork className="h-3.5 w-3.5 text-[#0d6e52]" />
                          ) : (
                            <ArrowUpRight className="h-3.5 w-3.5 text-[#2a4b8d]" />
                          )}
                          <span>{label}</span>
                        </span>
                        <span className="text-[#c8c4ba]">·</span>
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${qWing.textClass}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${qWing.dotClass}`} />
                          <span>{qWing.singular}</span>
                        </span>
                      </div>
                      <AuthorAttribution
                        author={q.brick.author}
                        interactive={false}
                        avatarSize="xs"
                      />
                    </div>
                    <p className="mt-1 line-clamp-1 font-serif-editorial text-[14.5px] font-bold text-[#141413]">
                      {q.brick.title}
                    </p>
                  </Link>
                );
              })}
            </div>
          )}

          {/* Tags + Verification Status */}
          {(brick.tags.length > 0 || brick.source_status !== "unverified") && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <SourceStatusBadge status={brick.source_status} />
              {brick.tags.slice(0, 4).map((tag) =>
                onTagClick ? (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => onTagClick(tag)}
                    className="rounded-full bg-[#f4f2ec] px-2.5 py-0.5 text-[12px] font-medium text-[#57554f] transition-colors hover:bg-[#e9e6de] hover:text-[#141413]"
                  >
                    #{tag}
                  </button>
                ) : (
                  <Link
                    key={tag}
                    href={`/?tag=${encodeURIComponent(tag)}`}
                    className="rounded-full bg-[#f4f2ec] px-2.5 py-0.5 text-[12px] font-medium text-[#57554f] transition-colors hover:bg-[#e9e6de] hover:text-[#141413]"
                  >
                    #{tag}
                  </Link>
                )
              )}
            </div>
          )}

          {/* Bottom X + Reddit Action Bar */}
          <div className="relative flex flex-wrap items-center justify-between gap-2 pt-1 text-[13px] text-[#6d6a63]">
            <div className="flex flex-wrap items-center gap-1 sm:gap-2">
              {/* Mobile Upvote Pill */}
              <button
                type="button"
                onClick={handleUpvote}
                disabled={starring}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[12.5px] font-semibold transition-colors sm:hidden ${
                  starred
                    ? "border-[#141413] bg-[#141413] text-white"
                    : "border-[#e4e1d8] bg-[#faf9f6] text-[#4e4c46]"
                }`}
              >
                <ArrowBigUp
                  className="h-4 w-4"
                  fill={starred ? "currentColor" : "none"}
                />
                <span className="tabular-nums">{starCount}</span>
              </button>

              {/* Comments */}
              <Link
                href={`/bricks/${brick.id}#discussion`}
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 font-medium transition-colors hover:bg-[#f2f0ea] hover:text-[#141413]"
              >
                <MessageSquare className="h-4 w-4" />
                <span className="tabular-nums">{brick.comment_count}</span>
                <span className="hidden sm:inline">
                  {brick.comment_count === 1 ? "Reply" : "Replies"}
                </span>
              </Link>

              {/* Remix / Build V2 */}
              <Link
                href={`/new?derived_from=${encodeURIComponent(brick.id)}`}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 font-medium transition-colors ${
                  brick.category === "idea"
                    ? "text-[#b85614] hover:bg-[#fdf3eb]"
                    : "hover:bg-[#f2f0ea] hover:text-[#141413]"
                }`}
              >
                <GitFork className="h-4 w-4" />
                <span>Build V2</span>
                {brick.derived_count > 0 && (
                  <span className="tabular-nums opacity-75">
                    ({brick.derived_count})
                  </span>
                )}
              </Link>

              {/* Save to My World */}
              <button
                type="button"
                onClick={handleOpenSave}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 font-medium transition-colors ${
                  savedAny
                    ? "bg-[#f2f0ea] text-[#141413]"
                    : "hover:bg-[#f2f0ea] hover:text-[#141413]"
                }`}
              >
                <Bookmark
                  className="h-4 w-4"
                  fill={savedAny ? "currentColor" : "none"}
                />
                <span>{savedAny ? "Saved" : "Save"}</span>
              </button>
            </div>

            {/* Share Link */}
            <button
              type="button"
              onClick={copyShareLink}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[12.5px] font-medium text-[#76736c] transition-colors hover:bg-[#f2f0ea] hover:text-[#141413]"
            >
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#0d6e52]" />
                  <span className="text-[#0d6e52]">Copied</span>
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Share</span>
                </>
              )}
            </button>

            {/* Save-to-World Inline Popover */}
            {saveOpen && (
              <div className="absolute left-0 top-10 z-20 w-72 rounded-2xl border border-[#dfdcd3] bg-white p-3.5 shadow-lg">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[13px] font-bold text-[#141413]">
                    Save to My World
                  </span>
                  <button
                    type="button"
                    onClick={() => setSaveOpen(false)}
                    className="rounded-md p-1 text-[#76736c] hover:bg-[#f4f2ec]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                {colLoading ? (
                  <p className="py-3 text-center text-xs text-[#76736c]">
                    Loading collections...
                  </p>
                ) : collections.length === 0 ? (
                  <Link
                    href="/world"
                    className="block rounded-xl bg-[#faf9f6] p-3 text-center text-xs font-medium text-[#141413] hover:bg-[#f2f0ea]"
                  >
                    Create your first collection in My World →
                  </Link>
                ) : (
                  <div className="space-y-1.5">
                    {collections.map((col) => {
                      const has = col.brick_ids.includes(brick.id);
                      return (
                        <button
                          key={col.id}
                          type="button"
                          disabled={colTogglingId === col.id}
                          onClick={() => toggleInCollection(col.id)}
                          className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13px] transition-colors ${
                            has
                              ? "bg-[#141413] font-medium text-white"
                              : "bg-[#faf9f6] text-[#141413] hover:bg-[#f0eee7]"
                          }`}
                        >
                          <span className="truncate">{col.name}</span>
                          {has ? (
                            <Check className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5 shrink-0 opacity-40" />
                          )}
                        </button>
                      );
                    })}
                    <Link
                      href="/world"
                      className="mt-1 block pt-1 text-center text-[11.5px] font-medium text-[#6d6a63] hover:text-[#141413]"
                    >
                      Manage &amp; export Obsidian ZIP →
                    </Link>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
