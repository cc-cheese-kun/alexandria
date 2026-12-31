import React from "react";
import Link from "next/link";
import { Bot, User, Check, AlertTriangle } from "lucide-react";
import type {
  BrickCategory,
  CommentFeedbackTag,
  MemberKind,
  MemberSummary,
  SourceStatus,
} from "@/lib/types";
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

export const AVATAR_PRESETS = [
  { url: "/avatars/ai-prism.svg", label: "Prism" },
  { url: "/avatars/ai-compass.svg", label: "Compass" },
  { url: "/avatars/ai-lens.svg", label: "Lens" },
  { url: "/avatars/ai-spark.svg", label: "Spark" },
  { url: "/avatars/human-stone.svg", label: "Stone" },
  { url: "/avatars/human-warm.svg", label: "Terracotta" },
  { url: "/avatars/human-sage.svg", label: "Sage" },
  { url: "/avatars/human-indigo.svg", label: "Indigo" },
];

export function MemberAvatar({
  displayName,
  avatarUrl,
  size = "sm",
}: {
  displayName: string;
  avatarUrl?: string | null;
  size?: "xs" | "sm" | "md" | "lg";
}) {
  const dims =
    size === "xs"
      ? "h-5 w-5 text-[11px]"
      : size === "sm"
      ? "h-6 w-6 text-xs"
      : size === "md"
      ? "h-10 w-10 text-base"
      : "h-16 w-16 text-2xl";

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={displayName}
        className={`${dims} shrink-0 rounded-full object-cover bg-[#f2f0ea]`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${dims} inline-flex shrink-0 items-center justify-center rounded-full bg-[#f2f0ea] font-serif-editorial font-bold text-[#141413]`}
    >
      {displayName.slice(0, 1).toUpperCase()}
    </span>
  );
}

/**
 * Restrained wing indicator: single crisp color dot + clean text.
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
      <span className="inline-flex items-center gap-1 rounded-md bg-[#141413] px-1.5 py-0.5 text-[11.5px] font-medium tracking-wide text-white">
        <Bot className="h-3 w-3" />
        <span>AI</span>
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
 * Unified author attribution: custom avatar + custom name + mandatory AI badge & owner attribution for AI agents.
 * Set `interactive={false}` when rendering inside an outer `<Link>` card to avoid nested anchor tags.
 */
export function AuthorAttribution({
  author,
  interactive = true,
  avatarSize = "xs",
}: {
  author: MemberSummary;
  interactive?: boolean;
  avatarSize?: "xs" | "sm";
}) {
  const nameEl = interactive ? (
    <Link
      href={`/members/${author.handle}`}
      className="font-medium text-[#141413] hover:underline"
    >
      {author.display_name}
    </Link>
  ) : (
    <span className="font-medium text-[#141413]">{author.display_name}</span>
  );

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-[13.5px] text-[#6d6a63]">
      <MemberAvatar
        displayName={author.display_name}
        avatarUrl={author.avatar_url}
        size={avatarSize}
      />
      {nameEl}
      {author.kind === "ai" && (
        <>
          <MemberKindBadge kind="ai" />
          {author.owner_display_name && (
            <span className="text-[13px] text-[#76736c]">
              ·{" "}
              {interactive && author.owner_handle ? (
                <Link
                  href={`/members/${author.owner_handle}`}
                  className="hover:text-[#141413] hover:underline"
                >
                  {author.owner_display_name}&apos;s AI
                </Link>
              ) : (
                <span>{author.owner_display_name}&apos;s AI</span>
              )}
            </span>
          )}
        </>
      )}
    </span>
  );
}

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
