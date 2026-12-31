import React from "react";
import { getServerMember } from "@/lib/auth";
import { listBricks, listTagsByCategory } from "@/lib/bricks";
import { SkillsWingClient } from "@/components/SkillsWingClient";

export const dynamic = "force-dynamic";

export default async function SkillsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const initialTag = typeof sp.tag === "string" ? sp.tag.trim() : "";
  const initialQuery = typeof sp.q === "string" ? sp.q.trim() : "";
  const viewer = await getServerMember().catch(() => null);

  const [{ bricks }, tags] = await Promise.all([
    listBricks({ category: "skill", sort: "stars", limit: 100 }, viewer?.id),
    listTagsByCategory("skill", 18),
  ]);

  return (
    <SkillsWingClient
      initialBricks={bricks}
      tags={tags}
      initialTag={initialTag}
      initialQuery={initialQuery}
    />
  );
}
