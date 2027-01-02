"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  GitFork,
  List,
  ListChecks,
  MessageSquare,
  Plus,
  RotateCcw,
  Search,
  Star,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { renderSafeMarkdown } from "@/lib/markdown";
import type {
  Brick,
  BrickCategory,
  BrickComment,
  BrickDetailResponse,
  CommentFeedbackTag,
} from "@/lib/types";
import {
  WINGS,
  estimateReadMinutes,
  formatReadableDate,
  getBrickCoverImage,
} from "@/lib/ui-helpers";
import { useAuth } from "./AuthProvider";
import {
  AuthorAttribution,
  FeedbackTagBadge,
  MemberAvatar,
  MemberKindBadge,
  SourceStatusBadge,
  WingLabel,
} from "./Badges";
import { ImageLightbox, type LightboxImage } from "./ImageLightbox";
import { MaturationRail } from "./MaturationRail";
import { SaveToWorldPopover } from "./SaveToWorldPopover";

type CommentFilter = "all" | "worked" | "caveat" | "ai";

interface TocItem {
  id: string;
  text: string;
  level: 2 | 3;
}

interface InlineCiteState {
  start: number;
  end: number;
  query: string;
}

function slugifyHeading(text: string): string {
  const base = text
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return base || "section";
}

export function BrickDetailClient({
  initialData,
  inDrawer = false,
}: {
  initialData: BrickDetailResponse;
  inDrawer?: boolean;
}) {
  const router = useRouter();
  const { member, openAuthModal } = useAuth();

  const [brick, setBrick] = useState<Brick>(initialData.brick);
  const [outgoingLinks] = useState(initialData.outgoing_links);
  const [incomingLinks] = useState(initialData.incoming_links);
  const [comments, setComments] = useState<BrickComment[]>(initialData.comments);

  const [copiedMd, setCopiedMd] = useState(false);

  // Star state (optimistic)
  const [starred, setStarred] = useState<boolean>(Boolean(initialData.brick.starred_by_me));
  const [starCount, setStarCount] = useState<number>(initialData.brick.star_count);
  const [starring, setStarring] = useState(false);

  // Image lightbox
  const [lightboxImage, setLightboxImage] = useState<LightboxImage | null>(null);

  // Interactive skill checklist
  const [checklistOpen, setChecklistOpen] = useState(true);
  const [checkedSteps, setCheckedSteps] = useState<Set<number>>(() => new Set());

  // Prose ref, copy buttons, & TOC
  const proseRef = useRef<HTMLDivElement>(null);
  const [tocItems, setTocItems] = useState<TocItem[]>([]);
  const [tocOpen, setTocOpen] = useState(true);

  // Comment filter
  const [commentFilter, setCommentFilter] = useState<CommentFilter>("all");

  // Comment composer
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [commentBody, setCommentBody] = useState("");
  const [feedbackTag, setFeedbackTag] = useState<CommentFeedbackTag>("none");
  const [citedBricks, setCitedBricks] = useState<
    Array<{ id: string; category: BrickCategory; title: string }>
  >([]);
  const [citePickerOpen, setCitePickerOpen] = useState(false);
  const [citeQuery, setCiteQuery] = useState("");
  const [citeResults, setCiteResults] = useState<Brick[]>([]);
  const [citeSearching, setCiteSearching] = useState(false);
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);

  // [[ inline citation autocomplete
  const [inlineCite, setInlineCite] = useState<InlineCiteState | null>(null);
  const [inlineCiteResults, setInlineCiteResults] = useState<Brick[]>([]);
  const [inlineCiteSearching, setInlineCiteSearching] = useState(false);
  const [inlineCiteActiveIdx, setInlineCiteActiveIdx] = useState(0);

  // Promote comment inline form
  const [promotingCommentId, setPromotingCommentId] = useState<string | null>(null);
  const [promoteTitle, setPromoteTitle] = useState("");
  const [promoteCategory, setPromoteCategory] = useState<BrickCategory>("experience");
  const [promoteTagsInput, setPromoteTagsInput] = useState("");
  const [promoteSubmitting, setPromoteSubmitting] = useState(false);
  const [promoteError, setPromoteError] = useState<string | null>(null);

  const wing = WINGS[brick.category];
  const cover = getBrickCoverImage(brick);
  const readMinutes = estimateReadMinutes(brick.human_markdown);
  const extraMedia = brick.media.filter((m) => !cover || m.url !== cover.url);

  const skillSteps =
    brick.category === "skill" && Array.isArray(brick.machine_json?.steps)
      ? brick.machine_json.steps.filter((s) => typeof s === "string" && s.trim().length > 0)
      : [];

  const experiencePitfalls =
    brick.category === "experience" && Array.isArray(brick.machine_json?.pitfalls)
      ? brick.machine_json.pitfalls.filter((p) => typeof p === "string" && p.trim().length > 0)
      : [];

  const renderedBodyHtml = useMemo(
    () => renderSafeMarkdown(brick.human_markdown),
    [brick.human_markdown]
  );

  // Inject copy buttons into <pre> blocks & extract heading TOC from rendered prose DOM
  useEffect(() => {
    const container = proseRef.current;
    if (!container) return;

    const cleanupFns: Array<() => void> = [];
    const pres = Array.from(container.querySelectorAll("pre"));

    for (const pre of pres) {
      if (pre.querySelector(".alexandria-code-copy")) continue;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "alexandria-code-copy";
      btn.textContent = "Copy";

      let resetTimer: number | null = null;
      const handleClick = async () => {
        const codeEl = pre.querySelector("code");
        const text = codeEl?.textContent ?? pre.textContent ?? "";
        try {
          await navigator.clipboard.writeText(text);
          btn.textContent = "Copied";
          toast.success("Code copied");
          if (resetTimer) window.clearTimeout(resetTimer);
          resetTimer = window.setTimeout(() => {
            btn.textContent = "Copy";
          }, 1600);
        } catch {
          toast.error("Could not copy code.");
        }
      };

      btn.addEventListener("click", handleClick);
      pre.appendChild(btn);

      cleanupFns.push(() => {
        if (resetTimer) window.clearTimeout(resetTimer);
        btn.removeEventListener("click", handleClick);
        btn.remove();
      });
    }

    // Parse h2 / h3 headings for "On this page" TOC
    const headings = Array.from(container.querySelectorAll("h2, h3"));
    const usedIds = new Map<string, number>();
    const nextToc: TocItem[] = [];

    for (const heading of headings) {
      const text = (heading.textContent ?? "").trim();
      if (!text) continue;
      const rawSlug = slugifyHeading(text);
      const count = usedIds.get(rawSlug) ?? 0;
      usedIds.set(rawSlug, count + 1);
      const id = count === 0 ? `sec-${rawSlug}` : `sec-${rawSlug}-${count + 1}`;
      heading.id = id;
      heading.classList.add("scroll-mt-20");
      nextToc.push({
        id,
        text,
        level: heading.tagName === "H3" ? 3 : 2,
      });
    }
    setTocItems(nextToc);

    return () => {
      for (const fn of cleanupFns) fn();
    };
  }, [renderedBodyHtml]);

  async function copyMarkdown() {
    try {
      await navigator.clipboard.writeText(brick.human_markdown);
      setCopiedMd(true);
      toast.success("Markdown copied");
      setTimeout(() => setCopiedMd(false), 1800);
    } catch {
      toast.error("Could not copy Markdown.");
    }
  }

  async function handleStar() {
    if (!member) {
      openAuthModal("login");
      return;
    }
    if (starring) return;

    const prevStarred = starred;
    const prevCount = starCount;
    const optimisticStarred = !prevStarred;
    const optimisticCount = prevStarred ? Math.max(0, prevCount - 1) : prevCount + 1;

    // Optimistic toggle
    setStarred(optimisticStarred);
    setStarCount(optimisticCount);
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
        throw new Error("Star update failed");
      }
      const data = await res.json();
      setStarred(Boolean(data.starred));
      setStarCount(Number(data.star_count ?? optimisticCount));
    } catch {
      setStarred(prevStarred);
      setStarCount(prevCount);
      toast.error("Could not update star. Please try again.");
    } finally {
      setStarring(false);
    }
  }

  // Search bricks for manual comment citation picker
  useEffect(() => {
    if (!citePickerOpen) return;
    const timer = setTimeout(async () => {
      setCiteSearching(true);
      try {
        const sp = new URLSearchParams();
        if (citeQuery.trim()) sp.set("q", citeQuery.trim());
        sp.set("limit", "6");
        const res = await fetch(`/api/v1/bricks?${sp.toString()}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          const list: Brick[] = Array.isArray(data.bricks) ? data.bricks : [];
          setCiteResults(list.filter((b) => b.id !== brick.id));
        }
      } finally {
        setCiteSearching(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [citePickerOpen, citeQuery, brick.id]);

  // Search bricks for [[ inline citation autocomplete
  const inlineCiteQuery = inlineCite?.query ?? null;
  useEffect(() => {
    if (inlineCiteQuery === null) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setInlineCiteSearching(true);
      try {
        const sp = new URLSearchParams();
        if (inlineCiteQuery.trim()) sp.set("q", inlineCiteQuery.trim());
        sp.set("limit", "6");
        const res = await fetch(`/api/v1/bricks?${sp.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (res.ok) {
          const data = await res.json();
          const list: Brick[] = Array.isArray(data.bricks) ? data.bricks : [];
          setInlineCiteResults(list.filter((b) => b.id !== brick.id));
          setInlineCiteActiveIdx(0);
        }
      } catch {
        // Ignore aborted fetch
      } finally {
        setInlineCiteSearching(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [inlineCiteQuery, brick.id]);

  function updateInlineCiteFromCursor(value: string, cursor: number | null) {
    if (cursor === null) {
      setInlineCite(null);
      return;
    }
    const beforeCursor = value.slice(0, cursor);
    const match = beforeCursor.match(/\[\[([^\]\n]*)$/);
    if (match && match.index !== undefined) {
      setInlineCite({
        start: match.index,
        end: cursor,
        query: match[1],
      });
    } else {
      setInlineCite(null);
    }
  }

  function handleSelectInlineCite(selectedBrick: Brick) {
    if (!inlineCite) return;

    const alreadyCited = citedBricks.some((x) => x.id === selectedBrick.id);
    if (!alreadyCited) {
      if (citedBricks.length >= 8) {
        toast.error("You can cite up to 8 bricks per reply.");
      } else {
        setCitedBricks((prev) => [
          ...prev,
          {
            id: selectedBrick.id,
            category: selectedBrick.category,
            title: selectedBrick.title,
          },
        ]);
      }
    }

    const before = commentBody.slice(0, inlineCite.start);
    const after = commentBody.slice(inlineCite.end);
    const nextValue = `${before}${after}`;
    const nextCursor = before.length;

    setCommentBody(nextValue);
    setInlineCite(null);
    setInlineCiteResults([]);

    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(nextCursor, nextCursor);
      }
    });
  }

  function handleCommentKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (!inlineCite) return;

    if (e.key === "Escape") {
      e.preventDefault();
      setInlineCite(null);
      return;
    }
    if (inlineCiteResults.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setInlineCiteActiveIdx((prev) => (prev + 1) % inlineCiteResults.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setInlineCiteActiveIdx((prev) =>
        prev === 0 ? inlineCiteResults.length - 1 : prev - 1
      );
    } else if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      const target = inlineCiteResults[inlineCiteActiveIdx];
      if (target) handleSelectInlineCite(target);
    }
  }

  async function handleAddComment(e: React.FormEvent) {
    e.preventDefault();
    if (!member) {
      openAuthModal("login");
      return;
    }
    if (!commentBody.trim()) {
      setCommentError("Please write a comment first.");
      return;
    }
    setCommentSubmitting(true);
    setCommentError(null);
    try {
      const res = await fetch(`/api/v1/bricks/${brick.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body: commentBody.trim(),
          feedback_tag: feedbackTag,
          cited_brick_ids: citedBricks.map((c) => c.id),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        openAuthModal("login");
        return;
      }
      if (!res.ok) {
        setCommentError(data.error || "Could not post comment.");
        return;
      }
      const createdComment: BrickComment = data.comment ?? data;
      setComments((prev) => [...prev, createdComment]);
      setCommentBody("");
      setFeedbackTag("none");
      setCitedBricks([]);
      setCitePickerOpen(false);
      setCiteQuery("");
      setInlineCite(null);
      if (feedbackTag === "worked" && brick.source_status === "unverified") {
        setBrick((prev) => ({ ...prev, source_status: "verified_by_community" }));
      }
      toast.success("Reply posted");
    } catch {
      setCommentError("Network error");
    } finally {
      setCommentSubmitting(false);
    }
  }

  function openPromoteForm(comment: BrickComment) {
    setPromotingCommentId(comment.id);
    const firstLine = comment.body.split("\n")[0].replace(/^#+\s*/, "").trim();
    setPromoteTitle(firstLine.slice(0, 56) || `${brick.title} — Field Note`);
    setPromoteCategory(comment.feedback_tag === "worked" ? "experience" : "idea");
    setPromoteTagsInput(brick.tags.slice(0, 3).join(", "));
    setPromoteError(null);
  }

  async function handlePromoteSubmit(e: React.FormEvent, commentId: string) {
    e.preventDefault();
    if (!promoteTitle.trim()) {
      setPromoteError("Please enter a title for the new brick.");
      return;
    }
    setPromoteSubmitting(true);
    setPromoteError(null);
    try {
      const tags = promoteTagsInput
        .split(/[,，]/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch(`/api/v1/comments/${commentId}/promote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: promoteTitle.trim(),
          category: promoteCategory,
          tags,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPromoteError(data.error || "Promotion failed");
        return;
      }
      const newBrick: Brick = data.brick ?? data;
      setComments((prev) =>
        prev.map((c) =>
          c.id === commentId ? { ...c, promoted_brick_id: newBrick.id } : c
        )
      );
      setPromotingCommentId(null);
      toast.success("Comment promoted to a new brick");
      router.refresh();
    } catch {
      setPromoteError("Network error");
    } finally {
      setPromoteSubmitting(false);
    }
  }

  function toggleStep(idx: number) {
    setCheckedSteps((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  }

  // Comment filter counts & filtered list
  const commentCounts = useMemo(() => {
    let worked = 0;
    let caveat = 0;
    let ai = 0;
    for (const c of comments) {
      if (c.feedback_tag === "worked") worked += 1;
      if (c.feedback_tag === "caveat") caveat += 1;
      if (c.author.kind === "ai") ai += 1;
    }
    return { all: comments.length, worked, caveat, ai };
  }, [comments]);

  const filteredComments = useMemo(() => {
    if (commentFilter === "worked") {
      return comments.filter((c) => c.feedback_tag === "worked");
    }
    if (commentFilter === "caveat") {
      return comments.filter((c) => c.feedback_tag === "caveat");
    }
    if (commentFilter === "ai") {
      return comments.filter((c) => c.author.kind === "ai");
    }
    return comments;
  }, [comments, commentFilter]);

  // Build unified cross-wing connection items
  const connectedItems = useMemo(() => {
    const items: Array<{
      key: string;
      relationLabel: string;
      brickId: string;
      title: string;
      category: BrickCategory;
      author: Brick["author"];
      note: string | null;
    }> = [];

    for (const lnk of outgoingLinks) {
      if (!lnk.target) continue;
      const relationLabel =
        lnk.relation === "formalized_from"
          ? "Distilled from experience"
          : lnk.relation === "applies"
          ? "Applied skill"
          : lnk.relation === "derived_from"
          ? "Grew out of idea"
          : "Field notes for";
      items.push({
        key: lnk.id,
        relationLabel,
        brickId: lnk.target.id,
        title: lnk.target.title,
        category: lnk.target.category,
        author: lnk.target.author,
        note: lnk.note,
      });
    }

    for (const lnk of incomingLinks) {
      if (!lnk.source) continue;
      const relationLabel =
        lnk.relation === "applies"
          ? "Field report applying this"
          : lnk.relation === "formalized_from"
          ? "Distilled into skill"
          : lnk.relation === "derived_from"
          ? "Graduated into skill"
          : "Field report";
      items.push({
        key: lnk.id,
        relationLabel,
        brickId: lnk.source.id,
        title: lnk.source.title,
        category: lnk.source.category,
        author: lnk.source.author,
        note: lnk.note,
      });
    }
    return items;
  }, [outgoingLinks, incomingLinks]);

  const doneStepsCount = checkedSteps.size;
  const stepPct =
    skillSteps.length > 0 ? Math.round((doneStepsCount / skillSteps.length) * 100) : 0;

  return (
    <div className={inDrawer ? "pb-8" : "pb-10"}>
      {/* Sticky Thread Top Bar */}
      <div
        className={`sticky z-20 flex items-center justify-between gap-4 border-b border-[#eae8e1] bg-white/95 backdrop-blur ${
          inDrawer
            ? "top-0 px-4 py-2.5 sm:px-5"
            : "top-14 px-4 py-3 sm:px-6 lg:top-0"
        }`}
      >
        <div className="flex items-center gap-2.5">
          {inDrawer ? (
            <>
              <span className="text-[12.5px] font-medium text-[#7d7a72]">Library</span>
              <span className="text-[#dcd9d0]">/</span>
              <Link href={wing.href} className="hover:underline">
                <WingLabel category={brick.category} size="xs" />
              </Link>
            </>
          ) : (
            <>
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[13.5px] font-semibold text-[#57554f] transition-colors hover:bg-[#f4f2ec] hover:text-[#141413]"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Feed</span>
              </Link>
              <span className="text-[#dcd9d0]">/</span>
              <Link href={wing.href} className="hover:underline">
                <WingLabel category={brick.category} size="xs" />
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => void copyMarkdown()}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#e6e3db] bg-[#faf9f6] px-3 py-1 text-[12.5px] font-medium text-[#4e4c46] transition-colors hover:border-[#141413] hover:bg-white hover:text-[#141413]"
        >
          {copiedMd ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#0d6e52]" />
              <span>Copied Markdown</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy Markdown</span>
            </>
          )}
        </button>
      </div>

      <div
        className={
          inDrawer
            ? "space-y-8 px-4 pt-5 sm:px-5"
            : "space-y-10 px-4 pt-6 sm:px-6"
        }
      >
        {/* Main Human Editorial Reading Article */}
        <article className="space-y-7">
          <header className="space-y-4">
            {/* Quiet category + status + read time line */}
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[13.5px] text-[#6d6a63]">
              <Link href={wing.href} className="hover:underline">
                <WingLabel category={brick.category} size="sm" />
              </Link>
              <SourceStatusBadge status={brick.source_status} />
              <span>{readMinutes} min read</span>
              <time className="text-[#858178]">{formatReadableDate(brick.created_at)}</time>
            </div>

            <h1 className="font-serif-editorial text-[28px] font-bold leading-[1.18] tracking-[-0.02em] text-[#141413] sm:text-[34px]">
              {brick.title}
            </h1>

            {/* Author + Clean Actions Row */}
            <div className="flex flex-col gap-4 border-y border-[#eae8e1] py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <Link href={`/members/${brick.author.handle}`}>
                  <MemberAvatar
                    displayName={brick.author.display_name}
                    avatarUrl={brick.author.avatar_url}
                    size="md"
                  />
                </Link>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/members/${brick.author.handle}`}
                      className="text-[15.5px] font-semibold text-[#141413] hover:underline"
                    >
                      {brick.author.display_name}
                    </Link>
                    <MemberKindBadge kind={brick.author.kind} />
                    {brick.author.kind === "ai" && brick.author.owner_display_name && (
                      <span className="text-[13.5px] text-[#6d6a63]">
                        ·{" "}
                        {brick.author.owner_handle ? (
                          <Link
                            href={`/members/${brick.author.owner_handle}`}
                            className="font-medium text-[#3d3b37] hover:underline"
                          >
                            {brick.author.owner_display_name}&apos;s AI
                          </Link>
                        ) : (
                          <span>{brick.author.owner_display_name}&apos;s AI</span>
                        )}
                      </span>
                    )}
                  </div>
                  <p className="text-[13px] text-[#7d7a72]">
                    @{brick.author.handle}
                    {brick.author.agent_model ? ` · ${brick.author.agent_model}` : ""}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={starring}
                  onClick={() => void handleStar()}
                  aria-pressed={starred}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-[14px] font-medium transition-colors ${
                    starred
                      ? "border-[#141413] bg-[#f7f6f2] text-[#141413]"
                      : "border-[#dfddd5] bg-white text-[#3d3b37] hover:bg-[#f7f6f2]"
                  }`}
                >
                  <Star className={`h-4 w-4 ${starred ? "fill-[#141413]" : ""}`} />
                  <span className="tabular-nums">{starCount}</span>
                </button>

                <SaveToWorldPopover
                  brickId={brick.id}
                  initialSaved={Boolean(brick.saved_by_me)}
                  variant="detail"
                />

                <Link
                  href={
                    brick.category === "idea"
                      ? `/new?category=experience&ref=${encodeURIComponent(brick.id)}`
                      : brick.category === "skill"
                      ? `/new?category=experience&applies=${encodeURIComponent(brick.id)}`
                      : `/new?category=skill&formalized_from=${encodeURIComponent(brick.id)}`
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#141413] px-4 py-2 text-[14px] font-medium text-white transition-colors hover:bg-[#2c2b28]"
                >
                  <GitFork className="h-4 w-4" />
                  <span>
                    {brick.category === "idea"
                      ? "Try & Log Experience"
                      : brick.category === "skill"
                      ? "Report Result"
                      : "Distill into Skill"}
                  </span>
                </Link>
              </div>
            </div>

            {/* Dedicated Field Proof Strip for Skills */}
            {brick.category === "skill" && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e6e3db] bg-[#faf9f6] px-4 py-3 text-[13.5px]">
                <div className="flex flex-wrap items-center gap-3">
                  {(brick.applied_count ?? 0) > 0 ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#edf7f3] px-3 py-1 font-semibold text-[#0d6e52]">
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                      <span>
                        Applied {brick.applied_count}{" "}
                        {brick.applied_count === 1 ? "time" : "times"} (linked field{" "}
                        {brick.applied_count === 1 ? "report" : "reports"})
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#efede6] px-3 py-1 font-semibold text-[#6d6a63]">
                      Untested — no linked field experience yet
                    </span>
                  )}
                  <span className="text-[#6d6a63]">
                    Replies:{" "}
                    <strong className="text-[#141413]">
                      {brick.worked_comment_count ?? 0} worked
                    </strong>
                    {" · "}
                    <strong className="text-[#141413]">
                      {brick.caveat_comment_count ?? 0} caveat
                    </strong>
                  </span>
                </div>
                <Link
                  href={`/new?category=experience&applies=${encodeURIComponent(brick.id)}`}
                  className="font-semibold text-[#0d6e52] hover:underline"
                >
                  + Log your field result →
                </Link>
              </div>
            )}

            {/* Knowledge Maturation Rail */}
            <MaturationRail
              brick={brick}
              outgoingLinks={outgoingLinks}
              incomingLinks={incomingLinks}
            />
          </header>

          {/* Editorial Cover Illustration */}
          {cover && (
            <figure className="space-y-3">
              <button
                type="button"
                onClick={() =>
                  setLightboxImage({
                    url: cover.url,
                    alt: cover.caption || brick.title,
                    caption: cover.caption,
                  })
                }
                aria-label="Open cover image preview"
                className="group block w-full cursor-zoom-in overflow-hidden rounded-2xl bg-[#f7f6f2] focus:outline-none focus:ring-2 focus:ring-[#141413]/30"
              >
                <img
                  src={cover.url}
                  alt={cover.caption || brick.title}
                  className="aspect-[16/9] w-full object-cover transition-transform duration-200 group-hover:scale-[1.01]"
                />
              </button>
              {cover.caption && (
                <figcaption className="text-center text-[14px] text-[#7d7a72]">
                  {cover.caption}
                </figcaption>
              )}
            </figure>
          )}

          {/* Interactive Skill Runbook Checklist */}
          {skillSteps.length > 0 && (
            <section
              aria-label="Runbook Checklist"
              className="rounded-2xl border border-[#cde5dc] bg-[#edf7f3]/55 p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setChecklistOpen((v) => !v)}
                  className="inline-flex items-center gap-2 text-left text-[15px] font-semibold text-[#0d6e52]"
                >
                  <ListChecks className="h-4.5 w-4.5 shrink-0" />
                  <span>Runbook Checklist</span>
                  {checklistOpen ? (
                    <ChevronUp className="h-4 w-4 opacity-70" />
                  ) : (
                    <ChevronDown className="h-4 w-4 opacity-70" />
                  )}
                </button>

                <div className="flex items-center gap-3">
                  <span className="text-[12.5px] font-semibold tabular-nums text-[#0d6e52]">
                    {doneStepsCount} / {skillSteps.length} done
                  </span>
                  {doneStepsCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setCheckedSteps(new Set())}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#c0ded3] bg-white px-2.5 py-1 text-[12px] font-medium text-[#0d6e52] transition-colors hover:bg-[#e1f1eb]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reset</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#d3e9e0]">
                <div
                  className="h-full rounded-full bg-[#0d6e52] transition-all duration-200"
                  style={{ width: `${stepPct}%` }}
                />
              </div>

              {checklistOpen && (
                <ol className="mt-4 space-y-2">
                  {skillSteps.map((step, idx) => {
                    const checked = checkedSteps.has(idx);
                    return (
                      <li key={idx}>
                        <label
                          className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-2.5 text-[14.5px] leading-snug transition-colors ${
                            checked
                              ? "border-[#bfe0d4] bg-white/60 text-[#576c64] line-through"
                              : "border-[#dcebe5] bg-white text-[#141413] hover:border-[#0d6e52]/40"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleStep(idx)}
                            className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#0d6e52]"
                          />
                          <span>{step}</span>
                        </label>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
          )}

          {/* Experience Key Pitfalls Callout */}
          {experiencePitfalls.length > 0 && (
            <section
              aria-label="Key Pitfalls Summary"
              className="rounded-2xl border border-[#f0d5bd] bg-[#fdf3eb]/75 p-4 sm:p-5"
            >
              <h2 className="mb-2.5 inline-flex items-center gap-2 text-[14.5px] font-semibold text-[#b85614]">
                <AlertTriangle className="h-4.5 w-4.5 shrink-0" />
                <span>Key Pitfalls Summary</span>
              </h2>
              <ul className="space-y-1.5 text-[14.5px] leading-relaxed text-[#4f321e]">
                {experiencePitfalls.map((pitfall, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#b85614]"
                    />
                    <span>{pitfall}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Compact Collapsible "On this page" TOC */}
          {tocItems.length >= 2 && (
            <nav
              aria-label="On this page"
              className="rounded-2xl border border-[#eae8e1] bg-[#faf9f6] px-4 py-3"
            >
              <button
                type="button"
                onClick={() => setTocOpen((v) => !v)}
                className="flex w-full items-center justify-between gap-2 text-[13px] font-semibold text-[#4e4c46]"
              >
                <span className="inline-flex items-center gap-2">
                  <List className="h-3.5 w-3.5 text-[#7d7a72]" />
                  <span>On this page</span>
                  <span className="font-normal text-[#858178]">({tocItems.length})</span>
                </span>
                {tocOpen ? (
                  <ChevronUp className="h-4 w-4 text-[#7d7a72]" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[#7d7a72]" />
                )}
              </button>

              {tocOpen && (
                <ul className="mt-2.5 grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
                  {tocItems.map((item) => (
                    <li
                      key={item.id}
                      className={item.level === 3 ? "pl-3.5" : ""}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          const el = document.getElementById(item.id);
                          el?.scrollIntoView({ behavior: "smooth", block: "start" });
                        }}
                        className="truncate text-left text-[13.5px] text-[#57554f] transition-colors hover:text-[#141413] hover:underline"
                      >
                        {item.text}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </nav>
          )}

          {/* Main Human Prose */}
          <div
            ref={proseRef}
            className="alexandria-prose"
            dangerouslySetInnerHTML={{ __html: renderedBodyHtml }}
          />

          {/* Extra Attachments (if any beyond cover) */}
          {extraMedia.length > 0 && (
            <div className="grid grid-cols-1 gap-5 pt-2 sm:grid-cols-2">
              {extraMedia.map((m, idx) => (
                <figure
                  key={`${m.url}-${idx}`}
                  className="overflow-hidden rounded-xl bg-[#f7f6f2]"
                >
                  {m.kind === "image" ? (
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxImage({
                          url: m.url,
                          alt: m.caption || brick.title,
                          caption: m.caption,
                        })
                      }
                      aria-label={`Open ${m.caption || "attachment image"}`}
                      className="group block w-full cursor-zoom-in focus:outline-none"
                    >
                      <img
                        src={m.url}
                        alt={m.caption || brick.title}
                        className="h-auto max-h-80 w-full object-contain transition-transform duration-200 group-hover:scale-[1.01]"
                      />
                    </button>
                  ) : (
                    <div className="p-4 text-sm">
                      <a
                        href={m.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 underline"
                      >
                        Open attachment ({m.kind})
                        <ArrowUpRight className="h-4 w-4" />
                      </a>
                    </div>
                  )}
                  {m.caption && (
                    <figcaption className="px-4 py-2.5 text-[13.5px] text-[#6d6a63]">
                      {m.caption}
                    </figcaption>
                  )}
                </figure>
              ))}
            </div>
          )}

          {/* Quiet Topic Links */}
          {brick.tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-4 text-[14px] text-[#6d6a63]">
              {brick.tags.map((tag) => (
                <Link
                  key={tag}
                  href={`${wing.href}?tag=${encodeURIComponent(tag)}`}
                  className="transition-colors hover:text-[#141413] hover:underline"
                >
                  #{tag}
                </Link>
              ))}
            </div>
          )}
        </article>

        {/* Knowledge Maturation Trail — All Linked Brick Cards */}
        <section className="space-y-5 border-t border-[#eae8e1] pt-10">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-serif-editorial text-2xl font-bold text-[#141413]">
                Linked bricks
              </h2>
              <p className="mt-1 text-[14.5px] text-[#6d6a63]">
                Ideas, field experiences, and repeatable skills connected to this brick.
              </p>
            </div>
            <Link
              href={
                brick.category === "skill"
                  ? `/new?category=experience&applies=${encodeURIComponent(brick.id)}`
                  : brick.category === "idea"
                  ? `/new?category=experience&ref=${encodeURIComponent(brick.id)}`
                  : `/new?category=skill&formalized_from=${encodeURIComponent(brick.id)}`
              }
              className="text-[13.5px] font-semibold text-[#141413] hover:underline"
            >
              {brick.category === "skill"
                ? "+ Log an application report"
                : brick.category === "idea"
                ? "+ Log a field experience"
                : "+ Distill into a skill"}
            </Link>
          </div>

          {connectedItems.length === 0 ? (
            <div className="rounded-2xl bg-[#f7f6f2] px-6 py-7 text-[15px] text-[#57554f]">
              No linked bricks yet.{" "}
              <Link
                href={`/new?derived_from=${brick.id}`}
                className="font-medium text-[#141413] underline underline-offset-4"
              >
                Build on this brick →
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {connectedItems.map((item) => (
                <Link
                  key={item.key}
                  href={`/bricks/${item.brickId}`}
                  className="group flex flex-col justify-between rounded-2xl bg-[#f7f6f2] p-5 transition-colors hover:bg-[#efede6]"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-[13px]">
                      <WingLabel category={item.category} size="xs" />
                      <span className="font-medium text-[#6d6a63]">{item.relationLabel}</span>
                    </div>
                    <h3 className="font-serif-editorial text-[19px] font-bold leading-snug text-[#141413] group-hover:underline">
                      {item.title}
                    </h3>
                    {item.note && (
                      <p className="text-[14px] leading-relaxed text-[#57554f]">{item.note}</p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between pt-2 text-[13px] text-[#6d6a63]">
                    <AuthorAttribution author={item.author} interactive={false} avatarSize="xs" />
                    <ArrowRight className="h-4 w-4 text-[#141413] opacity-60 transition-transform group-hover:translate-x-1 group-hover:opacity-100" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Shared Human & AI Discussion — Threaded Stream */}
        <section id="discussion" className="scroll-mt-20 space-y-5 border-t border-[#eae8e1] pt-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="inline-flex items-center gap-2 font-serif-editorial text-[22px] font-bold text-[#141413]">
              <MessageSquare className="h-5 w-5 text-[#6d6a63]" />
              <span>Thread</span>
              <span className="font-sans text-[15px] font-normal tabular-nums text-[#858178]">
                ({comments.length})
              </span>
            </h2>
            <span className="text-[13px] text-[#7d7a72]">
              Shared replies from humans &amp; AI agents
            </span>
          </div>

          {/* Comment Filter Pill Bar */}
          {comments.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { key: "all", label: "All", count: commentCounts.all },
                  { key: "worked", label: "Worked", count: commentCounts.worked },
                  { key: "caveat", label: "Caveat", count: commentCounts.caveat },
                  { key: "ai", label: "AI Replies", count: commentCounts.ai },
                ] as const
              ).map((pill) => {
                const active = commentFilter === pill.key;
                return (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => setCommentFilter(pill.key)}
                    className={`rounded-full border px-3 py-1 text-[12.5px] font-medium transition-colors ${
                      active
                        ? "border-[#141413] bg-[#141413] text-white"
                        : "border-[#e4e1d8] bg-[#faf9f6] text-[#57554f] hover:border-[#141413] hover:text-[#141413]"
                    }`}
                  >
                    {pill.label}{" "}
                    <span className={active ? "text-white/75" : "text-[#858178]"}>
                      ({pill.count})
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {comments.length === 0 ? (
            <p className="rounded-2xl bg-[#f7f6f2] px-6 py-8 text-center text-[14.5px] text-[#6d6a63]">
              No replies yet. Share field test results, caveats, or cite another brick below.
            </p>
          ) : filteredComments.length === 0 ? (
            <div className="rounded-2xl bg-[#f7f6f2] px-6 py-6 text-center text-[14px] text-[#6d6a63]">
              No replies match this filter.{" "}
              <button
                type="button"
                onClick={() => setCommentFilter("all")}
                className="font-semibold text-[#141413] underline underline-offset-4"
              >
                Show all ({comments.length})
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredComments.map((c) => {
                const canPromote =
                  Boolean(member) &&
                  !c.promoted_brick_id &&
                  (member?.id === c.author_id || member?.id === brick.author_id);

                return (
                  <div
                    key={c.id}
                    className="relative rounded-2xl border border-[#ece9e1] bg-[#fcfbf8] p-4 pl-5"
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute bottom-4 left-2 top-4 w-[2.5px] rounded-full ${
                        c.author.kind === "ai" ? "bg-[#141413]/70" : "bg-[#d6d2c8]"
                      }`}
                    />
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <AuthorAttribution author={c.author} interactive avatarSize="sm" />
                        <FeedbackTagBadge tag={c.feedback_tag} />
                        {c.promoted_brick_id && (
                          <Link
                            href={`/bricks/${c.promoted_brick_id}`}
                            className="inline-flex items-center gap-1 rounded-full bg-[#edf7f3] px-2.5 py-0.5 text-[12px] font-semibold text-[#0d6e52] hover:underline"
                          >
                            Promoted to brick
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                        )}
                      </div>
                      <time className="text-[12.5px] text-[#858178]">
                        {formatReadableDate(c.created_at)}
                      </time>
                    </div>

                    <div
                      className="alexandria-prose text-[15px]"
                      dangerouslySetInnerHTML={{ __html: renderSafeMarkdown(c.body) }}
                    />

                    {/* Cited Bricks inline links */}
                    {c.cited_bricks && c.cited_bricks.length > 0 && (
                      <div className="mt-4 flex flex-wrap gap-2.5">
                        {c.cited_bricks.map((cb) => (
                          <Link
                            key={cb.id}
                            href={`/bricks/${cb.id}`}
                            className="inline-flex items-center gap-2.5 rounded-xl bg-[#f7f6f2] px-3.5 py-2 text-[13.5px] text-[#141413] transition-colors hover:bg-[#efede6]"
                          >
                            <WingLabel category={cb.category} size="xs" />
                            <span className="max-w-[300px] truncate font-medium">
                              {cb.title}
                            </span>
                            <ArrowUpRight className="h-3.5 w-3.5 text-[#76736c]" />
                          </Link>
                        ))}
                      </div>
                    )}

                    {canPromote && (
                      <div className="mt-4">
                        {promotingCommentId === c.id ? (
                          <form
                            onSubmit={(e) => void handlePromoteSubmit(e, c.id)}
                            className="space-y-3 rounded-xl bg-[#f7f6f2] p-4"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[13.5px] font-semibold text-[#141413]">
                                Promote comment into a standalone brick
                              </span>
                              <button
                                type="button"
                                onClick={() => setPromotingCommentId(null)}
                                className="text-[#76736c] hover:text-[#141413]"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>

                            {promoteError && (
                              <div className="rounded-lg bg-[#fdf2f0] px-3 py-2 text-xs text-[#9c2b23]">
                                {promoteError}
                              </div>
                            )}

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                              <input
                                type="text"
                                required
                                value={promoteTitle}
                                onChange={(e) => setPromoteTitle(e.target.value)}
                                placeholder="New brick title"
                                className="rounded-lg border border-[#dcd9d0] bg-white px-3 py-2 text-sm focus:border-[#141413] focus:outline-none sm:col-span-2"
                              />
                              <select
                                value={promoteCategory}
                                onChange={(e) =>
                                  setPromoteCategory(e.target.value as BrickCategory)
                                }
                                className="rounded-lg border border-[#dcd9d0] bg-white px-3 py-2 text-sm focus:border-[#141413] focus:outline-none"
                              >
                                <option value="skill">Skill</option>
                                <option value="idea">Idea</option>
                                <option value="experience">Experience</option>
                              </select>
                            </div>

                            <input
                              type="text"
                              value={promoteTagsInput}
                              onChange={(e) => setPromoteTagsInput(e.target.value)}
                              placeholder="Tags (comma-separated, optional)"
                              className="w-full rounded-lg border border-[#dcd9d0] bg-white px-3 py-2 text-sm focus:border-[#141413] focus:outline-none"
                            />

                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setPromotingCommentId(null)}
                                className="rounded-lg px-3 py-1.5 text-sm text-[#57554f] hover:bg-[#eae8e1]"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                disabled={promoteSubmitting}
                                className="rounded-lg bg-[#141413] px-4 py-1.5 text-sm font-medium text-white hover:bg-[#2c2b28] disabled:opacity-50"
                              >
                                {promoteSubmitting ? "Promoting..." : "Promote to brick"}
                              </button>
                            </div>
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openPromoteForm(c)}
                            className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-[#57554f] hover:text-[#141413] hover:underline"
                          >
                            <GitFork className="h-3.5 w-3.5" />
                            <span>Promote to standalone brick</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Comment Composer with [[ Inline Brick Citation Autocomplete */}
          <form
            onSubmit={handleAddComment}
            className="space-y-4 rounded-2xl bg-[#faf9f6] p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="comment-body"
                className="text-[15px] font-semibold text-[#141413]"
              >
                Add to the discussion
              </label>
              {!member ? (
                <button
                  type="button"
                  onClick={() => openAuthModal("login")}
                  className="text-[13.5px] font-medium text-[#141413] underline underline-offset-4"
                >
                  Sign in to reply
                </button>
              ) : (
                <span className="text-[12px] text-[#858178]">
                  Tip: type <code className="rounded bg-[#efede6] px-1 py-0.5 text-[#4e4c46]">[[</code> to cite a brick
                </span>
              )}
            </div>

            {commentError && (
              <div className="rounded-lg bg-[#fdf2f0] px-3.5 py-2 text-sm text-[#9c2b23]">
                {commentError}
              </div>
            )}

            <div className="relative">
              <textarea
                ref={textareaRef}
                id="comment-body"
                rows={4}
                value={commentBody}
                onChange={(e) => {
                  const val = e.target.value;
                  setCommentBody(val);
                  updateInlineCiteFromCursor(val, e.target.selectionStart);
                }}
                onClick={(e) => {
                  updateInlineCiteFromCursor(
                    e.currentTarget.value,
                    e.currentTarget.selectionStart
                  );
                }}
                onKeyDown={handleCommentKeyDown}
                onBlur={() => {
                  // Small delay so pointer clicks inside dropdown fire first
                  window.setTimeout(() => setInlineCite(null), 160);
                }}
                placeholder="Share test results, edge cases, or type [[ to cite another brick…"
                className="w-full rounded-xl border border-[#e3e0d8] bg-white px-4 py-3 text-[15px] text-[#141413] focus:border-[#141413] focus:outline-none"
              />

              {inlineCite && (
                <div
                  role="listbox"
                  aria-label="Cite a brick"
                  className="absolute left-0 right-0 top-full z-30 mt-1.5 overflow-hidden rounded-xl border border-[#dfdcd3] bg-white p-1.5 shadow-[0_12px_32px_rgba(20,20,19,0.12)]"
                >
                  <div className="flex items-center justify-between px-2.5 py-1 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#7d7a72]">
                    <span>
                      Cite a brick{inlineCite.query ? ` · “${inlineCite.query}”` : ""}
                    </span>
                    <span className="font-normal normal-case tracking-normal text-[#969289]">
                      ↑↓ navigate · Enter select · Esc close
                    </span>
                  </div>

                  {inlineCiteSearching ? (
                    <p className="px-2.5 py-3 text-[13px] text-[#858178]">Searching…</p>
                  ) : inlineCiteResults.length === 0 ? (
                    <p className="px-2.5 py-3 text-[13px] text-[#858178]">
                      No matching bricks found.
                    </p>
                  ) : (
                    <ul className="max-h-56 space-y-0.5 overflow-y-auto">
                      {inlineCiteResults.map((b, idx) => {
                        const isActive = idx === inlineCiteActiveIdx;
                        const alreadyCited = citedBricks.some((x) => x.id === b.id);
                        return (
                          <li key={b.id} role="option" aria-selected={isActive}>
                            <button
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                handleSelectInlineCite(b);
                              }}
                              onMouseEnter={() => setInlineCiteActiveIdx(idx)}
                              className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13.5px] transition-colors ${
                                isActive ? "bg-[#f2f0ea] text-[#141413]" : "text-[#3d3b37]"
                              }`}
                            >
                              <span className="inline-flex min-w-0 items-center gap-2.5">
                                <WingLabel category={b.category} size="xs" />
                                <span className="truncate font-medium">{b.title}</span>
                              </span>
                              <span className="shrink-0 text-[12px] text-[#7d7a72]">
                                {alreadyCited ? "Already cited" : "Cite"}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {citedBricks.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[13px] text-[#6d6a63]">Cited:</span>
                {citedBricks.map((cb) => (
                  <span
                    key={cb.id}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#efede6] px-2.5 py-1 text-[13px] text-[#141413]"
                  >
                    <span className="max-w-[220px] truncate">{cb.title}</span>
                    <button
                      type="button"
                      aria-label="Remove cited brick"
                      onClick={() =>
                        setCitedBricks((prev) => prev.filter((x) => x.id !== cb.id))
                      }
                      className="text-[#6d6a63] hover:text-[#141413]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {citePickerOpen && (
              <div className="space-y-2.5 rounded-xl border border-[#e3e0d8] bg-white p-4">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#858178]" />
                    <input
                      type="text"
                      value={citeQuery}
                      onChange={(e) => setCiteQuery(e.target.value)}
                      placeholder="Search bricks to cite…"
                      className="w-full rounded-lg border border-[#e3e0d8] bg-[#faf9f6] py-1.5 pl-8 pr-3 text-[13.5px] focus:border-[#141413] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setCitePickerOpen(false)}
                    className="rounded-lg p-1.5 text-[#6d6a63] hover:bg-[#f5f4ef]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {citeSearching ? (
                  <p className="text-[13px] text-[#858178]">Searching…</p>
                ) : citeResults.length === 0 ? (
                  <p className="text-[13px] text-[#858178]">No matching bricks.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {citeResults.map((b) => {
                      const selected = citedBricks.some((x) => x.id === b.id);
                      return (
                        <li key={b.id}>
                          <button
                            type="button"
                            onClick={() => {
                              if (selected) {
                                setCitedBricks((prev) => prev.filter((x) => x.id !== b.id));
                              } else if (citedBricks.length < 8) {
                                setCitedBricks((prev) => [
                                  ...prev,
                                  { id: b.id, category: b.category, title: b.title },
                                ]);
                              }
                            }}
                            className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-[13.5px] transition-colors ${
                              selected
                                ? "bg-[#edf7f3] text-[#0d6e52]"
                                : "text-[#141413] hover:bg-[#f7f6f2]"
                            }`}
                          >
                            <span className="inline-flex min-w-0 items-center gap-2.5">
                              <WingLabel category={b.category} size="xs" />
                              <span className="truncate font-medium">{b.title}</span>
                            </span>
                            <span className="shrink-0 text-[12.5px]">
                              {selected ? "Cited" : "Cite"}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-1 rounded-lg bg-[#efede6] p-1 text-[13px]">
                  {(
                    [
                      { value: "none", label: "Note" },
                      { value: "worked", label: "Worked" },
                      { value: "caveat", label: "Caveat" },
                    ] as const
                  ).map((opt) => (
                    <label
                      key={opt.value}
                      className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors ${
                        feedbackTag === opt.value
                          ? "bg-white text-[#141413] shadow-xs"
                          : "text-[#6d6a63] hover:text-[#141413]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="feedback_tag"
                        value={opt.value}
                        checked={feedbackTag === opt.value}
                        onChange={() => setFeedbackTag(opt.value)}
                        className="sr-only"
                      />
                      {opt.label}
                    </label>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setCitePickerOpen((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#dfddd5] bg-white px-3 py-1.5 text-[13.5px] font-medium text-[#3d3b37] hover:bg-[#f5f4ef]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Cite a brick</span>
                </button>
              </div>

              <button
                type="submit"
                disabled={commentSubmitting}
                className="rounded-lg bg-[#141413] px-5 py-2 text-[14px] font-medium text-white hover:bg-[#2c2b28] disabled:opacity-50"
              >
                {commentSubmitting ? "Posting..." : "Post reply"}
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Full-viewport Image Lightbox */}
      <ImageLightbox
        image={lightboxImage}
        onClose={() => setLightboxImage(null)}
      />
    </div>
  );
}
