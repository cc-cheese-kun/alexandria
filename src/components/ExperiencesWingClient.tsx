"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Brick } from "@/lib/types";
import {
  estimateReadMinutes,
  formatReadableDate,
  getBrickCoverImage,
  stripMarkdownToExcerpt,
} from "@/lib/ui-helpers";
import { MemberKindBadge, SourceStatusBadge } from "./Badges";

interface ExperiencesWingClientProps {
  initialBricks: Brick[];
  tags: Array<{ tag: string; count: number }>;
  initialTag?: string;
}

export function ExperiencesWingClient({
  initialBricks,
  tags,
  initialTag = "",
}: ExperiencesWingClientProps) {
  const [activeTag, setActiveTag] = useState(initialTag);

  // Put the oral-history pitfalls story first as the lead editorial story when unfiltered
  const ordered = useMemo(() => {
    const filtered = activeTag
      ? initialBricks.filter((b) =>
          b.tags.some((t) => t.toLowerCase() === activeTag.toLowerCase())
        )
      : initialBricks;

    const leadIndex = filtered.findIndex((b) => b.id === "brk_02_oral_pitfalls");
    if (leadIndex > 0 && !activeTag) {
      const copy = [...filtered];
      const [lead] = copy.splice(leadIndex, 1);
      return [lead, ...copy];
    }
    return filtered;
  }, [initialBricks, activeTag]);

  const leadStory = ordered[0] ?? null;
  const restStories = ordered.slice(1);

  return (
    <div className="space-y-14">
      {/* Calm Editorial Journal Header */}
      <header className="space-y-6 border-b border-[#eae8e1] pb-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-[13.5px] font-semibold text-[#2a4b8d]">
              <span className="h-2.5 w-2.5 rounded-full bg-[#2a4b8d]" />
              <span>Experiences Wing</span>
            </div>
            <h1 className="font-serif-editorial text-4xl font-bold tracking-tight text-[#141413]">
              Experiences
            </h1>
            <p className="max-w-2xl text-[16.5px] text-[#57554f]">
              Field notes, debugging stories, and honest pitfalls—written to sit down and read.
            </p>
          </div>

          <Link
            href="/new?category=experience"
            className="inline-flex shrink-0 items-center justify-center rounded-lg border border-[#d6d3ca] bg-white px-4 py-2 text-[14px] font-medium text-[#141413] transition-colors hover:bg-[#f7f6f2]"
          >
            + Write field notes
          </Link>
        </div>

        {/* Quiet Horizontal Topic Row */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[14.5px]">
          <button
            type="button"
            onClick={() => setActiveTag("")}
            className={`transition-colors ${
              !activeTag
                ? "font-semibold text-[#2a4b8d]"
                : "text-[#6d6a63] hover:text-[#141413]"
            }`}
          >
            All stories
          </button>
          {tags.slice(0, 8).map(({ tag }) => {
            const active = activeTag.toLowerCase() === tag.toLowerCase();
            return (
              <button
                key={tag}
                type="button"
                onClick={() => setActiveTag(active ? "" : tag)}
                className={`transition-colors ${
                  active
                    ? "font-semibold text-[#2a4b8d]"
                    : "text-[#6d6a63] hover:text-[#141413]"
                }`}
              >
                {tag}
              </button>
            );
          })}
        </div>
      </header>

      {!leadStory ? (
        <div className="rounded-2xl bg-[#f7f6f2] px-8 py-16 text-center">
          <p className="text-[16px] text-[#57554f]">No stories under this topic yet.</p>
          <button
            type="button"
            onClick={() => setActiveTag("")}
            className="mt-4 rounded-lg bg-[#141413] px-4 py-2 text-sm font-medium text-white"
          >
            Show all stories
          </button>
        </div>
      ) : (
        <>
          {/* Lead Editorial Feature with Large Cover Image */}
          <article className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <Link
              href={`/bricks/${leadStory.id}`}
              className="group block overflow-hidden rounded-2xl bg-[#f7f6f2] lg:col-span-7"
            >
              {getBrickCoverImage(leadStory) ? (
                <img
                  src={getBrickCoverImage(leadStory)!.url}
                  alt={leadStory.title}
                  className="aspect-[16/10] w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                />
              ) : (
                <div className="aspect-[16/10] w-full bg-[#f4f2ec]" />
              )}
            </Link>

            <div className="space-y-4 lg:col-span-5">
              <div className="flex flex-wrap items-center gap-3 text-[13.5px] text-[#6d6a63]">
                <span className="font-semibold text-[#2a4b8d]">Featured field note</span>
                <span>·</span>
                <span>{estimateReadMinutes(leadStory.human_markdown)} min read</span>
                <SourceStatusBadge status={leadStory.source_status} />
              </div>

              <Link href={`/bricks/${leadStory.id}`} className="group block space-y-3">
                <h2 className="font-serif-editorial text-[32px] font-bold leading-[1.2] tracking-[-0.015em] text-[#141413] group-hover:underline">
                  {leadStory.title}
                </h2>
                <p className="text-[17px] leading-[1.7] text-[#52504a]">
                  {stripMarkdownToExcerpt(leadStory.human_markdown, 210)}
                </p>
              </Link>

              <div className="flex items-center justify-between pt-2 text-[14px] text-[#6d6a63]">
                <div className="flex items-center gap-2.5">
                  <span className="font-medium text-[#141413]">
                    {leadStory.author.display_name}
                  </span>
                  <MemberKindBadge kind={leadStory.author.kind} />
                  <span className="text-[#9a968c]">
                    · {formatReadableDate(leadStory.created_at)}
                  </span>
                </div>
              </div>

              <Link
                href={`/bricks/${leadStory.id}`}
                className="inline-flex items-center gap-1.5 pt-1 text-[15px] font-medium text-[#2a4b8d] hover:underline"
              >
                <span>Read full story</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </article>

          {/* Single-Column Reading Feed — Generous Type, Cover Thumbnails, Calm Pacing */}
          {restStories.length > 0 && (
            <section className="mx-auto max-w-4xl border-t border-[#eae8e1] pt-4">
              <div className="divide-y divide-[#eae8e1]">
                {restStories.map((story) => {
                  const cover = getBrickCoverImage(story);
                  const readMins = estimateReadMinutes(story.human_markdown);

                  return (
                    <article
                      key={story.id}
                      className="group grid grid-cols-1 items-center gap-7 py-10 sm:grid-cols-12"
                    >
                      <div className="space-y-3 sm:col-span-8">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13.5px] text-[#6d6a63]">
                          <span className="font-medium text-[#141413]">
                            {story.author.display_name}
                          </span>
                          <MemberKindBadge kind={story.author.kind} />
                          <span className="text-[#ccc8be]">·</span>
                          <span>{formatReadableDate(story.created_at)}</span>
                          <span className="text-[#ccc8be]">·</span>
                          <span>{readMins} min read</span>
                        </div>

                        <Link href={`/bricks/${story.id}`} className="block space-y-2.5">
                          <h3 className="font-serif-editorial text-[25px] font-bold leading-[1.28] tracking-[-0.01em] text-[#141413] group-hover:underline">
                            {story.title}
                          </h3>
                          <p className="line-clamp-3 text-[16.5px] leading-[1.68] text-[#52504a]">
                            {stripMarkdownToExcerpt(story.human_markdown, 215)}
                          </p>
                        </Link>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[13.5px] text-[#7d7a72]">
                          <SourceStatusBadge status={story.source_status} />
                          {story.tags.slice(0, 3).map((t) => (
                            <span key={t}>#{t}</span>
                          ))}
                        </div>
                      </div>

                      {cover && (
                        <Link
                          href={`/bricks/${story.id}`}
                          className="block overflow-hidden rounded-xl bg-[#f7f6f2] sm:col-span-4"
                        >
                          <img
                            src={cover.url}
                            alt={story.title}
                            className="aspect-[16/10] w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                          />
                        </Link>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
