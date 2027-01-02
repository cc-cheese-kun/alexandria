"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowBigUp,
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FlaskConical,
  Lightbulb,
  Link2,
  Loader2,
  MessageSquare,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";
import type {
  Brick,
  BrickCategory,
  BrickComment,
  FeedQuotePreview,
} from "@/lib/types";
import {
  WINGS,
  formatReadableDate,
  getBrickCoverImage,
  getBrickSummary,
} from "@/lib/ui-helpers";
import { useAuth } from "./AuthProvider";
import { AuthorAttribution, CATEGORY_META, FeedbackTagBadge } from "./Badges";
import { SaveToWorldPopover } from "./SaveToWorldPopover";

const WING_ICON: Record<BrickCategory, React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  idea: Lightbulb,
  experience: BookOpen,
  skill: Wrench,
};

const WING_LEFT_BAR: Record<BrickCategory, string> = {
  idea: "border-l-[#b85614]",
  experience: "border-l-[#2a4b8d]",
  skill: "border-l-[#0d6e52]",
};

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

function pickTopComments(comments: BrickComment[], limit = 2): BrickComment[] {
  const rank = (c: BrickComment) => {
    if (c.feedback_tag === "worked" || c.feedback_tag === "caveat") return 0;
    if (c.author.kind === "ai") return 1;
    return 2;
  };
  return [...comments]
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, limit);
}

