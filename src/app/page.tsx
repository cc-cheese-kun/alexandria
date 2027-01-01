import React from "react";
import { getServerMember } from "@/lib/auth";
import { getFeedRelationsMap, listBricks } from "@/lib/bricks";
import { CommunityFeedClient } from "@/components/CommunityFeedClient";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const initialQuery = typeof sp.q === "string" ? sp.q.trim() : "";
  const initialTag = typeof sp.tag === "string" ? sp.tag.trim() : "";
  const viewer = await getServerMember().catch(() => null);

  const { bricks } = await listBricks({ limit: 100, sort: "newest" }, viewer?.id);
  const relationsMap = await getFeedRelationsMap(bricks.map((b) => b.id));

  return (
    <CommunityFeedClient
      initialBricks={bricks}
      relationsMap={relationsMap}
      initialQuery={initialQuery}
      initialTag={initialTag}
    />
  );
}
