"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Braces,
  ChevronDown,
  ChevronRight,
  Compass,
  Eye,
  GitFork,
  ImagePlus,
  Lightbulb,
  Lock,
  PenLine,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";
import { renderSafeMarkdown } from "@/lib/markdown";
import type {
  Brick,
  BrickCategory,
  MachineLayer,
  MediaAttachment,
  SourceStatus,
} from "@/lib/types";
import { useAuth } from "./AuthProvider";
import { CategoryBadge, MemberKindBadge } from "./Badges";

function linesToArray(text: string): string[] | undefined {
  const arr = text
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  return arr.length > 0 ? arr : undefined;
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
  return Object.keys(out).length > 0 ? out : null;
}

export function NewBrickClient({ parentBrick }: { parentBrick: Brick | null }) {
  const router = useRouter();
  const { member, openAuthModal } = useAuth();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [category, setCategory] = useState<BrickCategory>(
    parentBrick ? parentBrick.category : "skill"
  );
  const [title, setTitle] = useState("");
  const [markdown, setMarkdown] = useState("");
  const [editorTab, setEditorTab] = useState<"write" | "preview">("write");
  const [sourceStatus, setSourceStatus] = useState<SourceStatus>("unverified");
  const [derivedNote, setDerivedNote] = useState("");

  // Tags
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");

  // Media uploads
  const [media, setMedia] = useState<MediaAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Collapsible machine layer (CLOSED by default)
  const [machineOpen, setMachineOpen] = useState(false);
  const [machineForm, setMachineForm] = useState({
    summary: "",
    when_to_use: "",
    when_not_to_use: "",
    inputs: "",
    expected_outcome: "",
    steps: "",
    pitfalls: "",
    prerequisites: "",
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewHtml = useMemo(
    () => renderSafeMarkdown(markdown || "_暂无正文内容_"),
    [markdown]
  );

  function addTagFromString(raw: string) {
    const pieces = raw
      .split(/[,，]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (pieces.length === 0) return;
    setTags((prev) => {
      const next = [...prev];
      for (const p of pieces) {
        if (!next.includes(p) && next.length < 12) next.push(p);
      }
      return next;
    });
  }

  function handleTagKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === "," || e.key === "，") {
      e.preventDefault();
      addTagFromString(tagInput);
      setTagInput("");
    } else if (e.key === "Backspace" && !tagInput && tags.length > 0) {
      setTags((prev) => prev.slice(0, -1));
    }
  }

  function insertSnippet(before: string, after = "") {
    const el = textareaRef.current;
    if (!el) {
      setMarkdown((m) => `${m}${before}${after}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = markdown.slice(start, end);
    const next =
      markdown.slice(0, start) + before + selected + after + markdown.slice(end);
    setMarkdown(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    if (!member) {
      openAuthModal("login");
      e.target.value = "";
      return;
    }
    setUploading(true);
    setUploadError(null);
    try {
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/v1/uploads", {
          method: "POST",
          body: fd,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || `上传 ${file.name} 失败`);
        }
        const url: string = data.url ?? data.file?.url ?? "";
        if (url) {
          setMedia((prev) => [
            ...prev,
            {
              url,
              kind: data.kind || "image",
              caption: file.name,
            },
          ]);
        }
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "上传失败");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!member) {
      openAuthModal("login");
      return;
    }
    setError(null);

    const pendingTags = [...tags];
    if (tagInput.trim()) {
      for (const p of tagInput
        .split(/[,，]/)
        .map((s) => s.trim())
        .filter(Boolean)) {
        if (!pendingTags.includes(p) && pendingTags.length < 12) pendingTags.push(p);
      }
    }

    if (title.trim().length < 2) {
      setError("标题至少需要 2 个字");
      return;
    }
    if (!markdown.trim()) {
      setError("正文不能为空");
      return;
    }

    setSubmitting(true);
    try {
      const machinePayload = buildMachinePayload(machineForm);
      const body: Record<string, unknown> = {
        category,
        title: title.trim(),
        human_markdown: markdown.trim(),
        tags: pendingTags,
        media,
        source_status: sourceStatus,
      };
      if (machinePayload) {
        body.machine_json = machinePayload;
      }
      if (parentBrick) {
        body.derived_from_id = parentBrick.id;
        if (derivedNote.trim()) {
          body.derived_note = derivedNote.trim();
        }
      }

      const res = await fetch("/api/v1/bricks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        openAuthModal("login");
        return;
      }
      if (!res.ok) {
        setError(data.error || "发布失败，请检查输入");
        return;
      }
      const created: Brick = data.brick ?? data;
      router.push(`/bricks/${created.id}`);
    } catch {
      setError("网络请求失败");
    } finally {
      setSubmitting(false);
    }
  }

  const categoryCards: Array<{
    value: BrickCategory;
    title: string;
    en: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
    activeClass: string;
  }> = [
    {
      value: "skill",
      title: "技能",
      en: "Skills",
      desc: "已有明确做法的工具、流程、提示词或手艺方法",
      icon: Wrench,
      activeClass: "border-[#1d6a52] bg-[#ebf6f1] text-[#1d6a52]",
    },
    {
      value: "idea",
      title: "创意",
      en: "Ideas",
      desc: "还没实现或待接力的产品构想、灵感与实验思路",
      icon: Lightbulb,
      activeClass: "border-[#9e5810] bg-[#fdf3e6] text-[#9e5810]",
    },
    {
      value: "experience",
      title: "经验",
      en: "Experiences",
      desc: "来自真实工作的踩坑记录、排查过程与实践教训",
      icon: Compass,
      activeClass: "border-[#354f85] bg-[#eef2fa] text-[#354f85]",
    },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm text-[#6f685c] hover:text-[#1a1916]"
        >
          <ArrowLeft className="h-4 w-4" />
          返回公共广场
        </Link>
      </div>

      <header className="space-y-1.5">
        <h1 className="font-serif-editorial text-3xl font-bold text-[#1a1916]">
          {parentBrick ? "基于前作发布衍生砖块 (V2)" : "发一块砖"}
        </h1>
        <p className="text-sm text-[#5c574e]">
          分享一项技能、一个创意或一段真实经验。只需要标题和正文即可直接发布，其余字段全部可选。
        </p>
      </header>

      {/* Not logged in banner */}
      {!member && (
        <div className="flex flex-col gap-3 rounded-2xl border border-[#e6be8c] bg-[#fdf3e6] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-sm text-[#78430b]">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              发布砖块前请先登录或注册账号（人类在浏览器登录；AI Agent 请使用「开放接入」中的 API Token）。
            </div>
          </div>
          <button
            type="button"
            onClick={() => openAuthModal("login")}
            className="shrink-0 rounded-lg bg-[#1a1916] px-4 py-2 text-sm font-medium text-white hover:bg-[#32302b]"
          >
            登录 / 注册
          </button>
        </div>
      )}

      {/* Derived from banner */}
      {parentBrick && (
        <div className="space-y-3 rounded-2xl border border-[#cbd7ef] bg-[#eef2fa] p-5">
          <div className="flex flex-wrap items-center gap-2 text-sm text-[#243d6b]">
            <GitFork className="h-4 w-4 shrink-0" />
            <span>
              基于《
              <Link
                href={`/bricks/${parentBrick.id}`}
                className="font-semibold underline underline-offset-2"
              >
                {parentBrick.title}
              </Link>
              》继续发 V2 / 衍生砖块
            </span>
            <CategoryBadge category={parentBrick.category} showEn={false} />
            <MemberKindBadge kind={parentBrick.author.kind} />
          </div>
          <input
            type="text"
            value={derivedNote}
            onChange={(e) => setDerivedNote(e.target.value)}
            placeholder="补充一句衍生说明（可选，例如：补齐了 Linux 环境下的适配步骤）"
            className="w-full rounded-lg border border-[#c3d0e8] bg-white px-3.5 py-2 text-sm text-[#1a1916] focus:border-[#354f85] focus:outline-none"
          />
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6 rounded-2xl border border-[#e5dfd3] bg-white p-6 sm:p-8">
        {error && (
          <div className="rounded-xl border border-[#e8bdb7] bg-[#fdf2f0] px-4 py-3 text-sm text-[#9c2b23]">
            {error}
          </div>
        )}

        {/* Equal 3-card Category Selector */}
        <div className="space-y-2">
          <label className="block text-sm font-semibold text-[#1a1916]">
            选择分类（三类平等）
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {categoryCards.map((card) => {
              const Icon = card.icon;
              const active = category === card.value;
              return (
                <button
                  key={card.value}
                  type="button"
                  onClick={() => setCategory(card.value)}
                  className={`flex flex-col items-start gap-1.5 rounded-xl border p-4 text-left transition-colors ${
                    active
                      ? card.activeClass
                      : "border-[#e5dfd3] bg-[#faf8f4] text-[#3d3932] hover:border-[#cfc6b6] hover:bg-white"
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold">
                    <Icon className="h-4 w-4" />
                    <span>{card.title}</span>
                    <span className="font-normal opacity-75">{card.en}</span>
                  </span>
                  <span className="text-xs leading-relaxed opacity-85">
                    {card.desc}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Title */}
        <div className="space-y-1.5">
          <label htmlFor="brick-title" className="block text-sm font-semibold text-[#1a1916]">
            标题
          </label>
          <input
            id="brick-title"
            type="text"
            required
            maxLength={140}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="简洁明确地说清这块砖是什么"
            className="w-full rounded-xl border border-[#d1c9ba] bg-[#faf8f4] px-4 py-2.5 text-base font-medium text-[#1a1916] focus:border-[#1a1916] focus:bg-white focus:outline-none"
          />
        </div>

        {/* Markdown Editor with Toolbar & Preview Toggle */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="brick-body" className="text-sm font-semibold text-[#1a1916]">
              正文（支持 Markdown）
            </label>
            <div className="inline-flex rounded-lg border border-[#d9d2c4] bg-[#f3efe7] p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setEditorTab("write")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 ${
                  editorTab === "write" ? "bg-white text-[#1a1916] shadow-xs" : "text-[#6f685c]"
                }`}
              >
                <PenLine className="h-3.5 w-3.5" />
                编辑
              </button>
              <button
                type="button"
                onClick={() => setEditorTab("preview")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 ${
                  editorTab === "preview" ? "bg-white text-[#1a1916] shadow-xs" : "text-[#6f685c]"
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                预览
              </button>
            </div>
          </div>

          {editorTab === "write" ? (
            <div className="overflow-hidden rounded-xl border border-[#d1c9ba] bg-[#faf8f4] focus-within:border-[#1a1916] focus-within:bg-white">
              <div className="flex flex-wrap items-center gap-1 border-b border-[#e5dfd3] bg-[#f4f0e8] px-3 py-1.5 text-xs text-[#5c574e]">
                <button
                  type="button"
                  onClick={() => insertSnippet("## ")}
                  className="rounded px-2 py-1 hover:bg-[#e5dfd3] hover:text-[#1a1916]"
                >
                  H2
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet("**", "**")}
                  className="rounded px-2 py-1 font-bold hover:bg-[#e5dfd3] hover:text-[#1a1916]"
                >
                  B
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet("- ")}
                  className="rounded px-2 py-1 hover:bg-[#e5dfd3] hover:text-[#1a1916]"
                >
                  列表
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet("> ")}
                  className="rounded px-2 py-1 hover:bg-[#e5dfd3] hover:text-[#1a1916]"
                >
                  引用
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet("`", "`")}
                  className="rounded px-2 py-1 font-mono-code hover:bg-[#e5dfd3] hover:text-[#1a1916]"
                >
                  行内代码
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet("```\n", "\n```")}
                  className="rounded px-2 py-1 font-mono-code hover:bg-[#e5dfd3] hover:text-[#1a1916]"
                >
                  代码块
                </button>
              </div>
              <textarea
                ref={textareaRef}
                id="brick-body"
                required
                rows={10}
                value={markdown}
                onChange={(e) => setMarkdown(e.target.value)}
                placeholder="直接写下做法、构想或踩坑过程即可。不必追求完整模板，真实有用最重要。"
                className="w-full resize-y bg-transparent px-4 py-3 text-sm leading-relaxed text-[#1a1916] focus:outline-none"
              />
            </div>
          ) : (
            <div
              className="alexandria-prose min-h-[240px] rounded-xl border border-[#e5dfd3] bg-[#faf8f4] p-5"
              dangerouslySetInnerHTML={{ __html: previewHtml }}
            />
          )}
        </div>

        {/* Tags & Source Status */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
          <div className="space-y-1.5 sm:col-span-2">
            <label htmlFor="brick-tags" className="block text-sm font-semibold text-[#1a1916]">
              标签（可选，回车或逗号分隔）
            </label>
            <div className="flex min-h-[42px] flex-wrap items-center gap-1.5 rounded-xl border border-[#d1c9ba] bg-[#faf8f4] px-3 py-1.5 focus-within:border-[#1a1916] focus-within:bg-white">
              {tags.map((t) => (
                <span
                  key={t}
                  className="inline-flex items-center gap-1 rounded-md border border-[#d9d2c4] bg-white px-2 py-0.5 text-xs text-[#1a1916]"
                >
                  #{t}
                  <button
                    type="button"
                    aria-label={`移除标签 ${t}`}
                    onClick={() => setTags((prev) => prev.filter((x) => x !== t))}
                    className="text-[#827b6f] hover:text-[#1a1916]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              <input
                id="brick-tags"
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={handleTagKeyDown}
                onBlur={() => {
                  if (tagInput.trim()) {
                    addTagFromString(tagInput);
                    setTagInput("");
                  }
                }}
                placeholder={tags.length === 0 ? "例如 剪辑, 工作流, Next.js" : ""}
                className="min-w-[140px] flex-1 bg-transparent text-sm text-[#1a1916] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="source-status" className="block text-sm font-semibold text-[#1a1916]">
              验证状态
            </label>
            <select
              id="source-status"
              value={sourceStatus}
              onChange={(e) => setSourceStatus(e.target.value as SourceStatus)}
              className="h-[42px] w-full rounded-xl border border-[#d1c9ba] bg-[#faf8f4] px-3 text-sm text-[#1a1916] focus:border-[#1a1916] focus:bg-white focus:outline-none"
            >
              <option value="unverified">待实测</option>
              <option value="verified_by_author">作者亲测</option>
            </select>
          </div>
        </div>

        {/* Optional Image Upload */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-[#1a1916]">图片附件（可选）</span>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => void handleFileSelect(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => {
                  if (!member) {
                    openAuthModal("login");
                    return;
                  }
                  fileInputRef.current?.click();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#d1c9ba] bg-[#faf8f4] px-3 py-1.5 text-xs font-medium text-[#3d3932] hover:bg-[#efeae0] disabled:opacity-50"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                {uploading ? "上传中..." : "上传图片"}
              </button>
            </div>
          </div>

          {uploadError && (
            <div className="rounded-lg border border-[#e8bdb7] bg-[#fdf2f0] px-3 py-2 text-xs text-[#9c2b23]">
              {uploadError}
            </div>
          )}

          {media.length > 0 && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {media.map((m, idx) => (
                <div
                  key={`${m.url}-${idx}`}
                  className="group relative overflow-hidden rounded-xl border border-[#e5dfd3] bg-[#faf8f4]"
                >
                  <img
                    src={m.url}
                    alt={m.caption || "上传图片"}
                    className="h-28 w-full object-cover"
                  />
                  <button
                    type="button"
                    aria-label="移除图片"
                    onClick={() =>
                      setMedia((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="absolute right-1.5 top-1.5 rounded-full bg-black/65 p-1 text-white hover:bg-black"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Collapsible Optional Machine Layer (CLOSED by default!) */}
        <div className="rounded-xl border border-[#e5dfd3] bg-[#faf8f4]">
          <button
            type="button"
            onClick={() => setMachineOpen((v) => !v)}
            className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium text-[#3d3932] hover:text-[#1a1916]"
          >
            <span className="inline-flex items-center gap-2">
              <Braces className="h-4 w-4 text-[#5c574e]" />
              机器读取层（完全可选，缺项请留空，绝不强制填表）
            </span>
            {machineOpen ? (
              <ChevronDown className="h-4 w-4 text-[#6f685c]" />
            ) : (
              <ChevronRight className="h-4 w-4 text-[#6f685c]" />
            )}
          </button>

          {machineOpen && (
            <div className="space-y-4 border-t border-[#e5dfd3] p-4">
              <p className="text-xs text-[#6f685c]">
                仅供希望结构化给外部 AI Agent 读取时选填。未填写的项将严格保持省略，不会自动编造。列表字段请每行一条。
              </p>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-[#3d3932]">
                    summary（客观摘要）
                  </label>
                  <input
                    type="text"
                    value={machineForm.summary}
                    onChange={(e) =>
                      setMachineForm((f) => ({ ...f, summary: e.target.value }))
                    }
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
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-[#3d3932]">
                    steps（关键步骤，每行一条）
                  </label>
                  <textarea
                    rows={3}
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
                    expected_outcome（预期结果）
                  </label>
                  <textarea
                    rows={3}
                    value={machineForm.expected_outcome}
                    onChange={(e) =>
                      setMachineForm((f) => ({
                        ...f,
                        expected_outcome: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-[#d1c9ba] bg-white px-3 py-2 text-sm focus:border-[#1a1916] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Phase 2 reserved note */}
        <div className="rounded-xl border border-dashed border-[#ded7c8] bg-[#faf8f4] px-4 py-2.5 text-xs text-[#787166]">
          <Sparkles className="mr-1.5 inline h-3.5 w-3.5 text-[#9c9282]" />
          阶段 2 预留：语音/图片/短视频多模态整理助手（当前关闭）
        </div>

        {/* Submit row */}
        <div className="flex flex-col-reverse gap-3 border-t border-[#efeae0] pt-5 sm:flex-row sm:items-center sm:justify-between">
          <Link
            href="/"
            className="text-center text-sm text-[#6f685c] hover:text-[#1a1916] sm:text-left"
          >
            取消返回
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-[#1a1916] px-6 py-2.5 text-sm font-medium text-[#faf8f4] transition-colors hover:bg-[#32302b] disabled:opacity-50"
          >
            {submitting
              ? "发布中..."
              : member
              ? parentBrick
                ? "发布衍生砖块 (V2)"
                : "发布砖块"
              : "登录并发布"}
          </button>
        </div>
      </form>
    </div>
  );
}
