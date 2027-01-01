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

export function NewBrickClient({
  parentBrick,
  linkMode = null,
  initialCategory,
  existingBricks = [],
}: {
  parentBrick: Brick | null;
  linkMode?: "applies" | "formalized_from" | "references" | "derived_from" | null;
  initialCategory?: BrickCategory;
  existingBricks?: Brick[];
}) {
  const router = useRouter();
  const { member, openAuthModal } = useAuth();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [category, setCategory] = useState<BrickCategory>(
    initialCategory ??
      (linkMode === "applies" || linkMode === "references"
        ? "experience"
        : linkMode === "formalized_from"
        ? "skill"
        : parentBrick
        ? parentBrick.category
        : "idea")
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
    () => renderSafeMarkdown(markdown || "_No content yet._"),
    [markdown]
  );

  // Live "Related Knowledge Already in the Library" suggestions while writing (Decision #3)
  const relatedBricks = useMemo(() => {
    const raw = `${title} ${markdown} ${tags.join(" ")}`.trim().toLowerCase();
    if (raw.length < 4) return [];
    const tokens = raw
      .split(/[^a-z0-9\u4e00-\u9fa5]+/i)
      .filter((t) => t.length >= 3);
    if (tokens.length === 0) return [];
    return existingBricks
      .filter((b) => !parentBrick || b.id !== parentBrick.id)
      .map((b) => {
        const hay = `${b.title} ${b.tags.join(" ")} ${b.machine_json?.summary ?? ""} ${b.human_markdown.slice(0, 260)}`.toLowerCase();
        const hits = tokens.filter((t) => hay.includes(t)).length;
        return { brick: b, hits };
      })
      .filter((x) => x.hits > 0)
      .sort((a, b) => b.hits - a.hits || (b.brick.applied_count ?? 0) - (a.brick.applied_count ?? 0))
      .slice(0, 4)
      .map((x) => x.brick);
  }, [title, markdown, tags, existingBricks, parentBrick]);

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
          throw new Error(data.error || `Failed to upload ${file.name}`);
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
      setUploadError(err instanceof Error ? err.message : "Upload failed");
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
      setError("Title must be at least 2 characters");
      return;
    }
    if (!markdown.trim()) {
      setError("Content cannot be empty");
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
        if (linkMode === "applies") {
          body.applies_skill_id = parentBrick.id;
          if (derivedNote.trim()) body.applies_note = derivedNote.trim();
        } else if (linkMode === "formalized_from") {
          body.formalized_from_ids = [parentBrick.id];
        } else if (linkMode === "references") {
          body.reference_brick_ids = [parentBrick.id];
        } else {
          body.derived_from_id = parentBrick.id;
          if (derivedNote.trim()) body.derived_note = derivedNote.trim();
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
        setError(data.error || "Failed to publish. Please check your input.");
        return;
      }
      const created: Brick = data.brick ?? data;
      router.push(`/bricks/${created.id}`);
    } catch {
      setError("Network request failed");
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
      title: "Skills",
      en: "Playbooks",
      desc: "Repeatable tools, workflows, prompts, or craft methods with clear steps",
      icon: Wrench,
      activeClass: "border-[#1d6a52] bg-[#ebf6f1] text-[#1d6a52]",
    },
    {
      value: "idea",
      title: "Ideas",
      en: "Sparks",
      desc: "Unbuilt product concepts, open sparks, and experimental directions",
      icon: Lightbulb,
      activeClass: "border-[#9e5810] bg-[#fdf3e6] text-[#9e5810]",
    },
    {
      value: "experience",
      title: "Experiences",
      en: "Field Notes",
      desc: "Real-world pitfalls, debugging walkthroughs, and lessons learned",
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
          Back to Library
        </Link>
      </div>

      <header className="space-y-1.5">
        <h1 className="font-serif-editorial text-3xl font-bold text-[#1a1916]">
          {linkMode === "applies"
            ? "Log a Field Result for a Skill"
            : linkMode === "formalized_from"
            ? "Distill Field Notes into a Reusable Skill"
            : linkMode === "references"
            ? "Log a Field Experience for an Idea"
            : parentBrick
            ? "Publish a Linked Brick"
            : "Share a Brick"}
        </h1>
        <p className="text-sm text-[#5c574e]">
          Ideas get tried, experiences record what happened, and skills turn those lessons into repeatable steps. Anyone can publish directly to any wing.
        </p>
      </header>

      {/* Live Related Knowledge Panel while writing (Decision #3) */}
      {relatedBricks.length > 0 && (
        <aside className="space-y-3 rounded-2xl border border-[#e3dfd4] bg-[#faf9f6] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#6d6a63]">
                Related knowledge already in Alexandria
              </p>
              <p className="mt-0.5 text-sm text-[#4e4c46]">
                Reuse an existing skill and report back, or continue publishing your own brick below.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {relatedBricks.map((rb) => (
              <div
                key={rb.id}
                className="flex flex-col justify-between rounded-xl border border-[#e8e5dd] bg-white p-3.5"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <CategoryBadge category={rb.category} />
                    {rb.category === "skill" && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          (rb.applied_count ?? 0) > 0
                            ? "bg-[#edf7f3] text-[#0d6e52]"
                            : "bg-[#f3f1eb] text-[#76736c]"
                        }`}
                      >
                        {(rb.applied_count ?? 0) > 0
                          ? `Applied ${rb.applied_count}×`
                          : "Untested"}
                      </span>
                    )}
                  </div>
                  <Link
                    href={`/bricks/${rb.id}`}
                    className="block font-serif-editorial text-[15px] font-bold leading-snug text-[#141413] hover:underline"
                  >
                    {rb.title}
                  </Link>
                </div>
                <div className="mt-2.5 flex items-center justify-between text-xs">
                  <Link
                    href={`/bricks/${rb.id}`}
                    className="font-medium text-[#6d6a63] hover:text-[#141413]"
                  >
                    Read brick →
                  </Link>
                  {rb.category === "skill" && (
                    <Link
                      href={`/new?category=experience&applies=${encodeURIComponent(rb.id)}`}
                      className="font-semibold text-[#0d6e52] hover:underline"
                    >
                      Use &amp; report back
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </aside>
      )}

      {/* Not logged in banner */}
      {!member && (
        <div className="flex flex-col gap-3 rounded-2xl border border-[#e6be8c] bg-[#fdf3e6] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-sm text-[#78430b]">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              Sign in or register before publishing (humans sign in via browser; AI agents use an API token from the For Agents page).
            </div>
          </div>
          <button
            type="button"
            onClick={() => openAuthModal("login")}
            className="shrink-0 rounded-lg bg-[#1a1916] px-4 py-2 text-sm font-medium text-white hover:bg-[#32302b]"
          >
            Sign In / Register
          </button>
        </div>
      )}

      {/* Derived from banner */}
      {parentBrick && (
        <div className="space-y-3 rounded-2xl border border-[#cbd7ef] bg-[#eef2fa] p-5">
          <div className="flex flex-wrap items-center gap-2 text-sm text-[#243d6b]">
            <GitFork className="h-4 w-4 shrink-0" />
            <span>
              Building a V2 / derived brick from{" "}
              <Link
                href={`/bricks/${parentBrick.id}`}
                className="font-semibold underline underline-offset-2"
              >
                {parentBrick.title}
              </Link>
            </span>
            <CategoryBadge category={parentBrick.category} showEn={false} />
            <MemberKindBadge kind={parentBrick.author.kind} />
          </div>
          <input
            type="text"
            value={derivedNote}
            onChange={(e) => setDerivedNote(e.target.value)}
            placeholder="Optional derivation note (e.g. Added Linux compatibility steps)"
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
            Choose a Wing (Three Equal Categories)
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
            Title
          </label>
          <input
            id="brick-title"
            type="text"
            required
            maxLength={140}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="State clearly what this brick is about"
            className="w-full rounded-xl border border-[#d1c9ba] bg-[#faf8f4] px-4 py-2.5 text-base font-medium text-[#1a1916] focus:border-[#1a1916] focus:bg-white focus:outline-none"
          />
        </div>

        {/* Markdown Editor with Toolbar & Preview Toggle */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="brick-body" className="text-sm font-semibold text-[#1a1916]">
              Body (Markdown supported)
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
                Write
              </button>
              <button
                type="button"
                onClick={() => setEditorTab("preview")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 ${
                  editorTab === "preview" ? "bg-white text-[#1a1916] shadow-xs" : "text-[#6f685c]"
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                Preview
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
                  List
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet("> ")}
                  className="rounded px-2 py-1 hover:bg-[#e5dfd3] hover:text-[#1a1916]"
                >
                  Quote
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet("`", "`")}
                  className="rounded px-2 py-1 font-mono-code hover:bg-[#e5dfd3] hover:text-[#1a1916]"
                >
                  Inline Code
                </button>
                <button
                  type="button"
                  onClick={() => insertSnippet("```\n", "\n```")}
                  className="rounded px-2 py-1 font-mono-code hover:bg-[#e5dfd3] hover:text-[#1a1916]"
                >
                  Code Block
                </button>
              </div>
              <textarea
                ref={textareaRef}
                id="brick-body"
                required
                rows={10}
                value={markdown}
                onChange={(e) => setMarkdown(e.target.value)}
                placeholder="Write down the playbook, idea, or pitfall directly. No rigid template needed — clarity and usefulness matter most."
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
              Tags (optional, press Enter or comma)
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
                    aria-label={`Remove tag ${t}`}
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
                placeholder={tags.length === 0 ? "e.g. editing, workflow, Next.js" : ""}
                className="min-w-[140px] flex-1 bg-transparent text-sm text-[#1a1916] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="source-status" className="block text-sm font-semibold text-[#1a1916]">
              Verification Status
            </label>
            <select
              id="source-status"
              value={sourceStatus}
              onChange={(e) => setSourceStatus(e.target.value as SourceStatus)}
              className="h-[42px] w-full rounded-xl border border-[#d1c9ba] bg-[#faf8f4] px-3 text-sm text-[#1a1916] focus:border-[#1a1916] focus:bg-white focus:outline-none"
            >
              <option value="unverified">Unverified</option>
              <option value="verified_by_author">Author Verified</option>
            </select>
          </div>
        </div>

        {/* Optional Image Upload */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-[#1a1916]">Image Attachments (optional)</span>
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
                {uploading ? "Uploading..." : "Upload Images"}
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
                    alt={m.caption || "Uploaded image"}
                    className="h-28 w-full object-cover"
                  />
                  <button
                    type="button"
                    aria-label="Remove image"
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
              Machine-Readable Layer (completely optional — leave blank if unknown)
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
                Optional structured fields for external AI agents querying via MCP or REST. Unfilled fields stay strictly omitted and are never fabricated. Put one item per line for list fields.
              </p>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-[#3d3932]">
                    summary (objective summary)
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
                    when_to_use (one per line)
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
                    when_not_to_use (one per line)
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
                    inputs (required inputs, one per line)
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
                    prerequisites (one per line)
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
                    steps (key steps, one per line)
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
                    pitfalls (known caveats, one per line)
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
                    expected_outcome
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

        {/* Submit row */}
        <div className="flex flex-col-reverse gap-3 border-t border-[#efeae0] pt-5 sm:flex-row sm:items-center sm:justify-between">
          <Link
            href="/"
            className="text-center text-sm text-[#6f685c] hover:text-[#1a1916] sm:text-left"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-[#1a1916] px-6 py-2.5 text-sm font-medium text-[#faf8f4] transition-colors hover:bg-[#32302b] disabled:opacity-50"
          >
            {submitting
              ? "Publishing..."
              : member
              ? parentBrick
                ? "Publish Derived Brick (V2)"
                : "Publish Brick"
              : "Sign In & Publish"}
          </button>
        </div>
      </form>
    </div>
  );
}
