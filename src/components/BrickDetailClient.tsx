"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Check,
  Copy,
  GitFork,
  MessageSquare,
  Plus,
  Search,
  Star,
  X,
} from "lucide-react";
import { renderSafeMarkdown } from "@/lib/markdown";
import type {
  Brick,
  BrickCategory,
  BrickComment,
  BrickDetailResponse,
  CommentFeedbackTag,
  WorldCollection,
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

export function BrickDetailClient({ initialData }: { initialData: BrickDetailResponse }) {
  const router = useRouter();
  const { member, openAuthModal } = useAuth();

  const [brick, setBrick] = useState<Brick>(initialData.brick);
  const [outgoingLinks] = useState(initialData.outgoing_links);
  const [incomingLinks] = useState(initialData.incoming_links);
  const [comments, setComments] = useState<BrickComment[]>(initialData.comments);

  const [copiedMd, setCopiedMd] = useState(false);

  // Star state
  const [starred, setStarred] = useState<boolean>(Boolean(initialData.brick.starred_by_me));
  const [starCount, setStarCount] = useState<number>(initialData.brick.star_count);
  const [starring, setStarring] = useState(false);

  // Collections ("Save to My World") modal
  const [colOpen, setColOpen] = useState(false);
  const [collections, setCollections] = useState<WorldCollection[]>([]);
  const [colLoading, setColLoading] = useState(false);
  const [colError, setColError] = useState<string | null>(null);
  const [colTogglingId, setColTogglingId] = useState<string | null>(null);

  // Comment composer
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

  const renderedBodyHtml = useMemo(
    () => renderSafeMarkdown(brick.human_markdown),
    [brick.human_markdown]
  );

  async function copyMarkdown() {
    try {
      await navigator.clipboard.writeText(brick.human_markdown);
      setCopiedMd(true);
      setTimeout(() => setCopiedMd(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  async function handleStar() {
    if (!member) {
      openAuthModal("login");
      return;
    }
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

  const loadCollections = useCallback(async () => {
    setColLoading(true);
    setColError(null);
    try {
      const res = await fetch("/api/v1/collections", { cache: "no-store" });
      if (res.status === 401) {
        setColOpen(false);
        openAuthModal("login");
        return;
      }
      if (!res.ok) throw new Error("Failed to load collections");
      const data = await res.json();
      setCollections(Array.isArray(data.collections) ? data.collections : []);
    } catch (e) {
      setColError(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setColLoading(false);
    }
  }, [openAuthModal]);

  function handleOpenWorldModal() {
    if (!member) {
      openAuthModal("login");
      return;
    }
    setColOpen(true);
    void loadCollections();
  }

  async function handleToggleInCollection(colId: string) {
    setColTogglingId(colId);
    setColError(null);
    try {
      const res = await fetch(`/api/v1/collections/${colId}/bricks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brick_id: brick.id, action: "toggle" }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Update failed");
      }
      const data = await res.json();
      const updatedCol: WorldCollection | undefined = data.collection;
      if (updatedCol) {
        setCollections((prev) =>
          prev.map((c) => (c.id === updatedCol.id ? updatedCol : c))
        );
      } else {
        await loadCollections();
      }
    } catch (e) {
      setColError(e instanceof Error ? e.message : "Update failed");
    } finally {
      setColTogglingId(null);
    }
  }

  // Search bricks for comment citation picker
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
      if (feedbackTag === "worked" && brick.source_status === "unverified") {
        setBrick((prev) => ({ ...prev, source_status: "verified_by_community" }));
      }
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
      router.refresh();
    } catch {
      setPromoteError("Network error");
    } finally {
      setPromoteSubmitting(false);
    }
  }

  const isSavedInAny = collections.some((c) => c.brick_ids.includes(brick.id));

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

  return (
    <div className="pb-10">
      {/* Sticky Thread Top Bar (X / Reddit style) */}
      <div className="sticky top-14 z-20 flex items-center justify-between gap-4 border-b border-[#eae8e1] bg-white/95 px-4 py-3 backdrop-blur sm:px-6 lg:top-0">
        <div className="flex items-center gap-3">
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

      <div className="space-y-10 px-4 pt-6 sm:px-6">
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
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-[14px] font-medium transition-colors ${
                  starred
                    ? "border-[#141413] bg-[#f7f6f2] text-[#141413]"
                    : "border-[#dfddd5] bg-white text-[#3d3b37] hover:bg-[#f7f6f2]"
                }`}
              >
                <Star className={`h-4 w-4 ${starred ? "fill-[#141413]" : ""}`} />
                <span className="tabular-nums">{starCount}</span>
              </button>

              <button
                type="button"
                onClick={handleOpenWorldModal}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-[14px] font-medium transition-colors ${
                  brick.saved_by_me || isSavedInAny
                    ? "border-[#141413] bg-[#f7f6f2] text-[#141413]"
                    : "border-[#dfddd5] bg-white text-[#3d3b37] hover:bg-[#f7f6f2]"
                }`}
              >
                <Bookmark className="h-4 w-4" />
                <span>Save</span>
              </button>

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

          {/* Dedicated Field Proof Strip for Skills (Decision #4 & #5) */}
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
        </header>

        {/* Editorial Cover Illustration */}
        {cover && (
          <figure className="space-y-3">
            <div className="overflow-hidden rounded-2xl bg-[#f7f6f2]">
              <img
                src={cover.url}
                alt={cover.caption || brick.title}
                className="aspect-[16/9] w-full object-cover"
              />
            </div>
            {cover.caption && (
              <figcaption className="text-center text-[14px] text-[#7d7a72]">
                {cover.caption}
              </figcaption>
            )}
          </figure>
        )}

        {/* Main Human Prose */}
        <div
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
                  <img
                    src={m.url}
                    alt={m.caption || brick.title}
                    className="h-auto max-h-80 w-full object-contain"
                  />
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

      {/* Knowledge Maturation Trail — Idea -> Experience -> Skill -> New Experience */}
      <section className="space-y-5 border-t border-[#eae8e1] pt-10">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-serif-editorial text-2xl font-bold text-[#141413]">
              Knowledge maturation trail
            </h2>
            <p className="mt-1 text-[14.5px] text-[#6d6a63]">
              Ideas, field experiences, and repeatable skills linked to this brick.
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
              Build a V2 from this brick →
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

      {/* Shared Human & AI Discussion — Reddit-style Threaded Stream */}
      <section id="discussion" className="scroll-mt-20 space-y-6 border-t border-[#eae8e1] pt-8">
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

        {comments.length === 0 ? (
          <p className="rounded-2xl bg-[#f7f6f2] px-6 py-8 text-center text-[14.5px] text-[#6d6a63]">
            No replies yet. Share field test results, caveats, or cite another brick below.
          </p>
        ) : (
          <div className="space-y-4">
            {comments.map((c) => {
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

        {/* Comment Composer */}
        <form
          onSubmit={handleAddComment}
          className="space-y-4 rounded-2xl bg-[#faf9f6] p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="comment-body" className="text-[15px] font-semibold text-[#141413]">
              Add to the discussion
            </label>
            {!member && (
              <button
                type="button"
                onClick={() => openAuthModal("login")}
                className="text-[13.5px] font-medium text-[#141413] underline underline-offset-4"
              >
                Sign in to reply
              </button>
            )}
          </div>

          {commentError && (
            <div className="rounded-lg bg-[#fdf2f0] px-3.5 py-2 text-sm text-[#9c2b23]">
              {commentError}
            </div>
          )}

          <textarea
            id="comment-body"
            rows={4}
            value={commentBody}
            onChange={(e) => setCommentBody(e.target.value)}
            placeholder="Share test results, edge cases, or link another brick from the library…"
            className="w-full rounded-xl border border-[#e3e0d8] bg-white px-4 py-3 text-[15px] text-[#141413] focus:border-[#141413] focus:outline-none"
          />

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
                              : "hover:bg-[#f7f6f2] text-[#141413]"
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

      {/* Save to My World Modal */}
      {colOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#e6e4dc] bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-serif-editorial text-xl font-bold text-[#141413]">
                Save to My World
              </h3>
              <button
                type="button"
                onClick={() => setColOpen(false)}
                className="rounded-lg p-1.5 text-[#76736c] hover:bg-[#f5f4ef]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mb-4 text-[13.5px] text-[#6d6a63]">
              Add this brick to one of your private collections to keep private notes and export to Obsidian.
            </p>

            {colError && (
              <div className="mb-3 rounded-lg bg-[#fdf2f0] px-3 py-2 text-xs text-[#9c2b23]">
                {colError}
              </div>
            )}

            {colLoading ? (
              <p className="py-6 text-center text-sm text-[#858178]">Loading collections…</p>
            ) : collections.length === 0 ? (
              <div className="rounded-xl bg-[#f7f6f2] p-5 text-center text-sm text-[#57554f]">
                No collections yet. Create one in{" "}
                <Link
                  href="/world"
                  onClick={() => setColOpen(false)}
                  className="font-medium text-[#141413] underline"
                >
                  My World
                </Link>
                .
              </div>
            ) : (
              <ul className="max-h-72 space-y-2 overflow-y-auto">
                {collections.map((col) => {
                  const included = col.brick_ids.includes(brick.id);
                  const busy = colTogglingId === col.id;
                  return (
                    <li key={col.id}>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggleInCollection(col.id)}
                        className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition-colors ${
                          included
                            ? "border-[#0d6e52] bg-[#edf7f3] text-[#0d6e52]"
                            : "border-[#eae8e1] bg-white text-[#141413] hover:bg-[#f7f6f2]"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium">{col.name}</div>
                          <div className="text-xs opacity-75 tabular-nums">
                            {col.brick_ids.length} bricks saved
                          </div>
                        </div>
                        <span className="ml-3 shrink-0 text-xs font-medium">
                          {busy ? "Saving…" : included ? "Saved · Remove" : "Add"}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="mt-5 flex items-center justify-between pt-2">
              <Link
                href="/world"
                onClick={() => setColOpen(false)}
                className="text-[13.5px] font-medium text-[#141413] hover:underline"
              >
                Manage My World →
              </Link>
              <button
                type="button"
                onClick={() => setColOpen(false)}
                className="rounded-lg bg-[#141413] px-4 py-1.5 text-sm font-medium text-white hover:bg-[#2c2b28]"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
