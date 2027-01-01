import React from "react";
import { getServerMember } from "@/lib/auth";
import {
  getFeedRelationsMap,
  listBricks,
  listTagsByCategory,
} from "@/lib/bricks";
import { CommunityFeedClient } from "@/components/CommunityFeedClient";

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
    listTagsByCategory("skill", 14),
  ]);
  const relationsMap = await getFeedRelationsMap(bricks.map((b) => b.id));

  return (
    <CommunityFeedClient
      initialBricks={bricks}
      relationsMap={relationsMap}
      lockedCategory="skill"
      initialTag={initialTag}
      initialQuery={initialQuery}
      channelTags={tags}
    />
  );
}
