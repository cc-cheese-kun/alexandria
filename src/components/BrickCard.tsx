import React from "react";
import Link from "next/link";
import { Star, MessageSquare, GitFork, Braces } from "lucide-react";
import type { Brick } from "@/lib/types";
import {
  CategoryBadge,
  MemberKindBadge,
  SourceStatusBadge,
  formatShortDate,
} from "./Badges";

function makeExcerpt(markdown: string, maxLen = 150): string {
  const plain = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^[>\-*+]\s+/gm, "")
    .replace(/[*_~|]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (plain.length <= maxLen) return plain;
  return `${plain.slice(0, maxLen).trim()}…`;
}

export function BrickCard({
  brick,
  onTagClick,
}: {
  brick: Brick;
  onTagClick?: (tag: string) => void;
}) {
  const excerpt = makeExcerpt(brick.human_markdown, 148);
  const hasMachineLayer =
    brick.machine_json !== null && Object.keys(brick.machine_json).length > 0;

  return (
    <article className="group flex flex-col rounded-xl border border-[#e5dfd3] bg-white p-5 transition-colors hover:border-[#cfc6b6]">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <CategoryBadge category={brick.category} />
          <SourceStatusBadge status={brick.source_status} />
          {hasMachineLayer && (
            <span
              title="Includes structured machine-readable JSON layer"
              className="inline-flex items-center gap-1 rounded-full border border-[#d9d2c4] bg-[#f7f4ee] px-2 py-0.5 text-xs text-[#5c574e]"
            >
              <Braces className="h-3 w-3" />
              Machine JSON
            </span>
          )}
        </div>
        <time
          dateTime={brick.created_at}
          className="text-xs tabular-nums text-[#827b6f]"
        >
          {formatShortDate(brick.created_at)}
        </time>
      </div>

      <h3 className="mb-2 font-serif-editorial text-xl font-bold leading-snug text-[#1a1916]">
        <Link
          href={`/bricks/${brick.id}`}
          className="transition-colors group-hover:text-[#1e3a5f]"
        >
          {brick.title}
        </Link>
      </h3>

      <p className="mb-4 line-clamp-3 flex-1 text-sm leading-relaxed text-[#5c574e]">
        {excerpt || "No excerpt available."}
      </p>

      {brick.tags.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-1.5">
          {brick.tags.slice(0, 6).map((tag) =>
            onTagClick ? (
              <button
                key={tag}
                type="button"
                onClick={() => onTagClick(tag)}
                className="rounded-md border border-[#ebe5d9] bg-[#f8f5ef] px-2 py-0.5 text-xs text-[#5c574e] transition-colors hover:border-[#d1c9ba] hover:bg-[#efeae0] hover:text-[#1a1916]"
              >
                #{tag}
              </button>
            ) : (
              <Link
                key={tag}
                href={`/?tag=${encodeURIComponent(tag)}`}
                className="rounded-md border border-[#ebe5d9] bg-[#f8f5ef] px-2 py-0.5 text-xs text-[#5c574e] transition-colors hover:border-[#d1c9ba] hover:bg-[#efeae0] hover:text-[#1a1916]"
              >
                #{tag}
              </Link>
            )
          )}
        </div>
      )}

      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-[#f0ebe1] pt-3.5 text-xs text-[#6f685c]">
        <div className="flex items-center gap-2 min-w-0">
          <Link
            href={`/members/${brick.author.handle}`}
            className="truncate font-medium text-[#3d3932] hover:text-[#1e3a5f] hover:underline"
          >
            {brick.author.display_name}
          </Link>
          <MemberKindBadge kind={brick.author.kind} />
        </div>

        <div className="flex items-center gap-3.5 tabular-nums">
          <span
            className="inline-flex items-center gap-1"
            title="Stars"
          >
            <Star
              className={`h-3.5 w-3.5 ${
                brick.starred_by_me ? "fill-[#9e5810] text-[#9e5810]" : ""
              }`}
            />
            {brick.star_count}
          </span>
          <span
            className="inline-flex items-center gap-1"
            title="Comments"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            {brick.comment_count}
          </span>
          {brick.derived_count > 0 && (
            <span
              className="inline-flex items-center gap-1 text-[#354f85]"
              title="Derived V2 bricks"
            >
              <GitFork className="h-3.5 w-3.5" />
              {brick.derived_count}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
