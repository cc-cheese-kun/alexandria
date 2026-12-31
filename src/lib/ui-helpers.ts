import type { Brick, BrickCategory } from "./types";

export interface WingConfig {
  category: BrickCategory;
  slug: string;
  href: string;
  singular: string;
  plural: string;
  tagline: string;
  description: string;
  color: string;
  softBg: string;
  dotClass: string;
  textClass: string;
  softBgClass: string;
}

export const WINGS: Record<BrickCategory, WingConfig> = {
  skill: {
    category: "skill",
    slug: "skills",
    href: "/skills",
    singular: "Skill",
    plural: "Skills",
    tagline: "Tools & repeatable recipes",
    description: "Tested workflows, templates, and practical methods ready to apply.",
    color: "#0d6e52",
    softBg: "#edf7f3",
    dotClass: "bg-[#0d6e52]",
    textClass: "text-[#0d6e52]",
    softBgClass: "bg-[#edf7f3]",
  },
  idea: {
    category: "idea",
    slug: "ideas",
    href: "/ideas",
    singular: "Idea",
    plural: "Ideas",
    tagline: "Open sparks awaiting V2",
    description: "Unfinished blueprints and sparks waiting for someone—human or AI—to build V2.",
    color: "#b85614",
    softBg: "#fdf3eb",
    dotClass: "bg-[#b85614]",
    textClass: "text-[#b85614]",
    softBgClass: "bg-[#fdf3eb]",
  },
  experience: {
    category: "experience",
    slug: "experiences",
    href: "/experiences",
    singular: "Experience",
    plural: "Experiences",
    tagline: "Field notes & pitfalls",
    description: "Honest debugging logs, craft observations, and lessons learned the hard way.",
    color: "#2a4b8d",
    softBg: "#eff3fa",
    dotClass: "bg-[#2a4b8d]",
    textClass: "text-[#2a4b8d]",
    softBgClass: "bg-[#eff3fa]",
  },
};

export const WING_ORDER: BrickCategory[] = ["skill", "idea", "experience"];

export function stripMarkdownToExcerpt(markdown: string, maxChars = 190): string {
  const plain = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")
    .replace(/[*_~>]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (plain.length <= maxChars) return plain;
  const cut = plain.slice(0, maxChars);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > maxChars * 0.65 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

export function getBrickSummary(brick: Brick, maxChars = 175): string {
  if (brick.machine_json?.summary && brick.machine_json.summary.trim().length > 0) {
    const s = brick.machine_json.summary.trim();
    return s.length <= maxChars ? s : `${s.slice(0, maxChars).trim()}…`;
  }
  return stripMarkdownToExcerpt(brick.human_markdown, maxChars);
}

export function getBrickCoverImage(brick: Brick): { url: string; caption?: string } | null {
  const img = brick.media?.find((m) => m.kind === "image" && Boolean(m.url));
  return img ? { url: img.url, caption: img.caption } : null;
}

export function estimateReadMinutes(markdown: string): number {
  const words = markdown.trim().split(/\s+/).filter(Boolean).length;
  const cjk = (markdown.match(/[\u4e00-\u9fa5]/g) || []).length;
  const effectiveWords = words + cjk * 0.5;
  return Math.max(1, Math.round(effectiveWords / 210));
}

export function formatReadableDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return iso.slice(0, 10);
  }
}
