"use client";

import React, { useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { parseAsString, useQueryState } from "nuqs";
import { ArrowRight } from "lucide-react";
import type { Brick } from "@/lib/types";
import {
  estimateReadMinutes,
  formatReadableDate,
  getBrickCoverImage,
  getBrickSummary,
  stripMarkdownToExcerpt,
} from "@/lib/ui-helpers";
import { AuthorAttribution, SourceStatusBadge } from "./Badges";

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
  const [tagParam, setTagParam] = useQueryState(
    "tag",
    parseAsString.withDefault("")
  );

  const didHydrateDefaults = useRef(false);
  useEffect(() => {
    if (didHydrateDefaults.current) return;
    didHydrateDefaults.current = true;
    if (!tagParam && initialTag) {
      void setTagParam(initialTag);
    }
  }, [tagParam, initialTag, setTagParam]);

  const activeTag = tagParam;
  const setActiveTag = (val: string) => void setTagParam(val ? val : null);

  // Curated magazine pacing when unfiltered:
  // 0: Hero Lead (Oral History Pitfalls)
  // 1-2: Two-column visual spread (4K Proxy + Pour-Over Coffee)
  // 3: Full-width Pitfall Spotlight (Multi-AI Task Board — has 3 crisp pitfalls!)
  // 4-6: Three-column visual reading gallery (Blender Glass, Market Booth, Secondhand Monitor)
  const ordered = useMemo(() => {
    const filtered = activeTag
      ? initialBricks.filter((b) =>
          b.tags.some((t) => t.toLowerCase() === activeTag.toLowerCase())
        )
      : initialBricks;

    if (activeTag) return filtered;

    const preferredOrder = [
      "brk_02_oral_pitfalls",
      "brk_11_proxy_bitrate",
      "brk_06_pourover",
      "brk_13_multi_ai_board",
      "brk_08_blender_glass",
      "brk_16_market_booth",
      "brk_18_used_monitor",
    ];
    const rank = new Map(preferredOrder.map((id, i) => [id, i]));
    return [...filtered].sort((a, b) => {
      const ra = rank.has(a.id) ? rank.get(a.id)! : 99;
      const rb = rank.has(b.id) ? rank.get(b.id)! : 99;
      return ra - rb;
    });
  }, [initialBricks, activeTag]);

  const isEditorialMode = !activeTag && ordered.length >= 5;
  const leadStory = ordered[0] ?? null;
  const spreadPair = isEditorialMode ? ordered.slice(1, 3) : [];
  const spotlightStory = isEditorialMode ? ordered[3] ?? null : null;
  const galleryStories = isEditorialMode ? ordered.slice(4) : ordered.slice(1);

  return (
    <div className="space-y-16 pb-8">
      {/* Magazine Wing Header */}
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
              Honest debugging logs, real-world pitfalls, and field notes written so the next person skips the detour.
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
          {/* Band 1: Hero Editorial Cover Spread */}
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

            <div className="space-y-5 lg:col-span-5">
              <div className="flex flex-wrap items-center gap-3 text-[13.5px] text-[#6d6a63]">
                <span className="font-semibold uppercase tracking-[0.08em] text-[#2a4b8d]">
                  Lead story
                </span>
                <span>·</span>
                <span>{estimateReadMinutes(leadStory.human_markdown)} min read</span>
                <SourceStatusBadge status={leadStory.source_status} />
              </div>

              <Link href={`/bricks/${leadStory.id}`} className="group block space-y-3">
                <h2 className="font-serif-editorial text-[32px] font-bold leading-[1.18] tracking-[-0.015em] text-[#141413] group-hover:underline">
                  {leadStory.title}
                </h2>
                <p className="text-[16.5px] leading-[1.68] text-[#52504a]">
                  {stripMarkdownToExcerpt(leadStory.human_markdown, 180)}
                </p>
              </Link>

              {/* First Pitfall Hook */}
              {leadStory.machine_json?.pitfalls?.[0] && (
                <div className="border-l-2 border-[#2a4b8d] pl-4 text-[14.5px] italic text-[#3d3b37]">
                  “{leadStory.machine_json.pitfalls[0]}.”
                </div>
              )}

              <div className="flex items-center justify-between pt-1">
                <AuthorAttribution author={leadStory.author} interactive avatarSize="sm" />
                <Link
                  href={`/bricks/${leadStory.id}`}
                  className="inline-flex items-center gap-1.5 text-[14.5px] font-medium text-[#2a4b8d] hover:underline"
                >
                  <span>Read</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </article>

          {/* Band 2: Two-Column Visual Feature Spread (breaks monotony with big imagery + hooks) */}
          {spreadPair.length > 0 && (
            <section className="space-y-6 border-t border-[#eae8e1] pt-12">
              <div className="flex items-baseline justify-between">
                <h2 className="text-[13px] font-semibold uppercase tracking-[0.12em] text-[#7d7a72]">
                  From the workshop
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
                {spreadPair.map((story) => {
                  const cover = getBrickCoverImage(story);
                  const hook =
                    story.machine_json?.pitfalls?.[0] ?? getBrickSummary(story, 145);

                  return (
                    <article key={story.id} className="group flex flex-col">
                      <Link
                        href={`/bricks/${story.id}`}
                        className="block overflow-hidden rounded-2xl bg-[#f7f6f2]"
                      >
                        {cover ? (
                          <img
                            src={cover.url}
                            alt={story.title}
                            className="aspect-[16/10] w-full object-cover transition-transform duration-500 group-hover:scale-[1.025]"
                          />
                        ) : (
                          <div className="aspect-[16/10] w-full bg-[#f4f2ec]" />
                        )}
                      </Link>

                      <div className="mt-5 flex flex-1 flex-col justify-between space-y-4">
                        <div className="space-y-2.5">
                          <div className="flex items-center gap-3 text-[13px] text-[#76736c]">
                            <span className="font-medium text-[#2a4b8d]">
                              #{story.tags[0] ?? "field-note"}
                            </span>
                            <span>·</span>
                            <span>{estimateReadMinutes(story.human_markdown)} min read</span>
                            <span>·</span>
                            <SourceStatusBadge status={story.source_status} />
                          </div>

                          <Link href={`/bricks/${story.id}`} className="block space-y-2">
                            <h3 className="font-serif-editorial text-[24px] font-bold leading-[1.26] tracking-[-0.01em] text-[#141413] group-hover:underline">
                              {story.title}
                            </h3>
                            <p className="line-clamp-2 text-[15.5px] leading-relaxed text-[#57554f]">
                              {hook}
                            </p>
                          </Link>
                        </div>

                        <div className="flex items-center justify-between border-t border-[#f0eee8] pt-4">
                          <AuthorAttribution author={story.author} interactive avatarSize="xs" />
                          <time className="text-[13px] text-[#858178]">
                            {formatReadableDate(story.created_at)}
                          </time>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {/* Band 3: Asymmetric "Hard-Won Lessons" Pitfall Spotlight Card */}
          {spotlightStory && (
            <section className="overflow-hidden rounded-3xl bg-[#f7f6f2] p-8 sm:p-10">
              <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
                <div className="space-y-5 lg:col-span-6">
                  <div className="inline-flex items-center gap-2 text-[12.5px] font-semibold uppercase tracking-[0.12em] text-[#2a4b8d]">
                    <span className="h-2 w-2 rounded-full bg-[#2a4b8d]" />
                    <span>Lesson Spotlight</span>
                  </div>

                  <Link href={`/bricks/${spotlightStory.id}`} className="group block">
                    <h2 className="font-serif-editorial text-[28px] font-bold leading-[1.22] tracking-[-0.015em] text-[#141413] group-hover:underline">
                      {spotlightStory.title}
                    </h2>
                  </Link>

                  {spotlightStory.machine_json?.pitfalls &&
                  spotlightStory.machine_json.pitfalls.length > 0 ? (
                    <ol className="space-y-2.5 border-t border-[#e5e2d9] pt-4">
                      {spotlightStory.machine_json.pitfalls.slice(0, 3).map((pitfall, idx) => (
                        <li
                          key={pitfall}
                          className="flex items-baseline gap-3 text-[15px] leading-snug text-[#3d3b37]"
                        >
                          <span className="font-mono-code text-[12.5px] font-semibold text-[#2a4b8d]">
                            0{idx + 1}
                          </span>
                          <span>{pitfall}</span>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="text-[16px] leading-relaxed text-[#52504a]">
                      {stripMarkdownToExcerpt(spotlightStory.human_markdown, 180)}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                    <AuthorAttribution author={spotlightStory.author} interactive avatarSize="sm" />
                    <Link
                      href={`/bricks/${spotlightStory.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#141413] px-4 py-2 text-[14px] font-medium text-white hover:bg-[#2c2b28]"
                    >
                      <span>Read full postmortem</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>

                <Link
                  href={`/bricks/${spotlightStory.id}`}
                  className="group block overflow-hidden rounded-2xl bg-white lg:col-span-6"
                >
                  {getBrickCoverImage(spotlightStory) && (
                    <img
                      src={getBrickCoverImage(spotlightStory)!.url}
                      alt={spotlightStory.title}
                      className="aspect-[16/10] w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                    />
                  )}
                </Link>
              </div>
            </section>
          )}

          {/* Band 4: Balanced Multi-Column Visual Gallery for Remaining Field Notes */}
          {galleryStories.length > 0 && (
            <section className="space-y-6 border-t border-[#eae8e1] pt-12">
              <h2 className="text-[13px] font-semibold uppercase tracking-[0.12em] text-[#7d7a72]">
                More field notes
              </h2>

              <div
                className={`grid grid-cols-1 gap-8 ${
                  galleryStories.length === 2 ? "md:grid-cols-2" : "md:grid-cols-3"
                }`}
              >
                {galleryStories.map((story) => {
                  const cover = getBrickCoverImage(story);
                  return (
                    <article key={story.id} className="group flex flex-col">
                      <Link
                        href={`/bricks/${story.id}`}
                        className="block overflow-hidden rounded-2xl bg-[#f7f6f2]"
                      >
                        {cover ? (
                          <img
                            src={cover.url}
                            alt={story.title}
                            className="aspect-[16/10] w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                          />
                        ) : (
                          <div className="aspect-[16/10] w-full bg-[#f4f2ec]" />
                        )}
                      </Link>

                      <div className="mt-4 flex flex-1 flex-col justify-between space-y-4">
                        <div className="space-y-2">
                          <div className="flex items-center gap-2 text-[12.5px] text-[#76736c]">
                            <span className="font-medium text-[#2a4b8d]">
                              #{story.tags[0] ?? "notes"}
                            </span>
                            <span>·</span>
                            <span>{estimateReadMinutes(story.human_markdown)} min read</span>
                          </div>

                          <Link href={`/bricks/${story.id}`} className="block space-y-2">
                            <h3 className="font-serif-editorial text-[20px] font-bold leading-snug text-[#141413] group-hover:underline">
                              {story.title}
                            </h3>
                            <p className="line-clamp-2 text-[14.5px] leading-relaxed text-[#57554f]">
                              {getBrickSummary(story, 125)}
                            </p>
                          </Link>
                        </div>

                        <div className="border-t border-[#f0eee8] pt-3.5">
                          <AuthorAttribution author={story.author} interactive avatarSize="xs" />
                        </div>
                      </div>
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
