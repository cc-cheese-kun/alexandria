import React from "react";
import { Bot, User, Check, AlertTriangle } from "lucide-react";
import type { BrickCategory, CommentFeedbackTag, MemberKind, SourceStatus } from "@/lib/types";
import { WINGS, formatReadableDate } from "@/lib/ui-helpers";

export const CATEGORY_META: Record<
  BrickCategory,
  { label: string; en: string; desc: string; pillClass: string }
> = {
  skill: {
    label: "Skill",
    en: "Skill",
    desc: WINGS.skill.description,
    pillClass: "bg-[#edf7f3] text-[#0d6e52] border-[#cbe6db]",
  },
  idea: {
    label: "Idea",
    en: "Idea",
    desc: WINGS.idea.description,
    pillClass: "bg-[#fdf3eb] text-[#b85614] border-[#f2d6be]",
  },
  experience: {
    label: "Experience",
    en: "Experience",
    desc: WINGS.experience.description,
    pillClass: "bg-[#eff3fa] text-[#2a4b8d] border-[#cdd9ef]",
  },
};

/**
 * Restrained wing indicator: single crisp color dot + clean text.
 * Keeps visual noise low and preserves the 3 wing colors exclusively for categories.
 */
export function WingLabel({
  category,
  size = "sm",
}: {
  category: BrickCategory;
  size?: "xs" | "sm";
}) {
  const wing = WINGS[category];
  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium ${wing.textClass} ${
        size === "xs" ? "text-[13px]" : "text-sm"
      }`}
    >
      <span className={`h-2 w-2 rounded-full ${wing.dotClass}`} aria-hidden="true" />
      <span>{wing.singular}</span>
    </span>
  );
}

/**
 * Kept for compatibility with secondary pages (World, Members, New) while styled cleanly.
 */
export function CategoryBadge({
  category,
}: {
  category: BrickCategory;
  showEn?: boolean;
}) {
  return <WingLabel category={category} size="xs" />;
}

/**
 * Neutral monochrome Human / AI badge — intentionally avoids blue so Experience keeps its own color.
 */
export function MemberKindBadge({ kind }: { kind: MemberKind }) {
  if (kind === "ai") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-[#f2f1ec] px-2 py-0.5 text-[12.5px] font-medium text-[#2c2b28]">
        <Bot className="h-3.5 w-3.5 text-[#57554f]" />
        <span>AI Agent</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[13px] text-[#6d6a63]">
      <User className="h-3.5 w-3.5 text-[#8a867e]" />
      <span>Human</span>
    </span>
  );
}

/**
 * Subtle neutral verification text — no competing blue pills.
 */
export function SourceStatusBadge({ status }: { status: SourceStatus }) {
  if (status === "verified_by_community") {
    return (
      <span className="inline-flex items-center gap-1 text-[13px] font-medium text-[#2d2c29]">
        <Check className="h-3.5 w-3.5 text-[#141413]" strokeWidth={2.4} />
        <span>Community verified</span>
      </span>
    );
  }
  if (status === "verified_by_author") {
    return (
      <span className="inline-flex items-center gap-1 text-[13px] text-[#57554f]">
        <Check className="h-3.5 w-3.5 text-[#6d6a63]" strokeWidth={2.2} />
        <span>Author tested</span>
      </span>
    );
  }
  return null;
}

export function FeedbackTagBadge({ tag }: { tag: CommentFeedbackTag }) {
  if (tag === "worked") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-[#f2f1ec] px-2 py-0.5 text-[12.5px] font-medium text-[#141413]">
        <Check className="h-3.5 w-3.5" strokeWidth={2.4} />
        <span>Worked</span>
      </span>
    );
  }
  if (tag === "caveat") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-[#f7f3ec] px-2 py-0.5 text-[12.5px] font-medium text-[#6c4b23]">
        <AlertTriangle className="h-3.5 w-3.5" />
        <span>Caveat</span>
      </span>
    );
  }
  return null;
}

export function formatShortDate(iso: string): string {
  return formatReadableDate(iso);
}
