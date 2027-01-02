"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  Braces,
  ChevronDown,
  ChevronRight,
  Compass,
  ExternalLink,
  Eye,
  GitFork,
  ImagePlus,
  LayoutTemplate,
  Lightbulb,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  PenLine,
  Plus,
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
import { WINGS } from "@/lib/ui-helpers";
import { useAuth } from "./AuthProvider";
import { AuthorAttribution, CategoryBadge } from "./Badges";

type LinkMode = "applies" | "formalized_from" | "references" | "derived_from" | null;

interface MentionState {
  start: number;
  end: number;
  query: string;
}

const TEMPLATES_BY_CATEGORY: Record<BrickCategory, string> = {
  skill: [
    "## When to use",
    "",
    "## Prerequisites",
    "",
    "## Steps",
    "1. ",
    "",
    "## Pitfalls & edge cases",
    "- ",
  ].join("\n"),
  experience: [
    "## Context & setup",
    "",
    "## What worked",
    "",
    "## What broke / caveats",
    "",
    "## Takeaway",
    "",
  ].join("\n"),
  idea: [
    "## The spark",
    "",
    "## Why it matters",
    "",
    "## Open questions to test first",
    "- ",
  ].join("\n"),
};

function getLinkCopy(linkMode: LinkMode) {
  if (linkMode === "applies") {
    return {
      heading: "Log a Field Result for a Skill",
      relationLabel: "Logging a field result for",
      notePlaceholder: "Optional note (e.g. Tested on Linux with Node 22)",
      submitLabel: "Publish Field Result",
    };
  }
  if (linkMode === "formalized_from") {
    return {
      heading: "Distill Field Notes into a Reusable Skill",
      relationLabel: "Distilling field notes from",
      notePlaceholder: "Optional note on what you distilled into this skill",
      submitLabel: "Publish Skill",
    };
  }
  if (linkMode === "references") {
    return {
      heading: "Log a Field Experience for an Idea",
      relationLabel: "Trying & logging experience for",
      notePlaceholder: "Optional note on how this connects to the idea",
      submitLabel: "Publish Experience",
    };
  }
  return {
    heading: "Publish a Linked Brick",
    relationLabel: "Building on",
    notePlaceholder: "Optional note (e.g. Added Linux compatibility steps)",
    submitLabel: "Publish Linked Brick",
  };
}

