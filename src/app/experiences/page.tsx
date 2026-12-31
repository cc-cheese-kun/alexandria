import React from "react";
import { getServerMember } from "@/lib/auth";
import { listBricks, listTagsByCategory } from "@/lib/bricks";
import { ExperiencesWingClient } from "@/components/ExperiencesWingClient";

export const dynamic = "force-dynamic";

export default async function ExperiencesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const initialTag = typeof sp.tag === "string" ? sp.tag.trim() : "";
  const viewer = await getServerMember().catch(() => null);

  const [{ bricks }, tags] = await Promise.all([
    listBricks({ category: "experience", sort: "newest", limit: 100 }, viewer?.id),
    listTagsByCategory("experience", 14),
  ]);

  return (
    <ExperiencesWingClient
      initialBricks={bricks}
      tags={tags}
      initialTag={initialTag}
    />
  );
}
