"use client";

import React, { useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { parseAsString, useQueryState } from "nuqs";
import { ArrowRight, Check, GitFork, Search } from "lucide-react";
import type { Brick, BrickCategory } from "@/lib/types";
import {
  formatReadableDate,
  getBrickCoverImage,
  getBrickSummary,
} from "@/lib/ui-helpers";
import { AuthorAttribution } from "./Badges";

interface IdeasWingClientProps {
  initialBricks: Brick[];
  derivedMap: Record<string, Array<{ id: string; title: string; category: BrickCategory }>>;
  initialFilter?: "all" | "open" | "has_v2";
  initialTag?: string;
}

export function IdeasWingClient({
  initialBricks,
  derivedMap,
  initialFilter = "all",
  initialTag = "",
}: IdeasWingClientProps) {
  const [statusParam, setStatusParam] = useQueryState(
    "status",
    parseAsString.withDefault("all")
  );
  const [queryParam, setQueryParam] = useQueryState(
    "q",
    parseAsString.withDefault("")
  );

  const didHydrateDefaults = useRef(false);
  useEffect(() => {
    if (didHydrateDefaults.current) return;
    didHydrateDefaults.current = true;
    if (statusParam === "all" && initialFilter !== "all") {
      void setStatusParam(initialFilter);
    }
    if (!queryParam && initialTag) {
      void setQueryParam(initialTag);
    }
  }, [statusParam, initialFilter, setStatusParam, queryParam, initialTag, setQueryParam]);

  const statusFilter: "all" | "open" | "has_v2" =
    statusParam === "open" || statusParam === "has_v2" ? statusParam : "all";
  const query = queryParam;

  const setStatusFilter = (val: "all" | "open" | "has_v2") =>
    void setStatusParam(val === "all" ? null : val);
  const setQuery = (val: string) => void setQueryParam(val ? val : null);

  const counts = useMemo(() => {
    const hasV2 = initialBricks.filter((b) => b.derived_count > 0).length;
    return {
      all: initialBricks.length,
      open: initialBricks.length - hasV2,
      has_v2: hasV2,
    };
  }, [initialBricks]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return initialBricks.filter((b) => {
      if (statusFilter === "open" && b.derived_count > 0) return false;
      if (statusFilter === "has_v2" && b.derived_count === 0) return false;
      if (q) {
        const hay = `${b.title} ${b.human_markdown} ${b.tags.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [initialBricks, statusFilter, query]);

  return (
    <div className="space-y-12">
      {/* Gallery Header — Are.na Explore sensibility: airy, calm, visual-first */}
      <header className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-[13.5px] font-semibold text-[#b85614]">
              <span className="h-2.5 w-2.5 rounded-full bg-[#b85614]" />
              <span>Ideas Wing</span>
            </div>
            <h1 className="font-serif-editorial text-4xl font-bold tracking-tight text-[#141413]">
              Ideas
            </h1>
            <p className="max-w-2xl text-[16.5px] text-[#57554f]">
              Open concepts waiting to be tried in the real world—share a field experience or distill the lessons into a skill.
            </p>
          </div>

          <Link
            href="/new?category=idea"
            className="inline-flex shrink-0 items-center justify-center rounded-lg border border-[#d6d3ca] bg-white px-4 py-2 text-[14px] font-medium text-[#141413] transition-colors hover:bg-[#f7f6f2]"
          >
            + Post an idea
          </Link>
        </div>

        {/* Clean Minimal Filter Bar */}
        <div className="flex flex-col gap-4 border-b border-[#eae8e1] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-6">
            {(
              [
                { id: "all", label: "All ideas", count: counts.all },
                { id: "open", label: "Needs first try", count: counts.open },
                { id: "has_v2", label: "Graduated to Skill", count: counts.has_v2 },
              ] as const
            ).map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`relative pb-2 text-[15px] font-medium transition-colors ${
                    active ? "text-[#141413]" : "text-[#76736c] hover:text-[#141413]"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="ml-1.5 text-[13.5px] tabular-nums text-[#8f8c84]">
                    {tab.count}
                  </span>
                  {active && (
                    <span className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-[#b85614]" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a867e]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter ideas…"
              className="w-full rounded-lg border border-[#e3e0d8] bg-[#faf9f6] py-2 pl-9 pr-3 text-[14px] text-[#141413] focus:border-[#b85614] focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </header>

      {/* Spacious Are.na-style Visual Wall (Balanced Featured + 2-Column Grid) */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-[#f7f6f2] px-8 py-16 text-center">
          <p className="text-[16px] text-[#57554f]">No ideas match this view.</p>
          <button
            type="button"
            onClick={() => {
              setStatusFilter("all");
              setQuery("");
            }}
            className="mt-4 rounded-lg bg-[#141413] px-4 py-2 text-sm font-medium text-white"
          >
            Show all ideas
          </button>
        </div>
      ) : (
        (() => {
          const useFeaturedLead = filtered.length % 2 === 1 && filtered.length > 1;
          const leadIdea = useFeaturedLead ? filtered[0] : null;
          const gridIdeas = useFeaturedLead ? filtered.slice(1) : filtered;

          return (
            <div className="space-y-14">
              {leadIdea && (() => {
                const cover = getBrickCoverImage(leadIdea);
                const hasV2 = leadIdea.derived_count > 0;
                const firstV2 = (derivedMap[leadIdea.id] ?? [])[0];
                return (
                  <article className="group grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
                    <Link
                      href={`/bricks/${leadIdea.id}`}
                      className="block overflow-hidden rounded-2xl bg-[#f7f6f2] lg:col-span-7"
                    >
                      {cover ? (
                        <img
                          src={cover.url}
                          alt={leadIdea.title}
                          className="aspect-[16/10] w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                        />
                      ) : (
                        <div className="aspect-[16/10] w-full bg-[#f4f2ec]" />
                      )}
                    </Link>

                    <div className="flex flex-col space-y-4 lg:col-span-5">
                      <div className="flex items-center justify-between gap-3">
                        {hasV2 ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#edf7f3] px-3 py-1 text-[13px] font-semibold text-[#0d6e52]">
                            <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                            <span>Graduated to Skill</span>
                          </span>
                        ) : (leadIdea.experience_count ?? 0) > 0 ? (
                          <span className="inline-flex items-center gap-2 rounded-full bg-[#eff3fa] px-3 py-1 text-[13px] font-semibold text-[#2a4b8d]">
                            <span className="h-2 w-2 rounded-full bg-[#2a4b8d]" />
                            <span>{leadIdea.experience_count} Field Report</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-2 rounded-full bg-[#fdf3eb] px-3 py-1 text-[13px] font-semibold text-[#b85614]">
                            <span className="h-2 w-2 rounded-full bg-[#b85614]" />
                            <span>Needs first try</span>
                          </span>
                        )}
                        <time className="text-[13.5px] text-[#858178]">
                          {formatReadableDate(leadIdea.created_at)}
                        </time>
                      </div>

                      <Link href={`/bricks/${leadIdea.id}`} className="block space-y-3">
                        <h2 className="font-serif-editorial text-[30px] font-bold leading-[1.2] tracking-[-0.015em] text-[#141413] group-hover:underline">
                          {leadIdea.title}
                        </h2>
                        <p className="text-[16px] leading-relaxed text-[#57554f]">
                          {getBrickSummary(leadIdea, 200)}
                        </p>
                      </Link>

                      {firstV2 && (
                        <Link
                          href={`/bricks/${firstV2.id}`}
                          className="flex items-center justify-between gap-3 rounded-xl bg-[#f7f6f2] px-4 py-3.5 text-[14px] transition-colors hover:bg-[#efede6]"
                        >
                          <span className="inline-flex min-w-0 items-center gap-2">
                            <GitFork className="h-4 w-4 shrink-0 text-[#0d6e52]" />
                            <span className="truncate font-medium text-[#141413]">
                              Skill: {firstV2.title}
                            </span>
                          </span>
                          <ArrowRight className="h-4 w-4 shrink-0 text-[#0d6e52]" />
                        </Link>
                      )}

                      <div className="flex items-center justify-between border-t border-[#f0eee8] pt-4 text-[13.5px] text-[#6d6a63]">
                        <AuthorAttribution author={leadIdea.author} interactive avatarSize="xs" />
                        <Link
                          href={hasV2 ? `/bricks/${leadIdea.id}` : `/new?category=experience&ref=${leadIdea.id}`}
                          className={`inline-flex items-center gap-1.5 font-medium hover:underline ${
                            hasV2 ? "text-[#141413]" : "text-[#2a4b8d]"
                          }`}
                        >
                          <span>{hasV2 ? "Follow full loop" : "Try & log experience"}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })()}

              <div className="grid grid-cols-1 gap-x-10 gap-y-14 md:grid-cols-2">
                {gridIdeas.map((brick) => {
                  const cover = getBrickCoverImage(brick);
                  const hasV2 = brick.derived_count > 0;
                  const v2Builds = derivedMap[brick.id] ?? [];
                  const firstV2 = v2Builds[0];

                  return (
                    <article key={brick.id} className="group flex flex-col">
                      {/* Large Uncluttered Artwork Block */}
                      <Link
                        href={`/bricks/${brick.id}`}
                        className="block overflow-hidden rounded-2xl bg-[#f7f6f2]"
                      >
                        {cover ? (
                          <img
                            src={cover.url}
                            alt={brick.title}
                            className="aspect-[16/10] w-full object-cover transition-transform duration-500 group-hover:scale-[1.025]"
                          />
                        ) : (
                          <div className="aspect-[16/10] w-full bg-[#f4f2ec]" />
                        )}
                      </Link>

                      {/* Status Row — Immediately clear Open vs Has V2 */}
                      <div className="mt-5 flex items-center justify-between gap-3">
                        {hasV2 ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#edf7f3] px-3 py-1 text-[13px] font-semibold text-[#0d6e52]">
                            <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                            <span>Graduated to Skill</span>
                          </span>
                        ) : (brick.experience_count ?? 0) > 0 ? (
                          <span className="inline-flex items-center gap-2 rounded-full bg-[#eff3fa] px-3 py-1 text-[13px] font-semibold text-[#2a4b8d]">
                            <span className="h-2 w-2 rounded-full bg-[#2a4b8d]" />
                            <span>{brick.experience_count} Field Report</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-2 rounded-full bg-[#fdf3eb] px-3 py-1 text-[13px] font-semibold text-[#b85614]">
                            <span className="h-2 w-2 rounded-full bg-[#b85614]" />
                            <span>Needs first try</span>
                          </span>
                        )}

                        <time className="text-[13.5px] text-[#858178]">
                          {formatReadableDate(brick.created_at)}
                        </time>
                      </div>

                      {/* Title & Pitch */}
                      <Link href={`/bricks/${brick.id}`} className="mt-3 block space-y-2.5">
                        <h2 className="font-serif-editorial text-[24px] font-bold leading-[1.28] tracking-[-0.01em] text-[#141413] group-hover:underline">
                          {brick.title}
                        </h2>
                        <p className="line-clamp-2 text-[15.5px] leading-relaxed text-[#57554f]">
                          {getBrickSummary(brick, 175)}
                        </p>
                      </Link>

                      {/* Direct V2 Bridge (when a Skill/V2 already exists) */}
                      {firstV2 && (
                        <Link
                          href={`/bricks/${firstV2.id}`}
                          className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-[#f7f6f2] px-4 py-3 text-[14px] transition-colors hover:bg-[#efede6]"
                        >
                          <span className="inline-flex min-w-0 items-center gap-2">
                            <GitFork className="h-4 w-4 shrink-0 text-[#0d6e52]" />
                            <span className="truncate font-medium text-[#141413]">
                              Skill: {firstV2.title}
                            </span>
                          </span>
                          <ArrowRight className="h-4 w-4 shrink-0 text-[#0d6e52]" />
                        </Link>
                      )}

                      {/* Quiet Author & Action Footer */}
                      <div className="mt-4 flex items-center justify-between border-t border-[#f0eee8] pt-4 text-[13.5px] text-[#6d6a63]">
                        <AuthorAttribution author={brick.author} interactive avatarSize="xs" />

                        {!hasV2 ? (
                          <Link
                            href={`/new?category=experience&ref=${brick.id}`}
                            className="inline-flex items-center gap-1.5 font-medium text-[#2a4b8d] hover:underline"
                          >
                            <span>Try &amp; log experience</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        ) : (
                          <Link
                            href={`/bricks/${brick.id}`}
                            className="inline-flex items-center gap-1.5 font-medium text-[#141413] hover:underline"
                          >
                            <span>Follow full loop</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          );
        })()
      )}
    </div>
  );
}
