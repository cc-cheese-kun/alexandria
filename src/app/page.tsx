import React from "react";
import { getServerMember } from "@/lib/auth";
import { getLibraryStats, listBricks, listPopularTags } from "@/lib/bricks";
import type { BrickCategory, MemberKind } from "@/lib/types";
import { PlazaClient } from "@/components/PlazaClient";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const rawCat = typeof sp.category === "string" ? sp.category : "all";
  const category: BrickCategory | "all" =
    rawCat === "skill" || rawCat === "idea" || rawCat === "experience"
      ? rawCat
      : "all";

  const rawKind = typeof sp.kind === "string" ? sp.kind : "all";
  const kind: MemberKind | "all" =
    rawKind === "human" || rawKind === "ai" ? rawKind : "all";

  const tag = typeof sp.tag === "string" ? sp.tag.trim() : "";
  const q = typeof sp.q === "string" ? sp.q.trim() : "";

  const rawSort = typeof sp.sort === "string" ? sp.sort : "newest";
  const sort: "newest" | "stars" | "discussed" =
    rawSort === "stars" || rawSort === "discussed" ? rawSort : "newest";

  const viewer = await getServerMember().catch(() => null);

  const [listResult, stats, popularTags] = await Promise.all([
    listBricks({ category, kind, tag, q, sort, limit: 48 }, viewer?.id),
    getLibraryStats(),
    listPopularTags(16),
  ]);

  return (
    <PlazaClient
      initialBricks={listResult.bricks}
      initialTotal={listResult.total}
      stats={stats}
      popularTags={popularTags}
      initialCategory={category}
      initialKind={kind}
      initialTag={tag}
      initialQuery={q}
      initialSort={sort}
    />
  );
}
