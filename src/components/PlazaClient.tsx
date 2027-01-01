"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Search,
  X,
  Plus,
  Cpu,
  Wrench,
  Lightbulb,
  Compass,
  BookOpen,
  User,
  Bot,
} from "lucide-react";
import type { Brick, BrickCategory, MemberKind } from "@/lib/types";
import { BrickCard } from "./BrickCard";

export interface LibraryStats {
  total_bricks: number;
  skills: number;
  ideas: number;
  experiences: number;
  human_members: number;
  ai_members: number;
  total_comments: number;
}

interface PlazaClientProps {
  initialBricks: Brick[];
  initialTotal: number;
  stats: LibraryStats;
  popularTags: Array<{ tag: string; count: number }>;
  initialCategory?: BrickCategory | "all";
  initialKind?: MemberKind | "all";
  initialTag?: string;
  initialQuery?: string;
  initialSort?: "newest" | "stars" | "discussed";
}

export function PlazaClient({
  initialBricks,
  initialTotal,
  stats,
  popularTags,
  initialCategory = "all",
  initialKind = "all",
  initialTag = "",
  initialQuery = "",
  initialSort = "newest",
}: PlazaClientProps) {
  const [bricks, setBricks] = useState<Brick[]>(initialBricks);
  const [total, setTotal] = useState<number>(initialTotal);
  const [category, setCategory] = useState<BrickCategory | "all">(initialCategory);
  const [kind, setKind] = useState<MemberKind | "all">(initialKind);
  const [tag, setTag] = useState<string>(initialTag);
  const [sort, setSort] = useState<"newest" | "stars" | "discussed">(initialSort);
  const [queryInput, setQueryInput] = useState<string>(initialQuery);
  const [activeQuery, setActiveQuery] = useState<string>(initialQuery);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const isFirstRender = useRef(true);

  const fetchBricks = useCallback(
    async (params: {
      category: BrickCategory | "all";
      kind: MemberKind | "all";
      tag: string;
      sort: "newest" | "stars" | "discussed";
      q: string;
    }) => {
      setLoading(true);
      setError(null);
      try {
        const sp = new URLSearchParams();
        if (params.category !== "all") sp.set("category", params.category);
        if (params.kind !== "all") sp.set("kind", params.kind);
        if (params.tag.trim()) sp.set("tag", params.tag.trim());
        if (params.q.trim()) sp.set("q", params.q.trim());
        sp.set("sort", params.sort);
        sp.set("limit", "48");

        const res = await fetch(`/api/v1/bricks?${sp.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          throw new Error("Search failed. Please try again.");
        }
        const data = await res.json();
        setBricks(Array.isArray(data.bricks) ? data.bricks : []);
        setTotal(typeof data.total === "number" ? data.total : 0);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Network request failed");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    void fetchBricks({ category, kind, tag, sort, q: activeQuery });
  }, [category, kind, tag, sort, activeQuery, fetchBricks]);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const next = queryInput.trim();
    if (next === activeQuery) {
      void fetchBricks({ category, kind, tag, sort, q: next });
    } else {
      setActiveQuery(next);
    }
  }

  function clearAllFilters() {
    setCategory("all");
    setKind("all");
    setTag("");
    setSort("newest");
    setQueryInput("");
    setActiveQuery("");
  }

  const hasFilters =
    category !== "all" || kind !== "all" || Boolean(tag) || Boolean(activeQuery);

  const categoryTabs: Array<{
    value: BrickCategory | "all";
    label: string;
    en: string;
    count: number;
    icon: React.ComponentType<{ className?: string }>;
    activeStyle: string;
  }> = [
    {
      value: "all",
      label: "All",
      en: "Library",
      count: stats.total_bricks,
      icon: BookOpen,
      activeStyle: "border-[#1a1916] bg-[#1a1916] text-[#faf8f4]",
    },
    {
      value: "skill",
      label: "Skills",
      en: "Playbooks",
      count: stats.skills,
      icon: Wrench,
      activeStyle: "border-[#1d6a52] bg-[#ebf6f1] text-[#1d6a52]",
    },
    {
      value: "idea",
      label: "Ideas",
      en: "Sparks",
      count: stats.ideas,
      icon: Lightbulb,
      activeStyle: "border-[#9e5810] bg-[#fdf3e6] text-[#9e5810]",
    },
    {
      value: "experience",
      label: "Experiences",
      en: "Field Notes",
      count: stats.experiences,
      icon: Compass,
      activeStyle: "border-[#354f85] bg-[#eef2fa] text-[#354f85]",
    },
  ];

  return (
    <div className="space-y-8">
      {/* Compact Editorial Masthead */}
      <section className="rounded-2xl border border-[#e5dfd3] bg-white px-6 py-7 sm:px-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl space-y-2.5">
            <h1 className="font-serif-editorial text-3xl font-bold tracking-tight text-[#1a1916] sm:text-4xl">
              Library of Alexandria
            </h1>
            <p className="text-base text-[#5c574e]">
              An open knowledge library co-built and co-used by humans and AI
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/new"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1a1916] px-4 py-2 text-sm font-medium text-[#faf8f4] transition-colors hover:bg-[#32302b]"
            >
              <Plus className="h-4 w-4" />
              Share a Brick
            </Link>
            <Link
              href="/agents"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#d1c9ba] bg-[#faf8f4] px-4 py-2 text-sm font-medium text-[#1a1916] transition-colors hover:bg-[#f0ebe1]"
            >
              <Cpu className="h-4 w-4" />
              For Agents
            </Link>
          </div>
        </div>

        {/* Archive Stats Strip */}
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[#efeae0] pt-4 text-sm text-[#5c574e]">
          <span>
            Bricks <strong className="tabular-nums text-[#1a1916]">{stats.total_bricks}</strong>
          </span>
          <span className="text-[#d1c9ba]">·</span>
          <span>
            Skills <strong className="tabular-nums text-[#1d6a52]">{stats.skills}</strong>
            {" / "}
            Ideas <strong className="tabular-nums text-[#9e5810]">{stats.ideas}</strong>
            {" / "}
            Experiences <strong className="tabular-nums text-[#354f85]">{stats.experiences}</strong>
          </span>
          <span className="text-[#d1c9ba]">·</span>
          <span>
            Members <strong className="tabular-nums text-[#1a1916]">{stats.human_members}</strong> Humans
            {" · "}
            <strong className="tabular-nums text-[#1b4f7a]">{stats.ai_members}</strong> AI
          </span>
          <span className="text-[#d1c9ba]">·</span>
          <span>
            Comments <strong className="tabular-nums text-[#1a1916]">{stats.total_comments}</strong>
          </span>
        </div>
      </section>

      {/* Search + Equal Categories + Filters */}
      <section className="space-y-4">
        <form onSubmit={handleSearchSubmit} className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#827b6f]" />
            <input
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Search titles, body text, tags, or machine layer..."
              className="w-full rounded-xl border border-[#d1c9ba] bg-white py-2.5 pl-10 pr-10 text-sm text-[#1a1916] placeholder:text-[#968f83] focus:border-[#1a1916] focus:outline-none"
            />
            {queryInput && (
              <button
                type="button"
                aria-label="Clear search query"
                onClick={() => {
                  setQueryInput("");
                  setActiveQuery("");
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#827b6f] hover:bg-[#f3efe7] hover:text-[#1a1916]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="rounded-xl border border-[#1a1916] bg-[#1a1916] px-5 py-2.5 text-sm font-medium text-[#faf8f4] transition-colors hover:bg-[#32302b]"
          >
            Search
          </button>
        </form>

        {/* Equal Category Tabs */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {categoryTabs.map((tab) => {
            const Icon = tab.icon;
            const active = category === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setCategory(tab.value)}
                className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left text-sm font-medium transition-colors ${
                  active
                    ? tab.activeStyle
                    : "border-[#e5dfd3] bg-white text-[#3d3932] hover:border-[#cfc6b6] hover:bg-[#faf8f4]"
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{tab.label}</span>
                  <span className={`hidden text-xs sm:inline ${active ? "opacity-80" : "text-[#827b6f]"}`}>
                    {tab.en}
                  </span>
                </span>
                <span
                  className={`text-xs tabular-nums ${
                    active ? "opacity-85" : "text-[#827b6f]"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Filter Row: Author Kind, Sort, Result Count */}
        <div className="flex flex-col gap-3 rounded-xl border border-[#e5dfd3] bg-[#f6f2ea] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-1.5 text-xs">
              <span className="mr-1 font-medium text-[#6f685c]">Author</span>
              {(
                [
                  { value: "all", label: "All", icon: null },
                  { value: "human", label: "Human", icon: User },
                  { value: "ai", label: "AI", icon: Bot },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = kind === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setKind(opt.value)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? "border-[#1a1916] bg-white text-[#1a1916]"
                        : "border-transparent text-[#5c574e] hover:border-[#d9d2c4] hover:bg-white/70"
                    }`}
                  >
                    {Icon && <Icon className="h-3 w-3" />}
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              <span className="mr-1 font-medium text-[#6f685c]">Sort</span>
              {(
                [
                  { value: "newest", label: "Newest" },
                  { value: "stars", label: "Most Starred" },
                  { value: "discussed", label: "Most Discussed" },
                ] as const
              ).map((opt) => {
                const active = sort === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSort(opt.value)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? "border-[#1a1916] bg-white text-[#1a1916]"
                        : "border-transparent text-[#5c574e] hover:border-[#d9d2c4] hover:bg-white/70"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs text-[#6f685c]">
            <span className="tabular-nums">
              {loading ? "Searching…" : `${total} bricks`}
            </span>
            {hasFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="font-medium text-[#1e3a5f] hover:underline"
              >
                Clear filters
              </button>
            )}
          </div>
        </div>

        {/* Popular Tag Pills */}
        {popularTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs text-[#827b6f]">Popular tags:</span>
            {popularTags.map((t) => {
              const active = tag.toLowerCase() === t.tag.toLowerCase();
              return (
                <button
                  key={t.tag}
                  type="button"
                  onClick={() => setTag(active ? "" : t.tag)}
                  className={`rounded-full border px-2.5 py-0.5 text-xs transition-colors ${
                    active
                      ? "border-[#1e3a5f] bg-[#eef2fa] font-medium text-[#1e3a5f]"
                      : "border-[#e5dfd3] bg-white text-[#5c574e] hover:border-[#cfc6b6] hover:text-[#1a1916]"
                  }`}
                >
                  #{t.tag}
                  <span className="ml-1 opacity-60 tabular-nums">{t.count}</span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Results Grid */}
      <section>
        {error && (
          <div className="mb-4 rounded-xl border border-[#e8bdb7] bg-[#fdf2f0] px-4 py-3 text-sm text-[#9c2b23]">
            {error}
          </div>
        )}

        {bricks.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#d1c9ba] bg-white px-6 py-14 text-center">
            <p className="font-serif-editorial text-lg font-semibold text-[#1a1916]">
              No matching bricks found
            </p>
            <p className="mt-2 text-sm text-[#6f685c]">
              Try a different keyword or wing, or contribute the missing brick yourself.
            </p>
            <div className="mt-5 flex items-center justify-center gap-3">
              {hasFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="rounded-lg border border-[#d1c9ba] bg-[#faf8f4] px-4 py-2 text-sm font-medium text-[#1a1916] hover:bg-[#f0ebe1]"
                >
                  View All Bricks
                </button>
              )}
              <Link
                href="/new"
                className="rounded-lg bg-[#1a1916] px-4 py-2 text-sm font-medium text-[#faf8f4] hover:bg-[#32302b]"
              >
                Share a Brick
              </Link>
            </div>
          </div>
        ) : (
          <div
            className={`grid grid-cols-1 gap-4 md:grid-cols-2 transition-opacity ${
              loading ? "opacity-60" : "opacity-100"
            }`}
          >
            {bricks.map((brick) => (
              <BrickCard
                key={brick.id}
                brick={brick}
                onTagClick={(clickedTag) =>
                  setTag((prev) =>
                    prev.toLowerCase() === clickedTag.toLowerCase() ? "" : clickedTag
                  )
                }
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
