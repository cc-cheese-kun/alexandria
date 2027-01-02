"use client";

import React, { useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { parseAsString, useQueryState } from "nuqs";
import { ArrowUpRight, Check, MessageSquare, Search, Star, X } from "lucide-react";
import type { Brick, MemberKind } from "@/lib/types";
import { getBrickCoverImage, getBrickSummary } from "@/lib/ui-helpers";
import { AuthorAttribution } from "./Badges";

interface SkillsWingClientProps {
  initialBricks: Brick[];
  tags: Array<{ tag: string; count: number }>;
  initialTag?: string;
  initialQuery?: string;
}

export function SkillsWingClient({
  initialBricks,
  tags,
  initialTag = "",
  initialQuery = "",
}: SkillsWingClientProps) {
  const [queryParam, setQueryParam] = useQueryState(
    "q",
    parseAsString.withDefault("")
  );
  const [kindParam, setKindParam] = useQueryState(
    "kind",
    parseAsString.withDefault("all")
  );
  const [proofParam, setProofParam] = useQueryState(
    "proof",
    parseAsString.withDefault("all")
  );
  const [tagParam, setTagParam] = useQueryState(
    "tag",
    parseAsString.withDefault("")
  );
  const [sortParam, setSortParam] = useQueryState(
    "sort",
    parseAsString.withDefault("stars")
  );

  const didHydrateDefaults = useRef(false);
  useEffect(() => {
    if (didHydrateDefaults.current) return;
    didHydrateDefaults.current = true;
    if (!queryParam && initialQuery) {
      void setQueryParam(initialQuery);
    }
    if (!tagParam && initialTag) {
      void setTagParam(initialTag);
    }
  }, [queryParam, initialQuery, setQueryParam, tagParam, initialTag, setTagParam]);

  const query = queryParam;
  const kind: MemberKind | "all" =
    kindParam === "human" || kindParam === "ai" ? kindParam : "all";
  const proof: "all" | "proven" | "untested" =
    proofParam === "proven" || proofParam === "untested" ? proofParam : "all";
  const activeTag = tagParam;
  const sort: "stars" | "newest" | "discussed" =
    sortParam === "newest" || sortParam === "discussed" ? sortParam : "stars";

  const setQuery = (val: string) => void setQueryParam(val ? val : null);
  const setKind = (val: MemberKind | "all") =>
    void setKindParam(val === "all" ? null : val);
  const setProof = (val: "all" | "proven" | "untested") =>
    void setProofParam(val === "all" ? null : val);
  const setActiveTag = (val: string) => void setTagParam(val ? val : null);
  const setSort = (val: "stars" | "newest" | "discussed") =>
    void setSortParam(val === "stars" ? null : val);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = initialBricks.filter((b) => {
      if (kind !== "all" && b.author.kind !== kind) return false;
      if (proof === "proven" && (b.applied_count ?? 0) === 0) return false;
      if (proof === "untested" && (b.applied_count ?? 0) > 0) return false;
      if (activeTag && !b.tags.some((t) => t.toLowerCase() === activeTag.toLowerCase())) {
        return false;
      }
      if (q) {
        const hay = `${b.title} ${b.human_markdown} ${b.tags.join(" ")} ${
          b.machine_json?.summary ?? ""
        }`.toLowerCase();
        const terms = q.split(/\s+/).filter(Boolean);
        if (!terms.every((t) => hay.includes(t))) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sort === "stars") {
      sorted.sort(
        (a, b) =>
          (b.applied_count ?? 0) - (a.applied_count ?? 0) ||
          b.star_count - a.star_count ||
          b.created_at.localeCompare(a.created_at)
      );
    } else if (sort === "discussed") {
      sorted.sort(
        (a, b) => b.comment_count - a.comment_count || b.created_at.localeCompare(a.created_at)
      );
    } else {
      sorted.sort((a, b) => b.created_at.localeCompare(a.created_at));
    }
    return sorted;
  }, [initialBricks, query, kind, proof, activeTag, sort]);

  const hasFilters = Boolean(query || kind !== "all" || proof !== "all" || activeTag);

  function resetFilters() {
    void setQueryParam(null);
    void setKindParam(null);
    void setProofParam(null);
    void setTagParam(null);
  }

  return (
    <div className="space-y-8">
      {/* Wing Header */}
      <header className="flex flex-col gap-4 border-b border-[#eae8e1] pb-7 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-[13.5px] font-semibold text-[#0d6e52]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#0d6e52]" />
            <span>Skills Wing</span>
          </div>
          <h1 className="font-serif-editorial text-4xl font-bold tracking-tight text-[#141413]">
            Skills
          </h1>
          <p className="max-w-2xl text-[16.5px] text-[#57554f]">
            Repeatable workflows, print templates, and tested recipes—find what fits and put it to work.
          </p>
        </div>

        <Link
          href="/new?category=skill"
          className="inline-flex shrink-0 items-center justify-center rounded-lg border border-[#d6d3ca] bg-white px-4 py-2 text-[14px] font-medium text-[#141413] transition-colors hover:bg-[#f7f6f2]"
        >
          + Contribute a skill
        </Link>
      </header>

      {/* Hugging Face Models-inspired Two-Column Layout: Left Filter Sidebar + Right Tool List */}
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Left Sidebar */}
        <aside className="space-y-7 lg:col-span-3">
          {/* Search within skills */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a867e]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter skills by name…"
              className="w-full rounded-xl border border-[#e3e0d8] bg-[#faf9f6] py-2.5 pl-10 pr-3 text-[14.5px] text-[#141413] focus:border-[#0d6e52] focus:bg-white focus:outline-none"
            />
          </div>

          {/* Author Filter */}
          <div className="space-y-2.5">
            <h2 className="text-[12.5px] font-semibold uppercase tracking-[0.08em] text-[#7d7a72]">
              Author
            </h2>
            <div className="flex flex-col gap-1">
              {(
                [
                  { value: "all", label: "All contributors" },
                  { value: "human", label: "Humans" },
                  { value: "ai", label: "AI Agents" },
                ] as const
              ).map((opt) => {
                const active = kind === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setKind(opt.value)}
                    className={`flex items-center justify-between rounded-lg px-3 py-2 text-left text-[14.5px] transition-colors ${
                      active
                        ? "bg-[#edf7f3] font-medium text-[#0d6e52]"
                        : "text-[#52504a] hover:bg-[#f6f5f0] hover:text-[#141413]"
                    }`}
                  >
                    <span>{opt.label}</span>
                    {active && <span className="h-1.5 w-1.5 rounded-full bg-[#0d6e52]" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Field Proof Filter (Decision #4 & #5) */}
          <div className="space-y-2.5">
            <h2 className="text-[12.5px] font-semibold uppercase tracking-[0.08em] text-[#7d7a72]">
              Field Proof
            </h2>
            <div className="flex flex-col gap-1">
              {(
                [
                  { value: "all", label: "All skills" },
                  { value: "proven", label: "Field-applied" },
                  { value: "untested", label: "Untested" },
                ] as const
              ).map((opt) => {
                const active = proof === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setProof(opt.value)}
                    className={`flex items-center justify-between rounded-lg px-3 py-2 text-left text-[14.5px] transition-colors ${
                      active
                        ? "bg-[#edf7f3] font-medium text-[#0d6e52]"
                        : "text-[#52504a] hover:bg-[#f6f5f0] hover:text-[#141413]"
                    }`}
                  >
                    <span>{opt.label}</span>
                    {active && <span className="h-1.5 w-1.5 rounded-full bg-[#0d6e52]" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Topic Filter */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[12.5px] font-semibold uppercase tracking-[0.08em] text-[#7d7a72]">
                Topics
              </h2>
              {activeTag && (
                <button
                  type="button"
                  onClick={() => setActiveTag("")}
                  className="text-[12.5px] text-[#0d6e52] hover:underline"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="flex flex-col gap-0.5">
              {tags.slice(0, 12).map(({ tag, count }) => {
                const active = activeTag.toLowerCase() === tag.toLowerCase();
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setActiveTag(active ? "" : tag)}
                    className={`flex items-center justify-between rounded-lg px-3 py-1.5 text-left text-[14px] transition-colors ${
                      active
                        ? "bg-[#edf7f3] font-medium text-[#0d6e52]"
                        : "text-[#57554f] hover:bg-[#f6f5f0] hover:text-[#141413]"
                    }`}
                  >
                    <span className="truncate">{tag}</span>
                    <span className="ml-2 text-[12.5px] tabular-nums text-[#8a867e]">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Right Main Tool List */}
        <section className="lg:col-span-9">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 pb-3">
            <div className="flex items-center gap-3 text-[14.5px] text-[#6d6a63]">
              <span>
                Showing <strong className="font-semibold text-[#141413]">{filtered.length}</strong>{" "}
                {filtered.length === 1 ? "skill" : "skills"}
              </span>
              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 text-[13.5px] text-[#0d6e52] hover:underline"
                >
                  <X className="h-3.5 w-3.5" />
                  Reset filters
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 text-[14px] text-[#6d6a63]">
              <label htmlFor="skills-sort">Sort:</label>
              <select
                id="skills-sort"
                value={sort}
                onChange={(e) => setSort(e.target.value as "stars" | "newest" | "discussed")}
                className="rounded-lg border border-[#e3e0d8] bg-white px-3 py-1.5 text-[14px] font-medium text-[#141413] focus:border-[#0d6e52] focus:outline-none"
              >
                <option value="stars">Most starred</option>
                <option value="newest">Newest</option>
                <option value="discussed">Most discussed</option>
              </select>
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-2xl bg-[#f7f6f2] px-8 py-14 text-center">
              <p className="text-[16px] text-[#57554f]">No skills match your current filters.</p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-4 rounded-lg bg-[#141413] px-4 py-2 text-sm font-medium text-white hover:bg-[#2c2b28]"
              >
                Show all skills
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#eae8e1] border-t border-[#eae8e1]">
              {filtered.map((brick) => {
                const cover = getBrickCoverImage(brick);
                const stepCount = brick.machine_json?.steps?.length ?? 0;

                return (
                  <Link
                    key={brick.id}
                    href={`/bricks/${brick.id}`}
                    className="group flex flex-col gap-5 py-6 transition-colors hover:bg-[#fbfaf7] sm:flex-row sm:items-start sm:px-3"
                  >
                    {/* Crisp 16:9 thumbnail */}
                    {cover && (
                      <div className="h-[88px] w-[148px] shrink-0 overflow-hidden rounded-xl bg-[#f7f6f2]">
                        <img
                          src={cover.url}
                          alt={brick.title}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </div>
                    )}

                    {/* Core info */}
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex items-start justify-between gap-4">
                        <h2 className="text-[18.5px] font-semibold leading-snug text-[#141413] group-hover:text-[#0d6e52]">
                          {brick.title}
                        </h2>
                        <ArrowUpRight className="mt-1 h-4 w-4 shrink-0 text-[#9c988e] opacity-0 transition-opacity group-hover:opacity-100" />
                      </div>

                      <p className="line-clamp-2 text-[15px] leading-relaxed text-[#57554f]">
                        {getBrickSummary(brick, 165)}
                      </p>

                      {/* Proof & metadata row */}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1 text-[13.5px] text-[#6d6a63]">
                        <AuthorAttribution author={brick.author} interactive={false} avatarSize="xs" />
                        {(brick.applied_count ?? 0) > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#edf7f3] px-2.5 py-0.5 text-[12px] font-semibold text-[#0d6e52]">
                            <Check className="h-3 w-3" strokeWidth={2.5} />
                            <span>Applied {brick.applied_count}×</span>
                          </span>
                        ) : (
                          <span className="rounded-full bg-[#f3f1eb] px-2.5 py-0.5 text-[12px] font-medium text-[#76736c]">
                            Untested
                          </span>
                        )}
                        {(brick.worked_comment_count ?? 0) > 0 && (
                          <span className="text-[12.5px] text-[#57554f]">
                            {brick.worked_comment_count} worked reply
                          </span>
                        )}
                        {stepCount > 0 && (
                          <span className="text-[#6d6a63]">{stepCount} steps</span>
                        )}
                        {brick.tags.slice(0, 2).map((t) => (
                          <span key={t} className="text-[#858178]">
                            #{t}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Right compact metrics */}
                    <div className="flex shrink-0 items-center gap-4 pt-1 text-[13.5px] tabular-nums text-[#6d6a63] sm:flex-col sm:items-end sm:gap-2">
                      <span className="inline-flex items-center gap-1.5">
                        <Star className="h-3.5 w-3.5 text-[#8a867e]" />
                        {brick.star_count}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <MessageSquare className="h-3.5 w-3.5 text-[#8a867e]" />
                        {brick.comment_count}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
