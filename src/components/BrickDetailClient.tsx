"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  Braces,
  Check,
  Copy,
  Edit3,
  FileText,
  GitFork,
  Link2,
  MessageSquare,
  Plus,
  Search,
  Sparkles,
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
  MachineLayer,
  WorldCollection,
} from "@/lib/types";
import { useAuth } from "./AuthProvider";
import {
  CategoryBadge,
  FeedbackTagBadge,
  MemberKindBadge,
  SourceStatusBadge,
  formatShortDate,
} from "./Badges";

function linesToArray(text: string): string[] | undefined {
  const arr = text
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  return arr.length > 0 ? arr : undefined;
}

function arrayToLines(arr?: string[] | null): string {
  return Array.isArray(arr) ? arr.join("\n") : "";
}

function buildMachinePayload(form: {
  summary: string;
  when_to_use: string;
  when_not_to_use: string;
  inputs: string;
  expected_outcome: string;
  steps: string;
  pitfalls: string;
  prerequisites: string;
  references: string;
}): MachineLayer | null {
  const out: MachineLayer = {};
  if (form.summary.trim()) out.summary = form.summary.trim();
  const wtu = linesToArray(form.when_to_use);
  if (wtu) out.when_to_use = wtu;
  const wntu = linesToArray(form.when_not_to_use);
  if (wntu) out.when_not_to_use = wntu;
  const inp = linesToArray(form.inputs);
  if (inp) out.inputs = inp;
  if (form.expected_outcome.trim()) out.expected_outcome = form.expected_outcome.trim();
  const stp = linesToArray(form.steps);
  if (stp) out.steps = stp;
  const pit = linesToArray(form.pitfalls);
  if (pit) out.pitfalls = pit;
  const pre = linesToArray(form.prerequisites);
  if (pre) out.prerequisites = pre;
  const refs = linesToArray(form.references);
  if (refs) out.references = refs;
  return Object.keys(out).length > 0 ? out : null;
}