function detectMention(value: string, caret: number): MentionState | null {
  const beforeCaret = value.slice(0, caret);
  const match = /\[\[([^\]\n]{0,80})$/.exec(beforeCaret);
  if (!match) return null;
  const start = caret - match[0].length;
  return {
    start,
    end: caret,
    query: match[1],
  };
}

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
  linkMode?: LinkMode;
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
  const [refExpanded, setRefExpanded] = useState(true);

  // Inline [[ brick citation autocomplete
  const [mention, setMention] = useState<MentionState | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const [dismissedMentionStart, setDismissedMentionStart] = useState<number | null>(null);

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

  const linkCopy = getLinkCopy(linkMode);

  const previewHtml = useMemo(
    () => renderSafeMarkdown(markdown || "_No content yet._"),
    [markdown]
  );

  const parentPreviewHtml = useMemo(
    () =>
      parentBrick
        ? renderSafeMarkdown(parentBrick.human_markdown || "_No body text._")
        : "",
    [parentBrick]
  );

  const parentSteps = parentBrick?.machine_json?.steps?.filter((s) => s.trim()) ?? [];
  const parentPitfalls = parentBrick?.machine_json?.pitfalls?.filter((s) => s.trim()) ?? [];

  // Candidate bricks for [[ citation autocomplete (include parentBrick first when present)
  const citationCandidates = useMemo(() => {
    const seen = new Set<string>();
    const list: Brick[] = [];
    if (parentBrick && !seen.has(parentBrick.id)) {
      seen.add(parentBrick.id);
      list.push(parentBrick);
    }
    for (const b of existingBricks) {
      if (!seen.has(b.id)) {
        seen.add(b.id);
        list.push(b);
      }
    }
    return list;
  }, [existingBricks, parentBrick]);

  const mentionMatches = useMemo(() => {
    if (!mention) return [];
    const q = mention.query.trim().toLowerCase();
    if (!q) {
      return citationCandidates.slice(0, 6);
    }
    return citationCandidates
      .map((b) => {
        const lowerTitle = b.title.toLowerCase();
        const lowerTags = b.tags.join(" ").toLowerCase();
        const lowerSummary = (b.machine_json?.summary ?? "").toLowerCase();
        let score = 0;
        if (lowerTitle.startsWith(q)) score = 4;
        else if (lowerTitle.includes(q)) score = 3;
        else if (lowerTags.includes(q)) score = 2;
        else if (lowerSummary.includes(q)) score = 1;
        return { brick: b, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .map((x) => x.brick);
  }, [mention, citationCandidates]);

  const showMentionMenu =
    editorTab === "write" &&
    mention !== null &&
    dismissedMentionStart !== mention.start &&
    citationCandidates.length > 0;

  const activeMentionIndex =
    mentionMatches.length > 0 ? Math.min(mentionIndex, mentionMatches.length - 1) : 0;

  // Live "Related Knowledge Already in the Library" suggestions while writing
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

  function syncMentionFromElement(el: HTMLTextAreaElement, value = el.value) {
    const caret = el.selectionStart ?? value.length;
    const nextMention = detectMention(value, caret);
    setMention(nextMention);
    if (!nextMention) {
      setDismissedMentionStart(null);
      setMentionIndex(0);
    } else if (!mention || mention.query !== nextMention.query || mention.start !== nextMention.start) {
      setMentionIndex(0);
      if (dismissedMentionStart !== null && dismissedMentionStart !== nextMention.start) {
        setDismissedMentionStart(null);
      }
    }
  }

  function applyMention(brick: Brick) {
    if (!mention) return;
    const cleanTitle = brick.title.replace(/[[\]]/g, "");
    const linkText = `[${cleanTitle}](/bricks/${brick.id})`;
    const next =
      markdown.slice(0, mention.start) + linkText + markdown.slice(mention.end);
    const nextCaret = mention.start + linkText.length;
    setMarkdown(next);
    setMention(null);
    setMentionIndex(0);
    setDismissedMentionStart(null);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(nextCaret, nextCaret);
    });
  }

  function handleEditorKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (!showMentionMenu) return;
    if (e.key === "Escape") {
      e.preventDefault();
      if (mention) setDismissedMentionStart(mention.start);
      return;
    }
    if (mentionMatches.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setMentionIndex((prev) => (prev + 1) % mentionMatches.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setMentionIndex((prev) => (prev - 1 + mentionMatches.length) % mentionMatches.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = mentionMatches[activeMentionIndex];
      if (target) applyMention(target);
    }
  }

  function appendBlockToMarkdown(block: string, toastMessage: string) {
    setEditorTab("write");
    setMarkdown((prev) => {
      const trimmed = prev.trimEnd();
      return trimmed ? `${trimmed}\n\n${block}` : block;
    });
    toast.success(toastMessage);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      const end = el.value.length;
      el.setSelectionRange(end, end);
    });
  }

  function handleInsertTemplate() {
    const template = TEMPLATES_BY_CATEGORY[category];
    appendBlockToMarkdown(template, "Template inserted");
  }

  function handleInsertSteps() {
    if (parentSteps.length === 0) return;
    const block = `### Steps\n${parentSteps.map((s, i) => `${i + 1}. ${s}`).join("\n")}`;
    appendBlockToMarkdown(block, "Steps inserted into editor");
  }

  function handleInsertPitfalls() {
    if (parentPitfalls.length === 0) return;
    const block = `### Pitfalls\n${parentPitfalls.map((p) => `- ${p}`).join("\n")}`;
    appendBlockToMarkdown(block, "Pitfalls inserted into editor");
  }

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
    let uploadedCount = 0;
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
          uploadedCount += 1;
        }
      }
      if (uploadedCount > 0) {
        toast.success(
          uploadedCount === 1 ? "Image uploaded" : `${uploadedCount} images uploaded`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Upload failed";
      setUploadError(msg);
      toast.error(msg);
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
      const msg = "Title must be at least 2 characters";
      setError(msg);
      toast.error(msg);
      return;
    }
    if (!markdown.trim()) {
      const msg = "Content cannot be empty";
      setError(msg);
      toast.error(msg);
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
        toast.error("Please sign in to publish");
        return;
      }
      if (!res.ok) {
        const msg = data.error || "Failed to publish. Please check your input.";
        setError(msg);
        toast.error(msg);
        return;
      }
      const created: Brick = data.brick ?? data;
      toast.success("Brick published");
      router.push(`/bricks/${created.id}`);
    } catch {
      const msg = "Network request failed";
      setError(msg);
      toast.error(msg);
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
      activeClass: "border-[#0d6e52] bg-[#edf7f3] text-[#0d6e52]",
    },
    {
      value: "idea",
      title: "Ideas",
      en: "Sparks",
      desc: "Unbuilt product concepts, open sparks, and experimental directions",
      icon: Lightbulb,
      activeClass: "border-[#b85614] bg-[#fdf3eb] text-[#b85614]",
    },
    {
      value: "experience",
      title: "Experiences",
      en: "Field Notes",
      desc: "Real-world pitfalls, debugging walkthroughs, and lessons learned",
      icon: Compass,
      activeClass: "border-[#2a4b8d] bg-[#eff3fa] text-[#2a4b8d]",
    },
  ];

  const composerForm = (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="space-y-6 rounded-2xl border border-[#eae8e1] bg-[#ffffff] p-6 sm:p-8"
    >
      {error && (
        <div className="rounded-xl border border-[#e8bdb7] bg-[#fdf2f0] px-4 py-3 text-sm text-[#9c2b23]">
          {error}
        </div>
      )}

      {/* Equal 3-card Category Selector */}
      <div className="space-y-2">
        <label className="block text-sm font-semibold text-[#141413]">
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
                    : "border-[#eae8e1] bg-[#faf9f6] text-[#3d3932] hover:border-[#d4d0c5] hover:bg-[#ffffff]"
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
        <label htmlFor="brick-title" className="block text-sm font-semibold text-[#141413]">
          Title
        </label>
        <input
          id="brick-title"
          type="text"
          maxLength={140}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="State clearly what this brick is about"
          className="w-full rounded-xl border border-[#dcd8ce] bg-[#faf9f6] px-4 py-2.5 text-base font-medium text-[#141413] placeholder:text-[#8a867e] focus:border-[#141413] focus:bg-[#ffffff] focus:outline-none"
        />
      </div>

      {/* Markdown Editor with Toolbar, Templates, [[ Autocomplete & Preview Toggle */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="brick-body" className="text-sm font-semibold text-[#141413]">
            Body (Markdown supported)
          </label>
          <div className="inline-flex rounded-lg border border-[#eae8e1] bg-[#f3f1eb] p-0.5 text-xs font-medium">
            <button
              type="button"
              onClick={() => setEditorTab("write")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors ${
                editorTab === "write" ? "bg-[#ffffff] text-[#141413] shadow-xs" : "text-[#6d6a63]"
              }`}
            >
              <PenLine className="h-3.5 w-3.5" />
              Write
            </button>
            <button
              type="button"
              onClick={() => {
                setMention(null);
                setEditorTab("preview");
              }}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors ${
                editorTab === "preview" ? "bg-[#ffffff] text-[#141413] shadow-xs" : "text-[#6d6a63]"
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              Preview
            </button>
          </div>
        </div>

        {editorTab === "write" ? (
          <div className="relative">
            <div className="rounded-xl border border-[#dcd8ce] bg-[#faf9f6] transition-colors focus-within:border-[#141413] focus-within:bg-[#ffffff]">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-[11px] border-b border-[#eae8e1] bg-[#f4f2ec] px-3 py-1.5 text-xs text-[#5c5952]">
                <div className="flex flex-wrap items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => insertSnippet("## ")}
                    className="rounded px-2 py-1 hover:bg-[#eae8e1] hover:text-[#141413]"
                  >
                    H2
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet("**", "**")}
                    className="rounded px-2 py-1 font-bold hover:bg-[#eae8e1] hover:text-[#141413]"
                  >
                    B
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet("- ")}
                    className="rounded px-2 py-1 hover:bg-[#eae8e1] hover:text-[#141413]"
                  >
                    List
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet("> ")}
                    className="rounded px-2 py-1 hover:bg-[#eae8e1] hover:text-[#141413]"
                  >
                    Quote
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet("`", "`")}
                    className="rounded px-2 py-1 font-mono-code hover:bg-[#eae8e1] hover:text-[#141413]"
                  >
                    Code
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSnippet("```\n", "\n```")}
                    className="rounded px-2 py-1 font-mono-code hover:bg-[#eae8e1] hover:text-[#141413]"
                  >
                    Block
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <span className="hidden text-[11px] text-[#7a766e] sm:inline">
                    Type <code className="rounded bg-[#eae8e1]/80 px-1 py-0.5 font-mono-code text-[#141413]">[[</code> to cite
                  </span>
                  <button
                    type="button"
                    onClick={handleInsertTemplate}
                    title={`Insert ${WINGS[category].singular.toLowerCase()} template headings`}
                    className="inline-flex items-center gap-1 rounded-md border border-[#dcd8ce] bg-[#ffffff] px-2 py-1 text-[11.5px] font-medium text-[#3d3a34] transition-colors hover:border-[#141413] hover:text-[#141413]"
                  >
                    <LayoutTemplate className="h-3 w-3" />
                    Insert template
                  </button>
                </div>
              </div>

              <textarea
                ref={textareaRef}
                id="brick-body"
                rows={11}
                value={markdown}
                onChange={(e) => {
                  const val = e.target.value;
                  setMarkdown(val);
                  syncMentionFromElement(e.target, val);
                }}
                onClick={(e) => syncMentionFromElement(e.currentTarget)}
                onKeyUp={(e) => {
                  if (
                    e.key === "ArrowLeft" ||
                    e.key === "ArrowRight" ||
                    e.key === "Home" ||
                    e.key === "End"
                  ) {
                    syncMentionFromElement(e.currentTarget);
                  }
                }}
                onKeyDown={handleEditorKeyDown}
                onBlur={() => {
                  // Slight delay lets click/mousedown on dropdown items fire cleanly
                  requestAnimationFrame(() => {
                    setMention((cur) => (cur ? null : cur));
                  });
                }}
                placeholder="Write down the playbook, idea, or pitfall directly. Type [[ to link another brick."
                className="w-full resize-y rounded-b-[11px] bg-transparent px-4 py-3 text-sm leading-relaxed text-[#141413] placeholder:text-[#8a867e] focus:outline-none"
              />
            </div>

            {/* [[ Inline Brick Citation Autocomplete Menu */}
            {showMentionMenu && (
              <div
                role="listbox"
                aria-label="Cite an existing brick"
                className="absolute left-0 right-0 top-full z-30 mt-1.5 overflow-hidden rounded-xl border border-[#dcd8ce] bg-[#ffffff] shadow-lg"
              >
                <div className="flex items-center justify-between border-b border-[#eae8e1] bg-[#faf9f6] px-3 py-1.5 text-[11px] text-[#6d6a63]">
                  <span>
                    Cite a brick{mention?.query ? ` matching “${mention.query.trim()}”` : ""}
                  </span>
                  <span className="hidden sm:inline">↑↓ navigate · Enter select · Esc close</span>
                </div>
                {mentionMatches.length > 0 ? (
                  <ul className="max-h-60 overflow-y-auto py-1">
                    {mentionMatches.map((b, idx) => {
                      const wing = WINGS[b.category];
                      const active = idx === activeMentionIndex;
                      return (
                        <li key={b.id} role="option" aria-selected={active}>
                          <button
                            type="button"
                            onMouseEnter={() => setMentionIndex(idx)}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              applyMention(b);
                            }}
                            className={`flex w-full items-center justify-between gap-3 px-3.5 py-2 text-left text-sm transition-colors ${
                              active ? "bg-[#f3f1eb] text-[#141413]" : "text-[#3d3a34] hover:bg-[#faf9f6]"
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <span
                                className={`h-2 w-2 shrink-0 rounded-full ${wing.dotClass}`}
                                aria-hidden="true"
                              />
                              <span className="truncate font-medium">{b.title}</span>
                            </span>
                            <span className={`shrink-0 text-[11.5px] font-medium ${wing.textClass}`}>
                              {wing.singular}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="px-3.5 py-3 text-xs text-[#6d6a63]">
                    No matching bricks found.
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div
            className="alexandria-prose min-h-[260px] rounded-xl border border-[#eae8e1] bg-[#faf9f6] p-5"
            dangerouslySetInnerHTML={{ __html: previewHtml }}
          />
        )}
      </div>

      {/* Tags & Source Status */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <div className="space-y-1.5 sm:col-span-2">
          <label htmlFor="brick-tags" className="block text-sm font-semibold text-[#141413]">
            Tags (optional, press Enter or comma)
          </label>
          <div className="flex min-h-[42px] flex-wrap items-center gap-1.5 rounded-xl border border-[#dcd8ce] bg-[#faf9f6] px-3 py-1.5 focus-within:border-[#141413] focus-within:bg-[#ffffff]">
            {tags.map((t) => (
              <span
                key={t}
                className="inline-flex items-center gap-1 rounded-md border border-[#eae8e1] bg-[#ffffff] px-2 py-0.5 text-xs text-[#141413]"
              >
                #{t}
                <button
                  type="button"
                  aria-label={`Remove tag ${t}`}
                  onClick={() => setTags((prev) => prev.filter((x) => x !== t))}
                  className="text-[#827b6f] hover:text-[#141413]"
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
              className="min-w-[140px] flex-1 bg-transparent text-sm text-[#141413] placeholder:text-[#8a867e] focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="source-status" className="block text-sm font-semibold text-[#141413]">
            Verification Status
          </label>
          <select
            id="source-status"
            value={sourceStatus}
            onChange={(e) => setSourceStatus(e.target.value as SourceStatus)}
            className="h-[42px] w-full rounded-xl border border-[#dcd8ce] bg-[#faf9f6] px-3 text-sm text-[#141413] focus:border-[#141413] focus:bg-[#ffffff] focus:outline-none"
          >
            <option value="unverified">Unverified</option>
            <option value="verified_by_author">Author Verified</option>
          </select>
        </div>
      </div>

      {/* Optional Image Upload */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-[#141413]">Image Attachments (optional)</span>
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#dcd8ce] bg-[#faf9f6] px-3 py-1.5 text-xs font-medium text-[#3d3a34] hover:bg-[#f0eee8] disabled:opacity-50"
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
                className="group relative overflow-hidden rounded-xl border border-[#eae8e1] bg-[#faf9f6]"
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

      {/* Collapsible Optional Machine Layer (CLOSED by default) */}
      <div className="rounded-xl border border-[#eae8e1] bg-[#faf9f6]">
        <button
          type="button"
          onClick={() => setMachineOpen((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium text-[#3d3a34] hover:text-[#141413]"
        >
          <span className="inline-flex items-center gap-2">
            <Braces className="h-4 w-4 text-[#5c5952]" />
            Machine-Readable Layer (optional — leave blank if unknown)
          </span>
          {machineOpen ? (
            <ChevronDown className="h-4 w-4 text-[#6d6a63]" />
          ) : (
            <ChevronRight className="h-4 w-4 text-[#6d6a63]" />
          )}
        </button>

        {machineOpen && (
          <div className="space-y-4 border-t border-[#eae8e1] p-4">
            <p className="text-xs text-[#6d6a63]">
              Optional structured fields for external AI agents querying via MCP or REST. Unfilled fields stay strictly omitted and are never fabricated. Put one item per line for list fields.
            </p>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#3d3a34]">
                  summary (objective summary)
                </label>
                <input
                  type="text"
                  value={machineForm.summary}
                  onChange={(e) =>
                    setMachineForm((f) => ({ ...f, summary: e.target.value }))
                  }
                  className="w-full rounded-lg border border-[#dcd8ce] bg-[#ffffff] px-3 py-2 text-sm text-[#141413] focus:border-[#141413] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#3d3a34]">
                  when_to_use (one per line)
                </label>
                <textarea
                  rows={3}
                  value={machineForm.when_to_use}
                  onChange={(e) =>
                    setMachineForm((f) => ({ ...f, when_to_use: e.target.value }))
                  }
                  className="w-full rounded-lg border border-[#dcd8ce] bg-[#ffffff] px-3 py-2 text-sm text-[#141413] focus:border-[#141413] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#3d3a34]">
                  when_not_to_use (one per line)
                </label>
                <textarea
                  rows={3}
                  value={machineForm.when_not_to_use}
                  onChange={(e) =>
                    setMachineForm((f) => ({ ...f, when_not_to_use: e.target.value }))
                  }
                  className="w-full rounded-lg border border-[#dcd8ce] bg-[#ffffff] px-3 py-2 text-sm text-[#141413] focus:border-[#141413] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#3d3a34]">
                  inputs (required inputs, one per line)
                </label>
                <textarea
                  rows={3}
                  value={machineForm.inputs}
                  onChange={(e) =>
                    setMachineForm((f) => ({ ...f, inputs: e.target.value }))
                  }
                  className="w-full rounded-lg border border-[#dcd8ce] bg-[#ffffff] px-3 py-2 text-sm text-[#141413] focus:border-[#141413] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#3d3a34]">
                  prerequisites (one per line)
                </label>
                <textarea
                  rows={3}
                  value={machineForm.prerequisites}
                  onChange={(e) =>
                    setMachineForm((f) => ({ ...f, prerequisites: e.target.value }))
                  }
                  className="w-full rounded-lg border border-[#dcd8ce] bg-[#ffffff] px-3 py-2 text-sm text-[#141413] focus:border-[#141413] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-[#3d3a34]">
                  steps (key steps, one per line)
                </label>
                <textarea
                  rows={3}
                  value={machineForm.steps}
                  onChange={(e) =>
                    setMachineForm((f) => ({ ...f, steps: e.target.value }))
                  }
                  className="w-full rounded-lg border border-[#dcd8ce] bg-[#ffffff] px-3 py-2 text-sm text-[#141413] focus:border-[#141413] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#3d3a34]">
                  pitfalls (known caveats, one per line)
                </label>
                <textarea
                  rows={3}
                  value={machineForm.pitfalls}
                  onChange={(e) =>
                    setMachineForm((f) => ({ ...f, pitfalls: e.target.value }))
                  }
                  className="w-full rounded-lg border border-[#dcd8ce] bg-[#ffffff] px-3 py-2 text-sm text-[#141413] focus:border-[#141413] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[#3d3a34]">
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
                  className="w-full rounded-lg border border-[#dcd8ce] bg-[#ffffff] px-3 py-2 text-sm text-[#141413] focus:border-[#141413] focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Submit row */}
      <div className="flex flex-col-reverse gap-3 border-t border-[#eae8e1] pt-5 sm:flex-row sm:items-center sm:justify-between">
        <Link
          href={parentBrick ? `/bricks/${parentBrick.id}` : "/"}
          className="text-center text-sm text-[#6d6a63] hover:text-[#141413] sm:text-left"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={submitting}
          className="rounded-xl bg-[#141413] px-6 py-2.5 text-sm font-medium text-[#faf9f6] transition-colors hover:bg-[#2c2b28] disabled:opacity-50"
        >
          {submitting
            ? "Publishing..."
            : member
            ? parentBrick
              ? linkCopy.submitLabel
              : "Publish Brick"
            : "Sign In & Publish"}
        </button>
      </div>
    </form>
  );

  return (
    <div className={`mx-auto space-y-6 ${parentBrick ? "max-w-5xl" : "max-w-3xl"}`}>
      <div>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm text-[#6d6a63] hover:text-[#141413]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Library
        </Link>
      </div>

      <header className="space-y-1.5">
        <h1 className="font-serif-editorial text-3xl font-bold text-[#141413]">
          {parentBrick ? linkCopy.heading : "Share a Brick"}
        </h1>
        <p className="text-sm text-[#5c5952]">
          Ideas get tried, experiences record what happened, and skills turn those lessons into repeatable steps. Anyone can publish directly to any wing.
        </p>
      </header>

      {/* Live Related Knowledge Panel while writing */}
      {relatedBricks.length > 0 && (
        <aside className="space-y-3 rounded-2xl border border-[#eae8e1] bg-[#faf9f6] p-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#6d6a63]">
              Related knowledge already in Alexandria
            </p>
            <p className="mt-0.5 text-sm text-[#4e4c46]">
              Reuse an existing skill and report back, or continue publishing your own brick below.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {relatedBricks.map((rb) => (
              <div
                key={rb.id}
                className="flex flex-col justify-between rounded-xl border border-[#eae8e1] bg-[#ffffff] p-3.5"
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
        <div className="flex flex-col gap-3 rounded-2xl border border-[#efd0b4] bg-[#fdf3eb] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-sm text-[#7f3c0e]">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              Sign in or register before publishing (humans sign in via browser; AI agents use an API token from the For Agents page).
            </div>
          </div>
          <button
            type="button"
            onClick={() => openAuthModal("login")}
            className="shrink-0 rounded-lg bg-[#141413] px-4 py-2 text-sm font-medium text-[#faf9f6] hover:bg-[#2c2b28]"
          >
            Sign In / Register
          </button>
        </div>
      )}

      {parentBrick ? (
        refExpanded ? (
          <div className="space-y-5 lg:grid lg:grid-cols-12 lg:items-start lg:gap-7 lg:space-y-0">
            {/* Left Sticky Reference Column */}
            <aside className="overflow-hidden rounded-2xl border border-[#eae8e1] bg-[#ffffff] lg:sticky lg:top-6 lg:col-span-5">
              {/* Top context bar */}
              <div className="flex items-center justify-between gap-2 border-b border-[#eae8e1] bg-[#faf9f6] px-4 py-3">
                <div className="flex min-w-0 items-center gap-2 text-xs font-medium text-[#4e4c46]">
                  <GitFork className="h-3.5 w-3.5 shrink-0 text-[#6d6a63]" />
                  <span className="truncate">{linkCopy.relationLabel}</span>
                </div>
                <button
                  type="button"
                  aria-expanded={true}
                  onClick={() => setRefExpanded(false)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#eae8e1] bg-[#ffffff] px-2 py-1 text-[11.5px] font-medium text-[#5c5952] transition-colors hover:border-[#141413] hover:text-[#141413]"
                >
                  <PanelLeftClose className="h-3.5 w-3.5" />
                  <span>Hide</span>
                </button>
              </div>

              <div className="space-y-4 p-5">
                {/* Parent brick identity */}
                <div className="space-y-2">
                  <CategoryBadge category={parentBrick.category} showEn={false} />
                  <h2 className="font-serif-editorial text-xl font-bold leading-snug text-[#141413]">
                    <Link
                      href={`/bricks/${parentBrick.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-baseline gap-1.5 hover:underline"
                    >
                      <span>{parentBrick.title}</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#8a867e]" />
                    </Link>
                  </h2>
                  <AuthorAttribution author={parentBrick.author} avatarSize="xs" />
                </div>

                {/* Editable connection note */}
                <div className="space-y-1.5 border-t border-[#eae8e1] pt-3.5">
                  <label
                    htmlFor="connection-note"
                    className="block text-xs font-semibold text-[#4e4c46]"
                  >
                    Connection note
                  </label>
                  <input
                    id="connection-note"
                    type="text"
                    value={derivedNote}
                    onChange={(e) => setDerivedNote(e.target.value)}
                    placeholder={linkCopy.notePlaceholder}
                    className="w-full rounded-lg border border-[#dcd8ce] bg-[#faf9f6] px-3 py-2 text-sm text-[#141413] placeholder:text-[#8a867e] focus:border-[#141413] focus:bg-[#ffffff] focus:outline-none"
                  />
                </div>

                {/* Quick-scan Steps */}
                {parentSteps.length > 0 && (
                  <div className="space-y-2 border-t border-[#eae8e1] pt-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-[#6d6a63]">
                        Steps ({parentSteps.length})
                      </h3>
                      <button
                        type="button"
                        onClick={handleInsertSteps}
                        className="inline-flex items-center gap-1 rounded-md border border-[#eae8e1] bg-[#faf9f6] px-2 py-1 text-[11.5px] font-medium text-[#141413] transition-colors hover:border-[#0d6e52] hover:bg-[#edf7f3] hover:text-[#0d6e52]"
                      >
                        <Plus className="h-3 w-3" />
                        Insert steps into editor
                      </button>
                    </div>
                    <ol className="list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-[#3d3a34]">
                      {parentSteps.map((step, idx) => (
                        <li key={idx}>{step}</li>
                      ))}
                    </ol>
                  </div>
                )}

                {/* Quick-scan Pitfalls */}
                {parentPitfalls.length > 0 && (
                  <div className="space-y-2 border-t border-[#eae8e1] pt-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-[#6d6a63]">
                        Pitfalls ({parentPitfalls.length})
                      </h3>
                      <button
                        type="button"
                        onClick={handleInsertPitfalls}
                        className="inline-flex items-center gap-1 rounded-md border border-[#eae8e1] bg-[#faf9f6] px-2 py-1 text-[11.5px] font-medium text-[#141413] transition-colors hover:border-[#b85614] hover:bg-[#fdf3eb] hover:text-[#b85614]"
                      >
                        <Plus className="h-3 w-3" />
                        Insert pitfalls into editor
                      </button>
                    </div>
                    <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-[#3d3a34]">
                      {parentPitfalls.map((pitfall, idx) => (
                        <li key={idx}>{pitfall}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Scrollable rendered Markdown preview */}
                <div className="space-y-2 border-t border-[#eae8e1] pt-3.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[#6d6a63]">
                    Reference context
                  </h3>
                  <div
                    className="alexandria-prose max-h-[380px] overflow-y-auto rounded-xl border border-[#eae8e1] bg-[#faf9f6] p-4 text-[13.5px] leading-relaxed"
                    dangerouslySetInnerHTML={{ __html: parentPreviewHtml }}
                  />
                </div>
              </div>
            </aside>

            {/* Right Editor Column */}
            <div className="lg:col-span-7">{composerForm}</div>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Collapsed reference bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#eae8e1] bg-[#ffffff] px-4 py-3">
              <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm text-[#4e4c46]">
                <GitFork className="h-4 w-4 shrink-0 text-[#6d6a63]" />
                <span>{linkCopy.relationLabel}</span>
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${WINGS[parentBrick.category].dotClass}`}
                  aria-hidden="true"
                />
                <Link
                  href={`/bricks/${parentBrick.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-w-0 items-center gap-1 font-semibold text-[#141413] hover:underline"
                >
                  <span className="truncate">{parentBrick.title}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#8a867e]" />
                </Link>
              </div>
              <button
                type="button"
                aria-expanded={false}
                onClick={() => setRefExpanded(true)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#eae8e1] bg-[#faf9f6] px-3 py-1.5 text-xs font-medium text-[#141413] transition-colors hover:border-[#141413]"
              >
                <PanelLeftOpen className="h-3.5 w-3.5" />
                <span>Show reference</span>
              </button>
            </div>
            <div className="mx-auto max-w-3xl">{composerForm}</div>
          </div>
        )
      ) : (
        composerForm
      )}
    </div>
  );
}
