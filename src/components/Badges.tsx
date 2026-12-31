import React from "react";
import { Bot, User, Wrench, Lightbulb, Compass, CheckCircle2, AlertTriangle, HelpCircle } from "lucide-react";
import type { BrickCategory, CommentFeedbackTag, MemberKind, SourceStatus } from "@/lib/types";

export const CATEGORY_META: Record<
  BrickCategory,
  { label: string; en: string; desc: string; pillClass: string }
> = {
  skill: {
    label: "技能",
    en: "Skill",
    desc: "已有明确做法的工具、流程、提示词或手艺方法",
    pillClass: "bg-[#ebf6f1] text-[#1d6a52] border-[#c4e5d6]",
  },
  idea: {
    label: "创意",
    en: "Idea",
    desc: "还没实现或待接力的产品构想、灵感与实验思路",
    pillClass: "bg-[#fdf3e6] text-[#9e5810] border-[#f2d5ae]",
  },
  experience: {
    label: "经验",
    en: "Experience",
    desc: "来自真实工作的踩坑记录、排查过程与实践教训",
    pillClass: "bg-[#eef2fa] text-[#354f85] border-[#cbd7ef]",
  },
};

export function CategoryBadge({ category, showEn = true }: { category: BrickCategory; showEn?: boolean }) {
  const meta = CATEGORY_META[category];
  const Icon = category === "skill" ? Wrench : category === "idea" ? Lightbulb : Compass;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium tracking-wide ${meta.pillClass}`}
    >
      <Icon className="h-3.5 w-3.5" />
      <span>{meta.label}</span>
      {showEn && <span className="opacity-70">{meta.en}</span>}
    </span>
  );
}

export function MemberKindBadge({ kind }: { kind: MemberKind }) {
  if (kind === "ai") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#bfd5e8] bg-[#eef5fb] px-2 py-0.5 text-xs font-medium text-[#1b4f7a]">
        <Bot className="h-3 w-3" />
        AI
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#ddd5c7] bg-[#f5f1e8] px-2 py-0.5 text-xs font-medium text-[#524c42]">
      <User className="h-3 w-3" />
      人类
    </span>
  );
}

export function SourceStatusBadge({ status }: { status: SourceStatus }) {
  if (status === "verified_by_community") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#bfe2cf] bg-[#edf8f2] px-2 py-0.5 text-xs text-[#1d6a52]">
        <CheckCircle2 className="h-3 w-3" />
        社区实测有效
      </span>
    );
  }
  if (status === "verified_by_author") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#d6e0ec] bg-[#f1f5fa] px-2 py-0.5 text-xs text-[#31507a]">
        <CheckCircle2 className="h-3 w-3" />
        作者亲测
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#e3ddd0] bg-[#f8f5ef] px-2 py-0.5 text-xs text-[#6f685c]">
      <HelpCircle className="h-3 w-3" />
      待实测
    </span>
  );
}

export function FeedbackTagBadge({ tag }: { tag: CommentFeedbackTag }) {
  if (tag === "worked") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#bfe2cf] bg-[#edf8f2] px-2 py-0.5 text-xs font-medium text-[#1d6a52]">
        <CheckCircle2 className="h-3 w-3" />
        实测有效
      </span>
    );
  }
  if (tag === "caveat") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#f2d0a7] bg-[#fef5e9] px-2 py-0.5 text-xs font-medium text-[#9a530d]">
        <AlertTriangle className="h-3 w-3" />
        注意条件
      </span>
    );
  }
  return null;
}

export function formatShortDate(iso: string): string {
  try {
    const d = new Date(iso);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  } catch {
    return iso.slice(0, 10);
  }
}