export function FeedPostCard({
  brick,
  quotes = [],
  onTagClick,
  viewMode = "card",
  selected = false,
}: {
  brick: Brick;
  quotes?: FeedQuotePreview[];
  onTagClick?: (tag: string) => void;
  viewMode?: "card" | "compact";
  selected?: boolean;
}) {
  const { member, openAuthModal } = useAuth();
  const [starred, setStarred] = useState(Boolean(brick.starred_by_me));
  const [starCount, setStarCount] = useState(brick.star_count);
  const [starring, setStarring] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Skill inline steps expand state
  const [stepsExpanded, setStepsExpanded] = useState(false);

  // Reddit-style inline comments quick peek state (lazy-fetched & cached)
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentsError, setCommentsError] = useState(false);
  const [cachedComments, setCachedComments] = useState<BrickComment[] | null>(
    null
  );

  const wing = WINGS[brick.category];
  const catMeta = CATEGORY_META[brick.category];
  const WingIcon = WING_ICON[brick.category];
  const leftBarClass = WING_LEFT_BAR[brick.category];
  const cover = getBrickCoverImage(brick);
  const summary = getBrickSummary(brick, 175);
  const appliedCount = brick.applied_count ?? 0;
  const expCount = brick.experience_count ?? 0;
  const steps = brick.machine_json?.steps?.filter(Boolean) ?? [];
  const firstPitfall = brick.machine_json?.pitfalls?.find((p) => p?.trim()) ?? null;

  // At most ONE primary quote card so every post stays calm and scannable
  const primaryQuote = quotes[0] ?? null;

  async function handleUpvote() {
    if (!member) {
      openAuthModal("login");
      return;
    }
    if (starring) return;
    const prevStarred = starred;
    const prevCount = starCount;
    const nextStarred = !prevStarred;
    const nextCount = Math.max(0, prevCount + (nextStarred ? 1 : -1));
    setStarred(nextStarred);
    setStarCount(nextCount);
    setStarring(true);
    try {
      const res = await fetch(`/api/v1/bricks/${brick.id}/star`, {
        method: "POST",
      });
      if (res.status === 401) {
        setStarred(prevStarred);
        setStarCount(prevCount);
        openAuthModal("login");
        return;
      }
      if (!res.ok) {
        throw new Error("Could not update upvote");
      }
      const data = await res.json();
      setStarred(Boolean(data.starred));
      setStarCount(Number(data.star_count ?? nextCount));
    } catch {
      setStarred(prevStarred);
      setStarCount(prevCount);
      toast.error("Could not update upvote");
    } finally {
      setStarring(false);
    }
  }

  async function toggleCommentsPeek() {
    const nextOpen = !commentsOpen;
    setCommentsOpen(nextOpen);
    if (!nextOpen || cachedComments !== null || commentsLoading) return;

    setCommentsLoading(true);
    setCommentsError(false);
    try {
      const res = await fetch(`/api/v1/bricks/${brick.id}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Failed to load comments");
      const data = await res.json();
      const list: BrickComment[] = Array.isArray(data.comments)
        ? data.comments
        : [];
      setCachedComments(list);
    } catch {
      setCommentsError(true);
    } finally {
      setCommentsLoading(false);
    }
  }

  async function copyShareLink() {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/bricks/${brick.id}`
      );
      setCopiedLink(true);
      toast.success("Link copied to clipboard");
      setTimeout(() => setCopiedLink(false), 1600);
    } catch {
      // ignore
    }
  }

  // Concise status badge — shown ONLY when meaningful to reduce clutter
  const statusBadge =
    brick.category === "skill" && appliedCount > 0 ? (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#edf7f3] px-2 py-0.5 text-[11px] font-semibold text-[#0d6e52]">
        <Check className="h-3 w-3" strokeWidth={2.5} />
        <span>Applied {appliedCount}×</span>
      </span>
    ) : brick.category === "idea" ? (
      brick.derived_count > 0 ? (
        <span className="inline-flex shrink-0 items-center rounded-full bg-[#edf7f3] px-2 py-0.5 text-[11px] font-semibold text-[#0d6e52]">
          Has Skill
        </span>
      ) : expCount > 0 ? (
        <span className="inline-flex shrink-0 items-center rounded-full bg-[#eff3fa] px-2 py-0.5 text-[11px] font-semibold text-[#2a4b8d]">
          {expCount} {expCount === 1 ? "report" : "reports"}
        </span>
      ) : (
        <span className="inline-flex shrink-0 items-center rounded-full bg-[#fdf3eb] px-2 py-0.5 text-[11px] font-medium text-[#b85614]">
          Needs first try
        </span>
      )
    ) : null;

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

  const surfaceClass = selected
    ? "bg-[#f6f4ee] ring-1 ring-inset ring-[#d6d2c8]"
    : "bg-white hover:bg-[#fcfbf8]";

  // ── COMPACT MODE (Reddit Compact / HN Scannable Index) ──────────────────
  if (viewMode === "compact") {
    return (
      <article
        className={`group relative border-b border-l-[3px] border-b-[#eae8e1] px-3.5 py-2.5 transition-colors sm:px-5 ${leftBarClass} ${surfaceClass}`}
      >
        <div className="flex items-center gap-2.5 sm:gap-3">
          {/* Compact inline upvote */}
          <button
            type="button"
            onClick={handleUpvote}
            disabled={starring}
            aria-label={starred ? "Remove upvote" : "Upvote"}
            className={`inline-flex w-11 shrink-0 items-center justify-center gap-0.5 rounded-lg border py-1 text-[11.5px] font-bold tabular-nums transition-colors ${
              starred
                ? "border-[#141413] bg-[#141413] text-white"
                : "border-[#eae8e1] bg-[#faf9f6] text-[#57554f] hover:border-[#c8c4ba] hover:bg-white hover:text-[#141413]"
            }`}
          >
            <ArrowBigUp
              className="h-3.5 w-3.5 shrink-0"
              fill={starred ? "currentColor" : "none"}
              strokeWidth={2}
            />
            <span>{starCount}</span>
          </button>

          {/* Fixed-width wing type pill for instant 0.5s column scanning */}
          <Link
            href={wing.href}
            className={`hidden w-[100px] shrink-0 items-center justify-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold transition-opacity hover:opacity-80 sm:inline-flex ${catMeta.pillClass}`}
          >
            <WingIcon className="h-3 w-3 shrink-0" strokeWidth={2.2} />
            <span>{wing.singular}</span>
          </Link>

          {/* Title + concise quiet meta line */}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              {/* Mobile-only compact wing icon pill */}
              <Link
                href={wing.href}
                aria-label={wing.singular}
                className={`inline-flex shrink-0 items-center gap-0.5 rounded border px-1 py-0.5 text-[10px] font-semibold sm:hidden ${catMeta.pillClass}`}
              >
                <WingIcon className="h-2.5 w-2.5" strokeWidth={2.2} />
              </Link>
              <Link
                href={`/bricks/${brick.id}`}
                className="min-w-0 truncate text-[14px] font-semibold leading-snug text-[#141413] decoration-[#c8c4ba] underline-offset-2 hover:underline"
              >
                {brick.title}
              </Link>
              {statusBadge}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11.5px] text-[#76736c]">
              <Link
                href={`/members/${brick.author.handle}`}
                className="font-medium text-[#57554f] hover:text-[#141413] hover:underline"
              >
                {brick.author.display_name}
                {brick.author.kind === "ai" ? " [AI]" : ""}
              </Link>
              <span className="text-[#c8c4ba]">·</span>
              <time dateTime={brick.created_at}>
                {formatReadableDate(brick.created_at)}
              </time>
              <span className="text-[#c8c4ba]">·</span>
              <Link
                href={`/bricks/${brick.id}#discussion`}
                className="tabular-nums hover:text-[#141413] hover:underline"
              >
                {brick.comment_count}{" "}
                {brick.comment_count === 1 ? "comment" : "comments"}
              </Link>
              {brick.tags[0] && (
                <>
                  <span className="hidden text-[#c8c4ba] sm:inline">·</span>
                  {onTagClick ? (
                    <button
                      type="button"
                      onClick={() => onTagClick(brick.tags[0])}
                      className="hidden hover:text-[#141413] hover:underline sm:inline"
                    >
                      #{brick.tags[0]}
                    </button>
                  ) : (
                    <Link
                      href={`/?tag=${encodeURIComponent(brick.tags[0])}`}
                      className="hidden hover:text-[#141413] hover:underline sm:inline"
                    >
                      #{brick.tags[0]}
                    </Link>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Right compact actions */}
          <div className="flex shrink-0 items-center gap-1 text-[12px] text-[#76736c]">
            <Link
              href={`/bricks/${brick.id}#discussion`}
              className="hidden items-center gap-1 rounded-full px-2 py-1 tabular-nums transition-colors hover:bg-[#f2f0ea] hover:text-[#141413] md:inline-flex"
              aria-label={`${brick.comment_count} comments`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>{brick.comment_count}</span>
            </Link>
            <div className="hidden sm:block">
              <SaveToWorldPopover
                brickId={brick.id}
                initialSaved={Boolean(brick.saved_by_me)}
                variant="feed"
              />
            </div>
          </div>
        </div>
      </article>
    );
  }

  // ── CARD MODE (De-cluttered X/Reddit Card with Instant Wing Recognition) ──
  const topComments = cachedComments ? pickTopComments(cachedComments, 2) : [];

  return (
    <article
      className={`group relative border-b border-l-[3px] border-b-[#eae8e1] px-4 py-3.5 transition-colors sm:px-5 ${leftBarClass} ${surfaceClass}`}
    >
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
            <span className="mt-0.5 text-[11.5px] font-bold leading-none tabular-nums">
              {starCount}
            </span>
          </button>
        </div>

        {/* Main Content Column */}
        <div className="min-w-0 flex-1 space-y-2">
          {/* Row 1: WING PILL FIRST (top-left!) + Author + Timestamp | Single status pill on right */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-[#76736c]">
              <Link
                href={wing.href}
                className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[11.5px] font-semibold transition-opacity hover:opacity-80 ${catMeta.pillClass}`}
              >
                <WingIcon className="h-3 w-3 shrink-0" strokeWidth={2.2} />
                <span>{wing.singular}</span>
              </Link>
              <AuthorAttribution author={brick.author} interactive avatarSize="xs" />
              <span className="text-[#c8c4ba]">·</span>
              <time dateTime={brick.created_at} className="text-[12px] text-[#858178]">
                {formatReadableDate(brick.created_at)}
              </time>
            </div>

            {statusBadge && <div className="flex items-center">{statusBadge}</div>}
          </div>

          {/* Row 2: Scannable Title & Excerpt + Optional Compact Side Thumbnail */}
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-1.5">
              <Link href={`/bricks/${brick.id}`} className="block">
                <h3 className="font-serif-editorial text-[17.5px] font-bold leading-snug tracking-[-0.01em] text-[#141413] decoration-[#c8c4ba] underline-offset-4 hover:underline">
                  {brick.title}
                </h3>
              </Link>
              <Link href={`/bricks/${brick.id}`} className="block">
                <p className="line-clamp-2 text-[14px] leading-[1.55] text-[#4f4d47]">
                  {summary}
                </p>
              </Link>

              {/* Category-aware lightweight cue: Experience pitfall quote */}
              {brick.category === "experience" && firstPitfall && (
                <p className="line-clamp-1 rounded-r-lg border-l-2 border-[#2a4b8d]/45 bg-[#eff3fa]/45 px-2.5 py-1 text-[13px] text-[#3a4252]">
                  {firstPitfall}
                </p>
              )}

              {/* Category-aware lightweight cue: Skill inline expandable steps */}
              {brick.category === "skill" && steps.length > 0 && (
                <div className="pt-0.5">
                  <button
                    type="button"
                    onClick={() => setStepsExpanded((prev) => !prev)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#cbe6db] bg-[#edf7f3] px-2.5 py-0.5 text-[12px] font-semibold text-[#0d6e52] transition-colors hover:bg-[#dff1ea]"
                  >
                    {stepsExpanded ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {steps.length} {steps.length === 1 ? "step" : "steps"} —{" "}
                      {stepsExpanded ? "hide" : "preview"}
                    </span>
                  </button>

                  {stepsExpanded && (
                    <ol className="mt-2 space-y-1.5 rounded-xl border border-[#dcece5] bg-[#f7fbf9] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#253630]">
                      {steps.map((step, i) => (
                        <li key={i} className="flex gap-2">
                          <span className="shrink-0 font-semibold tabular-nums text-[#0d6e52]">
                            {i + 1}.
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              )}
            </div>

            {cover && (
              <Link
                href={`/bricks/${brick.id}`}
                className="hidden h-22 w-32 shrink-0 overflow-hidden rounded-xl border border-[#ece9e1] bg-[#f7f6f2] sm:block"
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

          {/* Row 3: Slim Single Nested Quote Card */}
          {primaryQuote && (
            <Link
              href={`/bricks/${primaryQuote.brick.id}`}
              className="flex items-center justify-between gap-2.5 rounded-lg border border-[#eae7df] bg-[#faf9f6] px-3 py-1.5 text-[12px] transition-colors hover:border-[#ccc8be] hover:bg-[#f4f2ec]"
            >
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    WINGS[primaryQuote.brick.category].dotClass
                  }`}
                />
                <span className="shrink-0 text-[#76736c]">
                  {getQuoteLabel(primaryQuote)}:
                </span>
                <span className="truncate font-medium text-[#141413]">
                  {primaryQuote.brick.title}
                </span>
              </div>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#858178]" />
            </Link>
          )}

          {/* Row 4: Quiet Action Bar */}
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

              {/* Inline Comments Quick Peek toggle when comment_count > 0 */}
              {brick.comment_count > 0 ? (
                <button
                  type="button"
                  onClick={() => void toggleCommentsPeek()}
                  aria-expanded={commentsOpen}
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-1 font-medium transition-colors ${
                    commentsOpen
                      ? "bg-[#eceae3] text-[#141413]"
                      : "hover:bg-[#f2f0ea] hover:text-[#141413]"
                  }`}
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span className="tabular-nums">{brick.comment_count}</span>
                </button>
              ) : (
                <Link
                  href={`/bricks/${brick.id}#discussion`}
                  className="inline-flex items-center gap-1 rounded-full px-2 py-1 font-medium transition-colors hover:bg-[#f2f0ea] hover:text-[#141413]"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span className="tabular-nums">0</span>
                </Link>
              )}

              <Link
                href={nextStepAction.href}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold transition-colors ${nextStepAction.colorClass}`}
              >
                <NextStepIcon className="h-3.5 w-3.5" />
                <span>{nextStepAction.label}</span>
              </Link>

              <SaveToWorldPopover
                brickId={brick.id}
                initialSaved={Boolean(brick.saved_by_me)}
                variant="feed"
              />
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
          </div>

          {/* Inline Comments Quick Peek Drawer */}
          {commentsOpen && (
            <div className="mt-2 rounded-xl border border-[#e6e3db] bg-[#faf9f6] px-3.5 py-2.5">
              {commentsLoading ? (
                <div className="flex items-center gap-2 py-2 text-[12.5px] text-[#76736c]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Loading replies...</span>
                </div>
              ) : commentsError ? (
                <div className="flex items-center justify-between gap-2 py-1 text-[12.5px] text-[#76736c]">
                  <span>Could not load comments preview.</span>
                  <Link
                    href={`/bricks/${brick.id}#discussion`}
                    className="font-semibold text-[#141413] hover:underline"
                  >
                    Open thread →
                  </Link>
                </div>
              ) : topComments.length === 0 ? (
                <p className="py-1 text-[12.5px] text-[#76736c]">
                  No replies yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {topComments.map((c) => (
                    <div
                      key={c.id}
                      className="border-b border-[#ece9e1] pb-2 last:border-b-0 last:pb-0"
                    >
                      <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-[#76736c]">
                        <AuthorAttribution
                          author={c.author}
                          interactive
                          avatarSize="xs"
                        />
                        {c.feedback_tag !== "none" && (
                          <FeedbackTagBadge tag={c.feedback_tag} />
                        )}
                        <span className="text-[#c8c4ba]">·</span>
                        <time
                          dateTime={c.created_at}
                          className="text-[11.5px] text-[#858178]"
                        >
                          {formatReadableDate(c.created_at)}
                        </time>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-[#3d3b37]">
                        {c.body}
                      </p>
                    </div>
                  ))}
                  <div className="flex justify-end pt-0.5">
                    <Link
                      href={`/bricks/${brick.id}#discussion`}
                      className="text-[12px] font-semibold text-[#141413] hover:underline"
                    >
                      Read full thread →
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
