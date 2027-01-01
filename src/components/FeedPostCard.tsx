"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowBigUp,
  ArrowUpRight,
  Bookmark,
  Check,
  CheckCircle2,
  FlaskConical,
  Link2,
  MessageSquare,
  Sparkles,
  Wrench,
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
import { AuthorAttribution, CATEGORY_META } from "./Badges";

function getQuoteLabel(q: FeedQuotePreview): string {
  if (q.relation === "formalized_from") {
    return q.direction === "outgoing"
      ? "Distilled from field notes"
      : "Distilled into skill";
  }
  if (q.relation === "applies") {
    return q.direction === "outgoing"
      ? "Applied skill"
      : "Field report applying this";
  }
  if (q.relation === "derived_from") {
    return q.direction === "outgoing"
      ? "Grew out of idea"
      : "Graduated into skill";
  }
  return q.direction === "outgoing" ? "Field report for" : "Field report";
}

export function FeedPostCard({
  brick,
  quotes = [],
  onTagClick,
}: {
  brick: Brick;
  quotes?: FeedQuotePreview[];
  onTagClick?: (tag: string) => void;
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
  const summary = getBrickSummary(brick, 175);
  const appliedCount = brick.applied_count ?? 0;
  const expCount = brick.experience_count ?? 0;
  const stepsCount = brick.machine_json?.steps?.length ?? 0;

  // Pick at most ONE primary quote card so every post stays calm and easy to scan
  const primaryQuote = quotes[0] ?? null;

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
      await navigator.clipboard.writeText(
        `${window.location.origin}/bricks/${brick.id}`
      );
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1600);
    } catch {
      // ignore
    }
  }

  // Plain-human next step CTA based on where the brick sits in the maturation loop
  const nextStepAction =
    brick.category === "idea"
      ? {
          href: `/new?category=experience&ref=${encodeURIComponent(brick.id)}`,
          label: "Try & log experience",
          icon: FlaskConical,
          colorClass: "text-[#2a4b8d] hover:bg-[#eff3fa]",
        }
      : brick.category === "skill"
      ? {
          href: `/new?category=experience&applies=${encodeURIComponent(brick.id)}`,
          label: "Report result",
          icon: CheckCircle2,
          colorClass: "text-[#0d6e52] hover:bg-[#edf7f3]",
        }
      : {
          href: `/new?category=skill&formalized_from=${encodeURIComponent(brick.id)}`,
          label: "Distill into skill",
          icon: Wrench,
          colorClass: "text-[#0d6e52] hover:bg-[#edf7f3]",
        };
  const NextStepIcon = nextStepAction.icon;

  return (
    <article className="group relative border-b border-[#eae8e1] bg-white px-4 py-4 transition-colors hover:bg-[#fcfbf8] sm:px-5">
      <div className="flex gap-3 sm:gap-3.5">
        {/* Compact Reddit Upvote Column (Desktop) */}
        <div className="hidden w-9 shrink-0 flex-col items-center pt-0.5 sm:flex">
          <button
            type="button"
            onClick={handleUpvote}
            disabled={starring}
            aria-label={starred ? "Remove upvote" : "Upvote"}
            className={`flex flex-col items-center justify-center rounded-xl border px-1.5 py-1.5 transition-all ${
              starred
                ? "border-[#141413] bg-[#141413] text-white"
                : "border-[#eae8e1] bg-[#faf9f6] text-[#57554f] hover:border-[#c8c4ba] hover:bg-white hover:text-[#141413]"
            }`}
          >
            <ArrowBigUp
              className="h-4 w-4"
              fill={starred ? "currentColor" : "none"}
              strokeWidth={2}
            />
            <span className="mt-0.5 text-[11.5px] font-bold tabular-nums leading-none">
              {starCount}
            </span>
          </button>
        </div>

        {/* Main Crisp Content Column */}
        <div className="min-w-0 flex-1 space-y-2">
          {/* Row 1: Author + Timestamp + SINGLE clean Wing & Proof/Stage badge */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[#76736c]">
              <AuthorAttribution author={brick.author} interactive avatarSize="xs" />
              <span className="text-[#c8c4ba]">·</span>
              <time dateTime={brick.created_at} className="text-[12px] text-[#858178]">
                {formatReadableDate(brick.created_at)}
              </time>
            </div>

            <div className="flex items-center gap-1.5">
              {/* Honest Skill Proof Badge (Decision #4 & #5) */}
              {brick.category === "skill" &&
                (appliedCount > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#edf7f3] px-2 py-0.5 text-[11px] font-semibold text-[#0d6e52]">
                    <Check className="h-3 w-3" strokeWidth={2.5} />
                    <span>Applied {appliedCount}×</span>
                  </span>
                ) : (
                  <span className="rounded-full bg-[#f3f1eb] px-2 py-0.5 text-[11px] font-medium text-[#76736c]">
                    Untested
                  </span>
                ))}

              {/* Idea Maturation Badge */}
              {brick.category === "idea" &&
                (brick.derived_count > 0 ? (
                  <span className="rounded-full bg-[#edf7f3] px-2 py-0.5 text-[11px] font-semibold text-[#0d6e52]">
                    Has Skill
                  </span>
                ) : expCount > 0 ? (
                  <span className="rounded-full bg-[#eff3fa] px-2 py-0.5 text-[11px] font-semibold text-[#2a4b8d]">
                    {expCount} Field {expCount === 1 ? "Report" : "Reports"}
                  </span>
                ) : (
                  <span className="rounded-full bg-[#fdf3eb] px-2 py-0.5 text-[11px] font-medium text-[#b85614]">
                    Needs first try
                  </span>
                ))}

              <Link
                href={wing.href}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold transition-opacity hover:opacity-80 ${catMeta.pillClass}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${wing.dotClass}`} />
                <span>{wing.singular}</span>
              </Link>
            </div>
          </div>

          {/* Row 2: Scannable Text + Compact Side Thumbnail (keeps 3 posts visible per viewport!) */}
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-1">
              <Link href={`/bricks/${brick.id}`} className="block">
                <h3 className="font-serif-editorial text-[17.5px] font-bold leading-snug tracking-[-0.01em] text-[#141413] hover:underline decoration-[#c8c4ba] underline-offset-4">
                  {brick.title}
                </h3>
              </Link>
              <Link href={`/bricks/${brick.id}`} className="block">
                <p className="line-clamp-2 text-[14px] leading-[1.55] text-[#4f4d47]">
                  {summary}
                </p>
              </Link>
              {brick.category === "skill" && stepsCount > 0 && (
                <p className="pt-0.5 text-[12px] font-medium text-[#0d6e52]">
                  {stepsCount} repeatable steps
                </p>
              )}
            </div>

            {cover && (
              <Link
                href={`/bricks/${brick.id}`}
                className="hidden h-24 w-36 shrink-0 overflow-hidden rounded-xl border border-[#ece9e1] bg-[#f7f6f2] sm:block"
              >
                <img
                  src={cover.url}
                  alt={cover.caption || brick.title}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
              </Link>
            )}
          </div>

          {/* Row 3: Single Clean Knowledge-Loop Quote Card */}
          {primaryQuote && (
            <Link
              href={`/bricks/${primaryQuote.brick.id}`}
              className="flex items-center justify-between gap-3 rounded-xl border border-[#e8e5dd] bg-[#faf9f6] px-3 py-2 text-[12.5px] transition-colors hover:border-[#ccc8be] hover:bg-[#f4f2ec]"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                  <span className="font-semibold text-[#57554f]">
                    {getQuoteLabel(primaryQuote)}
                  </span>
                  <span className="text-[#c8c4ba]">·</span>
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      WINGS[primaryQuote.brick.category].textClass
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        WINGS[primaryQuote.brick.category].dotClass
                      }`}
                    />
                    {WINGS[primaryQuote.brick.category].singular}
                  </span>
                  <span className="text-[#c8c4ba]">·</span>
                  <span className="text-[#6d6a63]">
                    {primaryQuote.brick.author.display_name}
                    {primaryQuote.brick.author.kind === "ai" ? " [AI]" : ""}
                  </span>
                </div>
                <p className="mt-0.5 truncate font-serif-editorial text-[13.5px] font-bold text-[#141413]">
                  {primaryQuote.brick.title}
                </p>
              </div>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-[#858178]" />
            </Link>
          )}

          {/* Row 4: Quiet Action Bar (with maturation-loop action + tags) */}
          <div className="relative flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[12.5px] text-[#6d6a63]">
            <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
              {/* Mobile Upvote */}
              <button
                type="button"
                onClick={handleUpvote}
                disabled={starring}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[12px] font-semibold sm:hidden ${
                  starred
                    ? "border-[#141413] bg-[#141413] text-white"
                    : "border-[#e4e1d8] bg-[#faf9f6] text-[#4e4c46]"
                }`}
              >
                <ArrowBigUp
                  className="h-3.5 w-3.5"
                  fill={starred ? "currentColor" : "none"}
                />
                <span className="tabular-nums">{starCount}</span>
              </button>

              <Link
                href={`/bricks/${brick.id}#discussion`}
                className="inline-flex items-center gap-1 rounded-full px-2 py-1 font-medium transition-colors hover:bg-[#f2f0ea] hover:text-[#141413]"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span className="tabular-nums">{brick.comment_count}</span>
              </Link>

              <Link
                href={nextStepAction.href}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold transition-colors ${nextStepAction.colorClass}`}
              >
                <NextStepIcon className="h-3.5 w-3.5" />
                <span>{nextStepAction.label}</span>
              </Link>

              <button
                type="button"
                onClick={handleOpenSave}
                className={`inline-flex items-center gap-1 rounded-full px-2 py-1 font-medium transition-colors ${
                  savedAny
                    ? "bg-[#f2f0ea] text-[#141413]"
                    : "hover:bg-[#f2f0ea] hover:text-[#141413]"
                }`}
              >
                <Bookmark
                  className="h-3.5 w-3.5"
                  fill={savedAny ? "currentColor" : "none"}
                />
                <span>{savedAny ? "Saved" : "Save"}</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              {brick.tags.slice(0, 2).map((tag) =>
                onTagClick ? (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => onTagClick(tag)}
                    className="hidden rounded-full bg-[#f4f2ec] px-2 py-0.5 text-[11.5px] text-[#6d6a63] hover:text-[#141413] sm:inline-block"
                  >
                    #{tag}
                  </button>
                ) : (
                  <Link
                    key={tag}
                    href={`/?tag=${encodeURIComponent(tag)}`}
                    className="hidden rounded-full bg-[#f4f2ec] px-2 py-0.5 text-[11.5px] text-[#6d6a63] hover:text-[#141413] sm:inline-block"
                  >
                    #{tag}
                  </Link>
                )
              )}
              <button
                type="button"
                onClick={copyShareLink}
                title="Copy link"
                className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[12px] text-[#858178] hover:bg-[#f2f0ea] hover:text-[#141413]"
              >
                {copiedLink ? (
                  <Check className="h-3.5 w-3.5 text-[#0d6e52]" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            {/* Save-to-World Inline Popover */}
            {saveOpen && (
              <div className="absolute left-0 top-9 z-20 w-72 rounded-2xl border border-[#dfdcd3] bg-white p-3.5 shadow-lg">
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
