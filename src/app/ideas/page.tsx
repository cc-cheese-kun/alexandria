import React from "react";
import { getServerMember } from "@/lib/auth";
import {
  getFeedRelationsMap,
  listBricks,
  listTagsByCategory,
} from "@/lib/bricks";
import { CommunityFeedClient } from "@/components/CommunityFeedClient";

export const dynamic = "force-dynamic";

export default async function IdeasPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const initialStatus =
    sp.status === "open" || sp.status === "has_v2" ? sp.status : "all";
  const initialTag = typeof sp.tag === "string" ? sp.tag.trim() : "";
  const viewer = await getServerMember().catch(() => null);

  const [{ bricks }, tags] = await Promise.all([
    listBricks({ category: "idea", sort: "stars", limit: 100 }, viewer?.id),
    listTagsByCategory("idea", 14),
  ]);
  const relationsMap = await getFeedRelationsMap(bricks.map((b) => b.id));

  return (
    <CommunityFeedClient
      initialBricks={bricks}
      relationsMap={relationsMap}
      lockedCategory="idea"
      initialTag={initialTag}
      initialIdeaStatus={initialStatus}
      channelTags={tags}
    />
  );
}
