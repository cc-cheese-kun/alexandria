import React from "react";
import { getServerMember } from "@/lib/auth";
import { listBricks, listDerivedChildrenMap } from "@/lib/bricks";
import { IdeasWingClient } from "@/components/IdeasWingClient";

export const dynamic = "force-dynamic";

export default async function IdeasPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const initialFilter =
    sp.status === "open" || sp.status === "has_v2" ? sp.status : "all";
  const initialTag = typeof sp.tag === "string" ? sp.tag.trim() : "";
  const viewer = await getServerMember().catch(() => null);

  const [{ bricks }, derivedMap] = await Promise.all([
    listBricks({ category: "idea", sort: "stars", limit: 100 }, viewer?.id),
    listDerivedChildrenMap(),
  ]);

  return (
    <IdeasWingClient
      initialBricks={bricks}
      derivedMap={derivedMap}
      initialFilter={initialFilter}
      initialTag={initialTag}
    />
  );
}