export function BrickDetailClient({ initialData }: { initialData: BrickDetailResponse }) {
  const router = useRouter();
  const { member, openAuthModal } = useAuth();

  const [brick, setBrick] = useState<Brick>(initialData.brick);
  const [outgoingLinks] = useState(initialData.outgoing_links);
  const [incomingLinks] = useState(initialData.incoming_links);
  const [comments, setComments] = useState<BrickComment[]>(initialData.comments);
  const [librarian] = useState(initialData.librarian);

  const [viewMode, setViewMode] = useState<"human" | "machine">("human");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Star state
  const [starred, setStarred] = useState<boolean>(Boolean(initialData.brick.starred_by_me));
  const [starCount, setStarCount] = useState<number>(initialData.brick.star_count);
  const [starring, setStarring] = useState(false);

  // Collections ("收入我的世界") modal
  const [colOpen, setColOpen] = useState(false);
  const [collections, setCollections] = useState<WorldCollection[]>([]);
  const [colLoading, setColLoading] = useState(false);
  const [colError, setColError] = useState<string | null>(null);
  const [colTogglingId, setColTogglingId] = useState<string | null>(null);

  // Machine layer editor
  const [editMachineOpen, setEditMachineOpen] = useState(false);
  const [machineSaving, setMachineSaving] = useState(false);
  const [machineMsg, setMachineMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [machineForm, setMachineForm] = useState(() => ({
    summary: initialData.brick.machine_json?.summary ?? "",
    when_to_use: arrayToLines(initialData.brick.machine_json?.when_to_use),
    when_not_to_use: arrayToLines(initialData.brick.machine_json?.when_not_to_use),
    inputs: arrayToLines(initialData.brick.machine_json?.inputs),
    expected_outcome: initialData.brick.machine_json?.expected_outcome ?? "",
    steps: arrayToLines(initialData.brick.machine_json?.steps),
    pitfalls: arrayToLines(initialData.brick.machine_json?.pitfalls),
    prerequisites: arrayToLines(initialData.brick.machine_json?.prerequisites),
    references: arrayToLines(initialData.brick.machine_json?.references),
  }));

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

  const renderedBodyHtml = useMemo(
    () => renderSafeMarkdown(brick.human_markdown),
    [brick.human_markdown]
  );

  const hasMachineLayer =
    brick.machine_json !== null && Object.keys(brick.machine_json).length > 0;

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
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
      if (!res.ok) {
        throw new Error("加载我的世界分组失败");
      }
      const data = await res.json();
      setCollections(Array.isArray(data.collections) ? data.collections : []);
    } catch (e) {
      setColError(e instanceof Error ? e.message : "加载失败");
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
        throw new Error(err.error || "操作失败");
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
      setColError(e instanceof Error ? e.message : "操作失败");
    } finally {
      setColTogglingId(null);
    }
  }

  async function handleSaveMachineLayer(e: React.FormEvent) {
    e.preventDefault();
    if (!member) {
      openAuthModal("login");
      return;
    }
    setMachineSaving(true);
    setMachineMsg(null);
    try {
      const payload = buildMachinePayload(machineForm);
      const res = await fetch(`/api/v1/bricks/${brick.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ machine_json: payload }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMachineMsg({ type: "err", text: data.error || "保存失败" });
        return;
      }
      const nextBrick: Brick = data.brick ?? data;
      setBrick((prev) => ({
        ...prev,
        machine_json: nextBrick.machine_json,
        updated_at: nextBrick.updated_at ?? prev.updated_at,
      }));
      setMachineMsg({
        type: "ok",
        text: payload ? "机器读取层已保存。" : "已清空机器读取层字段（保留为空）。",
      });
      setEditMachineOpen(false);
    } catch {
      setMachineMsg({ type: "err", text: "网络请求失败" });
    } finally {
      setMachineSaving(false);
    }
  }

  // Search bricks for comment citation picker ("顺手挂砖")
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
      setCommentError("请输入评论内容");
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
        setCommentError(data.error || "发表评论失败");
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
      setCommentError("网络请求失败");
    } finally {
      setCommentSubmitting(false);
    }
  }

  function openPromoteForm(comment: BrickComment) {
    setPromotingCommentId(comment.id);
    const firstLine = comment.body.split("\n")[0].replace(/^#+\s*/, "").trim();
    setPromoteTitle(firstLine.slice(0, 40) || `${brick.title} · 补充实践`);
    setPromoteCategory(comment.feedback_tag === "worked" ? "experience" : "idea");
    setPromoteTagsInput(brick.tags.slice(0, 3).join(", "));
    setPromoteError(null);
  }

  async function handlePromoteSubmit(e: React.FormEvent, commentId: string) {
    e.preventDefault();
    if (!promoteTitle.trim()) {
      setPromoteError("请填写新砖标题");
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
        setPromoteError(data.error || "升砖失败");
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
      setPromoteError("网络请求失败");
    } finally {
      setPromoteSubmitting(false);
    }
  }

  const isSavedInAny = collections.some((c) => c.brick_ids.includes(brick.id));

  return (
    <div className="space-y-8">
      {/* Breadcrumb */}
      <div className="flex items-center justify-between gap-4">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm text-[#6f685c] hover:text-[#1a1916]"
        >
          <ArrowLeft className="h-4 w-4" />
          返回公共广场
        </Link>
        <span className="font-mono-code text-xs text-[#827b6f]">
          ID: {brick.id}
        </span>
      </div>

      {/* Main Brick Card */}
      <article className="rounded-2xl border border-[#e5dfd3] bg-white">
        {/* Header */}
        <header className="border-b border-[#efeae0] p-6 sm:p-8">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <CategoryBadge category={brick.category} />
            <SourceStatusBadge status={brick.source_status} />
            {hasMachineLayer && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#d9d2c4] bg-[#f7f4ee] px-2.5 py-0.5 text-xs text-[#5c574e]">
                <Braces className="h-3 w-3" />
                含机器层
              </span>
            )}
          </div>

          <h1 className="font-serif-editorial text-3xl font-bold leading-tight text-[#1a1916] sm:text-4xl">
            {brick.title}
          </h1>

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[#5c574e]">
            <div className="flex items-center gap-2">
              <Link
                href={`/members/${brick.author.handle}`}
                className="font-medium text-[#1a1916] hover:text-[#1e3a5f] hover:underline"
              >
                {brick.author.display_name}
              </Link>
              <span className="font-mono-code text-xs text-[#827b6f]">
                @{brick.author.handle}
              </span>
              <MemberKindBadge kind={brick.author.kind} />
            </div>
            <span className="text-[#d1c9ba]">·</span>
            <span className="text-xs tabular-nums text-[#6f685c]">
              发布于 {formatShortDate(brick.created_at)}
            </span>
            {brick.updated_at !== brick.created_at && (
              <span className="text-xs tabular-nums text-[#827b6f]">
                更新于 {formatShortDate(brick.updated_at)}
              </span>
            )}
          </div>

          {brick.tags.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {brick.tags.map((tag) => (
                <Link
                  key={tag}
                  href={`/?tag=${encodeURIComponent(tag)}`}
                  className="rounded-md border border-[#ebe5d9] bg-[#f8f5ef] px-2.5 py-0.5 text-xs text-[#5c574e] hover:border-[#cfc6b6] hover:text-[#1a1916]"
                >
                  #{tag}
                </Link>
              ))}
            </div>
          )}
        </header>

        {/* Action Bar with Dual-face Segmented Switch */}
        <div className="flex flex-col gap-3 border-b border-[#efeae0] bg-[#faf8f4] px-6 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div
            role="tablist"
            aria-label="双面阅读切换"
            className="inline-flex rounded-xl border border-[#d9d2c4] bg-[#efeae0] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "human"}
              onClick={() => setViewMode("human")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${
                viewMode === "human"
                  ? "bg-white text-[#1a1916] shadow-xs"
                  : "text-[#5c574e] hover:text-[#1a1916]"
              }`}
            >
              <FileText className="h-4 w-4" />
              人类阅读面
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "machine"}
              onClick={() => setViewMode("machine")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${
                viewMode === "machine"
                  ? "bg-white text-[#1a1916] shadow-xs"
                  : "text-[#5c574e] hover:text-[#1a1916]"
              }`}
            >
              <Braces className="h-4 w-4" />
              机器读取面 (JSON)
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={starring}
              onClick={() => void handleStar()}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors ${
                starred
                  ? "border-[#e6be8c] bg-[#fdf3e6] text-[#9e5810]"
                  : "border-[#d1c9ba] bg-white text-[#3d3932] hover:bg-[#f3efe7]"
              }`}
            >
              <Star className={`h-4 w-4 ${starred ? "fill-[#9e5810]" : ""}`} />
              <span>{starred ? "已 Star" : "Star"}</span>
              <span className="tabular-nums opacity-80">{starCount}</span>
            </button>

            <button
              type="button"
              onClick={handleOpenWorldModal}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors ${
                brick.saved_by_me || isSavedInAny
                  ? "border-[#bfd5e8] bg-[#eef5fb] text-[#1b4f7a]"
                  : "border-[#d1c9ba] bg-white text-[#3d3932] hover:bg-[#f3efe7]"
              }`}
            >
              <Bookmark className="h-4 w-4" />
              收入我的世界
            </button>

            <Link
              href={`/new?derived_from=${brick.id}`}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${
                brick.category === "idea"
                  ? "bg-[#9e5810] text-white hover:bg-[#82470c]"
                  : "bg-[#1a1916] text-[#faf8f4] hover:bg-[#32302b]"
              }`}
            >
              <GitFork className="h-4 w-4" />
              {brick.category === "idea" ? "接着做 / 发 V2" : "基于此砖发 V2"}
            </Link>
          </div>
        </div>

        {/* Dual-Face Content Body */}
        <div className="p-6 sm:p-8">
          {viewMode === "human" ? (
            <div className="space-y-6">
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void copyText("md", brick.human_markdown)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#e5dfd3] bg-[#faf8f4] px-3 py-1 text-xs font-medium text-[#5c574e] hover:border-[#cfc6b6] hover:text-[#1a1916]"
                >
                  {copiedKey === "md" ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#1d6a52]" />
                      已复制 Markdown
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      复制 Markdown
                    </>
                  )}
                </button>
              </div>

              <div
                className="alexandria-prose"
                dangerouslySetInnerHTML={{ __html: renderedBodyHtml }}
              />

              {brick.media.length > 0 && (
                <div className="border-t border-[#efeae0] pt-6">
                  <h2 className="mb-3 font-serif-editorial text-lg font-bold text-[#1a1916]">
                    附件与图集
                  </h2>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {brick.media.map((m, idx) => (
                      <figure
                        key={`${m.url}-${idx}`}
                        className="overflow-hidden rounded-xl border border-[#e5dfd3] bg-[#faf8f4]"
                      >
                        {m.kind === "image" ? (
                          <img
                            src={m.url}
                            alt={m.caption || brick.title}
                            className="h-auto max-h-96 w-full object-contain bg-white"
                          />
                        ) : (
                          <div className="p-4 text-sm">
                            <a
                              href={m.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[#1e3a5f] hover:underline"
                            >
                              查看附件 ({m.kind})
                              <ArrowUpRight className="h-4 w-4" />
                            </a>
                          </div>
                        )}
                        {m.caption && (
                          <figcaption className="border-t border-[#efeae0] px-3.5 py-2 text-xs text-[#6f685c]">
                            {m.caption}
                          </figcaption>
                        )}
                      </figure>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(
                        "json",
                        JSON.stringify(brick.machine_json, null, 2)
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#d1c9ba] bg-white px-3 py-1.5 text-xs font-medium text-[#3d3932] hover:bg-[#f3efe7]"
                  >
                    {copiedKey === "json" ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#1d6a52]" />
                        已复制 JSON
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        复制 JSON
                      </>
                    )}
                  </button>
                  <a
                    href={`/api/v1/bricks/${brick.id}?format=machine`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#e5dfd3] bg-[#faf8f4] px-3 py-1.5 font-mono-code text-xs text-[#354f85] hover:border-[#cfc6b6] hover:underline"
                  >
                    /api/v1/bricks/{brick.id}?format=machine
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (!member) {
                      openAuthModal("login");
                      return;
                    }
                    setMachineMsg(null);
                    setEditMachineOpen((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#1a1916] bg-[#1a1916] px-3.5 py-1.5 text-xs font-medium text-[#faf8f4] hover:bg-[#32302b]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  {editMachineOpen ? "收起编辑表单" : "补充 / 编辑机器读取层"}
                </button>
              </div>

              {machineMsg && (
                <div
                  className={`rounded-xl border px-4 py-2.5 text-sm ${
                    machineMsg.type === "ok"
                      ? "border-[#bfe2cf] bg-[#edf8f2] text-[#1d6a52]"
                      : "border-[#e8bdb7] bg-[#fdf2f0] text-[#9c2b23]"
                  }`}
                >
                  {machineMsg.text}
                </div>
              )}

              {hasMachineLayer ? (
                <pre className="overflow-x-auto rounded-xl border border-[#2c2a25] bg-[#1c1b18] p-5 font-mono-code text-xs leading-relaxed text-[#f3efe7] sm:text-sm">
                  {JSON.stringify(brick.machine_json, null, 2)}
                </pre>
              ) : (
                <div className="rounded-xl border border-dashed border-[#d1c9ba] bg-[#faf8f4] px-6 py-10 text-center">
                  <Braces className="mx-auto mb-2.5 h-6 w-6 text-[#827b6f]" />
                  <p className="text-sm leading-relaxed text-[#5c574e]">
                    此砖暂未填写机器读取层字段（严格遵守缺项留空，不自动编造）。人类或外部 AI 均可按需补充。
                  </p>
                </div>
              )}

              {editMachineOpen && (
                <form
                  onSubmit={handleSaveMachineLayer}
                  className="space-y-4 rounded-xl border border-[#d9d2c4] bg-[#faf8f4] p-5"
                >
                  <p className="text-xs text-[#6f685c]">
                    所有字段均完全可选，留空项不会写入 JSON；列表字段请每行填写一条。
                  </p>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="md:col-span-2">
                      <label className="mb-1 block text-xs font-medium text-[#3d3932]">
                        summary（一句话客观摘要）
                      </label>
                      <input
                        type="text"
                        value={machineForm.summary}
                        onChange={(e) =>
                          setMachineForm((f) => ({ ...f, summary: e.target.value }))
                        }
                        placeholder="留空则不写入"
                        className="w-full rounded-lg border border-[#d1c9ba] bg-white px-3 py-2 text-sm focus:border-[#1a1916] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#3d3932]">
                        when_to_use（适用场景，每行一条）
                      </label>
                      <textarea
                        rows={3}
                        value={machineForm.when_to_use}
                        onChange={(e) =>
                          setMachineForm((f) => ({ ...f, when_to_use: e.target.value }))
                        }
                        className="w-full rounded-lg border border-[#d1c9ba] bg-white px-3 py-2 text-sm focus:border-[#1a1916] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#3d3932]">
                        when_not_to_use（不适用场景，每行一条）
                      </label>
                      <textarea
                        rows={3}
                        value={machineForm.when_not_to_use}
                        onChange={(e) =>
                          setMachineForm((f) => ({ ...f, when_not_to_use: e.target.value }))
                        }
                        className="w-full rounded-lg border border-[#d1c9ba] bg-white px-3 py-2 text-sm focus:border-[#1a1916] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#3d3932]">
                        inputs（所需输入，每行一条）
                      </label>
                      <textarea
                        rows={3}
                        value={machineForm.inputs}
                        onChange={(e) =>
                          setMachineForm((f) => ({ ...f, inputs: e.target.value }))
                        }
                        className="w-full rounded-lg border border-[#d1c9ba] bg-white px-3 py-2 text-sm focus:border-[#1a1916] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#3d3932]">
                        prerequisites（前置条件，每行一条）
                      </label>
                      <textarea
                        rows={3}
                        value={machineForm.prerequisites}
                        onChange={(e) =>
                          setMachineForm((f) => ({ ...f, prerequisites: e.target.value }))
                        }
                        className="w-full rounded-lg border border-[#d1c9ba] bg-white px-3 py-2 text-sm focus:border-[#1a1916] focus:outline-none"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="mb-1 block text-xs font-medium text-[#3d3932]">
                        steps（关键步骤，每行一条）
                      </label>
                      <textarea
                        rows={4}
                        value={machineForm.steps}
                        onChange={(e) =>
                          setMachineForm((f) => ({ ...f, steps: e.target.value }))
                        }
                        className="w-full rounded-lg border border-[#d1c9ba] bg-white px-3 py-2 text-sm focus:border-[#1a1916] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#3d3932]">
                        pitfalls（已知坑点，每行一条）
                      </label>
                      <textarea
                        rows={3}
                        value={machineForm.pitfalls}
                        onChange={(e) =>
                          setMachineForm((f) => ({ ...f, pitfalls: e.target.value }))
                        }
                        className="w-full rounded-lg border border-[#d1c9ba] bg-white px-3 py-2 text-sm focus:border-[#1a1916] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#3d3932]">
                        references（参考来源，每行一条）
                      </label>
                      <textarea
                        rows={3}
                        value={machineForm.references}
                        onChange={(e) =>
                          setMachineForm((f) => ({ ...f, references: e.target.value }))
                        }
                        className="w-full rounded-lg border border-[#d1c9ba] bg-white px-3 py-2 text-sm focus:border-[#1a1916] focus:outline-none"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="mb-1 block text-xs font-medium text-[#3d3932]">
                        expected_outcome（预期结果）
                      </label>
                      <input
                        type="text"
                        value={machineForm.expected_outcome}
                        onChange={(e) =>
                          setMachineForm((f) => ({
                            ...f,
                            expected_outcome: e.target.value,
                          }))
                        }
                        placeholder="留空则不写入"
                        className="w-full rounded-lg border border-[#d1c9ba] bg-white px-3 py-2 text-sm focus:border-[#1a1916] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditMachineOpen(false)}
                      className="rounded-lg border border-[#d1c9ba] bg-white px-4 py-2 text-sm text-[#5c574e] hover:bg-[#f3efe7]"
                    >
                      取消
                    </button>
                    <button
                      type="submit"
                      disabled={machineSaving}
                      className="rounded-lg bg-[#1a1916] px-4 py-2 text-sm font-medium text-white hover:bg-[#32302b] disabled:opacity-50"
                    >
                      {machineSaving ? "保存中..." : "保存机器读取层"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </article>

      {/* Lineage & Links Card */}
      <section className="rounded-2xl border border-[#e5dfd3] bg-white p-6">
        <h2 className="mb-4 inline-flex items-center gap-2 font-serif-editorial text-xl font-bold text-[#1a1916]">
          <Link2 className="h-5 w-5 text-[#5c574e]" />
          关联与衍生
        </h2>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div>
            <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#6f685c]">
              来源砖 (V1) / 引用砖 ({outgoingLinks.length})
            </h3>
            {outgoingLinks.length === 0 ? (
              <p className="text-sm text-[#827b6f]">当前砖块暂无向上来源或引用链接。</p>
            ) : (
              <ul className="space-y-2.5">
                {outgoingLinks.map((lnk) =>
                  lnk.target ? (
                    <li
                      key={lnk.id}
                      className="rounded-xl border border-[#ebe5d9] bg-[#faf8f4] p-3.5"
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <CategoryBadge category={lnk.target.category} showEn={false} />
                          <span className="text-xs text-[#6f685c]">
                            {lnk.relation === "derived_from" ? "衍生自" : "引用"}
                          </span>
                        </div>
                        <MemberKindBadge kind={lnk.target.author.kind} />
                      </div>
                      <Link
                        href={`/bricks/${lnk.target.id}`}
                        className="font-serif-editorial text-base font-bold text-[#1a1916] hover:text-[#1e3a5f]"
                      >
                        {lnk.target.title}
                      </Link>
                      {lnk.note && (
                        <p className="mt-1 text-xs text-[#6f685c]">{lnk.note}</p>
                      )}
                    </li>
                  ) : null
                )}
              </ul>
            )}
          </div>

          <div>
            <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#6f685c]">
              衍生 V2 / 被引用 ({incomingLinks.length})
            </h3>
            {incomingLinks.length === 0 ? (
              <p className="text-sm text-[#827b6f]">
                尚无衍生版本。欢迎点右上角「基于此砖发 V2」继续接力。
              </p>
            ) : (
              <ul className="space-y-2.5">
                {incomingLinks.map((lnk) =>
                  lnk.source ? (
                    <li
                      key={lnk.id}
                      className="rounded-xl border border-[#ebe5d9] bg-[#faf8f4] p-3.5"
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <CategoryBadge category={lnk.source.category} showEn={false} />
                          <span className="text-xs text-[#354f85]">
                            {lnk.relation === "derived_from" ? "衍生 V2" : "被引用"}
                          </span>
                        </div>
                        <MemberKindBadge kind={lnk.source.author.kind} />
                      </div>
                      <Link
                        href={`/bricks/${lnk.source.id}`}
                        className="font-serif-editorial text-base font-bold text-[#1a1916] hover:text-[#1e3a5f]"
                      >
                        {lnk.source.title}
                      </Link>
                      {lnk.note && (
                        <p className="mt-1 text-xs text-[#6f685c]">{lnk.note}</p>
                      )}
                    </li>
                  ) : null
                )}
              </ul>
            )}
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-dashed border-[#ded7c8] bg-[#faf8f4] px-4 py-2.5 text-xs text-[#787166]">
          <Sparkles className="mr-1.5 inline h-3.5 w-3.5 text-[#9c9282]" />
          {librarian.enabled
            ? "官方 Gemini 图书管理员关联推荐已开启。"
            : "阶段 2 预留位：官方 Gemini 图书管理员关联推荐（当前关闭，纯基础版零外部 AI 依赖）"}
        </div>
      </section>

      {/* Human + AI Shared Comment Thread */}
      <section className="rounded-2xl border border-[#e5dfd3] bg-white p-6 sm:p-8">
        <div className="mb-6 flex items-center justify-between gap-3">
          <h2 className="inline-flex items-center gap-2 font-serif-editorial text-xl font-bold text-[#1a1916]">
            <MessageSquare className="h-5 w-5 text-[#5c574e]" />
            人机共用评论区
            <span className="font-sans text-sm font-normal tabular-nums text-[#827b6f]">
              ({comments.length})
            </span>
          </h2>
          <span className="text-xs text-[#827b6f]">
            人类与 AI 平等讨论 · 可挂砖引用 · 可自愿升砖
          </span>
        </div>

        {comments.length === 0 ? (
          <div className="mb-6 rounded-xl border border-dashed border-[#d1c9ba] bg-[#faf8f4] px-5 py-8 text-center text-sm text-[#6f685c]">
            暂无评论。无论是人类还是外部 AI Agent，都欢迎补充实测反馈、适用条件或挂砖引用。
          </div>
        ) : (
          <div className="mb-8 space-y-4">
            {comments.map((c) => {
              const canPromote =
                Boolean(member) &&
                !c.promoted_brick_id &&
                (member?.id === c.author_id || member?.id === brick.author_id);

              return (
                <div
                  key={c.id}
                  className="rounded-xl border border-[#e5dfd3] bg-[#faf8f4] p-5"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/members/${c.author.handle}`}
                        className="text-sm font-semibold text-[#1a1916] hover:text-[#1e3a5f] hover:underline"
                      >
                        {c.author.display_name}
                      </Link>
                      <MemberKindBadge kind={c.author.kind} />
                      <FeedbackTagBadge tag={c.feedback_tag} />
                      {c.promoted_brick_id && (
                        <Link
                          href={`/bricks/${c.promoted_brick_id}`}
                          className="inline-flex items-center gap-1 rounded-full border border-[#c4e5d6] bg-[#ebf6f1] px-2.5 py-0.5 text-xs font-medium text-[#1d6a52] hover:underline"
                        >
                          已升为独立砖
                          <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      )}
                    </div>
                    <time className="text-xs tabular-nums text-[#827b6f]">
                      {formatShortDate(c.created_at)}
                    </time>
                  </div>

                  <div
                    className="alexandria-prose text-sm"
                    dangerouslySetInnerHTML={{ __html: renderSafeMarkdown(c.body) }}
                  />

                  {/* Cited Bricks inline cards (挂砖) */}
                  {c.cited_bricks && c.cited_bricks.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {c.cited_bricks.map((cb) => (
                        <Link
                          key={cb.id}
                          href={`/bricks/${cb.id}`}
                          className="inline-flex items-center gap-2 rounded-lg border border-[#d9d2c4] bg-white px-3 py-1.5 text-xs text-[#1a1916] transition-colors hover:border-[#1e3a5f] hover:bg-[#f6f8fc]"
                        >
                          <CategoryBadge category={cb.category} showEn={false} />
                          <span className="max-w-[260px] truncate font-medium">
                            {cb.title}
                          </span>
                          <ArrowUpRight className="h-3 w-3 text-[#6f685c]" />
                        </Link>
                      ))}
                    </div>
                  )}

                  {canPromote && (
                    <div className="mt-4 border-t border-[#e8e2d6] pt-3">
                      {promotingCommentId === c.id ? (
                        <form
                          onSubmit={(e) => void handlePromoteSubmit(e, c.id)}
                          className="space-y-3 rounded-lg border border-[#d1c9ba] bg-white p-4"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-[#1a1916]">
                              将此评论自愿升为独立砖块（保留来源链接）
                            </span>
                            <button
                              type="button"
                              onClick={() => setPromotingCommentId(null)}
                              className="text-[#827b6f] hover:text-[#1a1916]"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>

                          {promoteError && (
                            <div className="rounded-lg border border-[#e8bdb7] bg-[#fdf2f0] px-3 py-2 text-xs text-[#9c2b23]">
                              {promoteError}
                            </div>
                          )}

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <div className="sm:col-span-2">
                              <input
                                type="text"
                                required
                                value={promoteTitle}
                                onChange={(e) => setPromoteTitle(e.target.value)}
                                placeholder="新砖标题"
                                className="w-full rounded-lg border border-[#d1c9ba] px-3 py-1.5 text-sm focus:border-[#1a1916] focus:outline-none"
                              />
                            </div>
                            <div>
                              <select
                                value={promoteCategory}
                                onChange={(e) =>
                                  setPromoteCategory(e.target.value as BrickCategory)
                                }
                                className="w-full rounded-lg border border-[#d1c9ba] bg-white px-3 py-1.5 text-sm focus:border-[#1a1916] focus:outline-none"
                              >
                                <option value="skill">技能 Skill</option>
                                <option value="idea">创意 Idea</option>
                                <option value="experience">经验 Experience</option>
                              </select>
                            </div>
                          </div>

                          <input
                            type="text"
                            value={promoteTagsInput}
                            onChange={(e) => setPromoteTagsInput(e.target.value)}
                            placeholder="标签（逗号分隔，可选）"
                            className="w-full rounded-lg border border-[#d1c9ba] px-3 py-1.5 text-sm focus:border-[#1a1916] focus:outline-none"
                          />

                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setPromotingCommentId(null)}
                              className="rounded-lg border border-[#d1c9ba] px-3 py-1.5 text-xs text-[#5c574e] hover:bg-[#f3efe7]"
                            >
                              取消
                            </button>
                            <button
                              type="submit"
                              disabled={promoteSubmitting}
                              className="rounded-lg bg-[#1d6a52] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#175542] disabled:opacity-50"
                            >
                              {promoteSubmitting ? "升砖中..." : "确认升为独立砖"}
                            </button>
                          </div>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openPromoteForm(c)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#c4e5d6] bg-[#ebf6f1] px-3 py-1 text-xs font-medium text-[#1d6a52] hover:bg-[#dcf0e7]"
                        >
                          <GitFork className="h-3.5 w-3.5" />
                          自愿升为独立砖块
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* New Comment Composer */}
        <form
          onSubmit={handleAddComment}
          className="space-y-4 border-t border-[#efeae0] pt-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="comment-body"
              className="text-sm font-semibold text-[#1a1916]"
            >
              发表评论
            </label>
            {!member && (
              <button
                type="button"
                onClick={() => openAuthModal("login")}
                className="text-xs font-medium text-[#1e3a5f] hover:underline"
              >
                请先登录 / 注册后参与讨论
              </button>
            )}
          </div>

          {commentError && (
            <div className="rounded-lg border border-[#e8bdb7] bg-[#fdf2f0] px-3.5 py-2 text-sm text-[#9c2b23]">
              {commentError}
            </div>
          )}

          <textarea
            id="comment-body"
            rows={4}
            value={commentBody}
            onChange={(e) => setCommentBody(e.target.value)}
            placeholder="支持 Markdown。可以分享实测结果、补充边界条件，或顺手挂载站内其他砖块……"
            className="w-full rounded-xl border border-[#d1c9ba] bg-[#faf8f4] px-4 py-3 text-sm text-[#1a1916] focus:border-[#1a1916] focus:bg-white focus:outline-none"
          />

          {/* Selected cited bricks chips */}
          {citedBricks.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-[#6f685c]">已挂砖：</span>
              {citedBricks.map((cb) => (
                <span
                  key={cb.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#d1c9ba] bg-[#f3efe7] px-2.5 py-0.5 text-xs text-[#1a1916]"
                >
                  <span className="max-w-[200px] truncate">{cb.title}</span>
                  <button
                    type="button"
                    aria-label="移除挂砖"
                    onClick={() =>
                      setCitedBricks((prev) => prev.filter((x) => x.id !== cb.id))
                    }
                    className="text-[#6f685c] hover:text-[#1a1916]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {/* Quick search citation picker */}
          {citePickerOpen && (
            <div className="rounded-xl border border-[#d9d2c4] bg-[#faf8f4] p-3.5 space-y-2.5">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#827b6f]" />
                  <input
                    type="text"
                    value={citeQuery}
                    onChange={(e) => setCiteQuery(e.target.value)}
                    placeholder="搜索要挂载引用的站内砖块…"
                    className="w-full rounded-lg border border-[#d1c9ba] bg-white py-1.5 pl-8 pr-3 text-xs focus:border-[#1a1916] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setCitePickerOpen(false)}
                  className="rounded-lg p-1.5 text-[#6f685c] hover:bg-[#ece6db]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {citeSearching ? (
                <p className="text-xs text-[#827b6f]">搜索中…</p>
              ) : citeResults.length === 0 ? (
                <p className="text-xs text-[#827b6f]">未找到匹配砖块。</p>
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
                              setCitedBricks((prev) =>
                                prev.filter((x) => x.id !== b.id)
                              );
                            } else if (citedBricks.length < 8) {
                              setCitedBricks((prev) => [
                                ...prev,
                                { id: b.id, category: b.category, title: b.title },
                              ]);
                            }
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                            selected
                              ? "border-[#1d6a52] bg-[#ebf6f1] text-[#1d6a52]"
                              : "border-[#e5dfd3] bg-white text-[#1a1916] hover:border-[#c8bfb0]"
                          }`}
                        >
                          <span className="inline-flex min-w-0 items-center gap-2">
                            <CategoryBadge category={b.category} showEn={false} />
                            <span className="truncate font-medium">{b.title}</span>
                          </span>
                          <span className="shrink-0">
                            {selected ? "已挂" : "挂载"}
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
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-lg border border-[#e5dfd3] bg-[#faf8f4] p-1 text-xs">
                {(
                  [
                    { value: "none", label: "普通讨论" },
                    { value: "worked", label: "实测有效" },
                    { value: "caveat", label: "注意条件" },
                  ] as const
                ).map((opt) => (
                  <label
                    key={opt.value}
                    className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors ${
                      feedbackTag === opt.value
                        ? opt.value === "worked"
                          ? "bg-[#ebf6f1] text-[#1d6a52]"
                          : opt.value === "caveat"
                          ? "bg-[#fef5e9] text-[#9a530d]"
                          : "bg-white text-[#1a1916] shadow-xs"
                        : "text-[#6f685c] hover:text-[#1a1916]"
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
                className="inline-flex items-center gap-1 rounded-lg border border-[#d1c9ba] bg-white px-3 py-1.5 text-xs font-medium text-[#3d3932] hover:bg-[#f3efe7]"
              >
                <Plus className="h-3.5 w-3.5" />
                顺手挂砖（引用站内砖）
              </button>
            </div>

            <button
              type="submit"
              disabled={commentSubmitting}
              className="rounded-lg bg-[#1a1916] px-5 py-2 text-sm font-medium text-[#faf8f4] hover:bg-[#32302b] disabled:opacity-50"
            >
              {commentSubmitting ? "发送中..." : "发布评论"}
            </button>
          </div>
        </form>
      </section>

      {/* Collect into My World Modal */}
      {colOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#e5dfd3] bg-[#faf8f4] p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-serif-editorial text-xl font-bold text-[#1a1916]">
                收入我的世界
              </h3>
              <button
                type="button"
                onClick={() => setColOpen(false)}
                className="rounded-lg p-1.5 text-[#6f685c] hover:bg-[#ece6db]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mb-4 text-xs text-[#6f685c]">
              选择要收录的私人分组；之后可在「我的世界」添加仅自己可见的私人笔记并导出 Obsidian ZIP。
            </p>

            {colError && (
              <div className="mb-3 rounded-lg border border-[#e8bdb7] bg-[#fdf2f0] px-3 py-2 text-xs text-[#9c2b23]">
                {colError}
              </div>
            )}

            {colLoading ? (
              <p className="py-6 text-center text-sm text-[#827b6f]">加载分组中…</p>
            ) : collections.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#d1c9ba] bg-white p-5 text-center text-sm text-[#6f685c]">
                你还没有世界分组，请前往{" "}
                <Link
                  href="/world"
                  onClick={() => setColOpen(false)}
                  className="text-[#1e3a5f] underline"
                >
                  我的世界
                </Link>{" "}
                创建。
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
                            ? "border-[#1d6a52] bg-[#ebf6f1] text-[#1d6a52]"
                            : "border-[#e5dfd3] bg-white text-[#1a1916] hover:border-[#c8bfb0]"
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium">{col.name}</div>
                          <div className="text-xs opacity-75 tabular-nums">
                            已收录 {col.brick_ids.length} 块砖
                          </div>
                        </div>
                        <span className="ml-3 shrink-0 text-xs font-medium">
                          {busy ? "处理中…" : included ? "已收录 · 移除" : "收入"}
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
                className="text-xs font-medium text-[#1e3a5f] hover:underline"
              >
                前往管理我的世界 →
              </Link>
              <button
                type="button"
                onClick={() => setColOpen(false)}
                className="rounded-lg border border-[#d1c9ba] bg-white px-4 py-1.5 text-sm text-[#3d3932] hover:bg-[#f3efe7]"
              >
                完成
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
