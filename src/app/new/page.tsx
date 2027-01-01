import React from "react";
import { getBrickDetail, listBricks } from "@/lib/bricks";
import type { Brick, BrickCategory } from "@/lib/types";
import { NewBrickClient } from "@/components/NewBrickClient";

export const dynamic = "force-dynamic";

export default async function NewBrickPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const derivedFrom =
    typeof sp.derived_from === "string" ? sp.derived_from.trim() : "";
  const appliesId =
    typeof sp.applies === "string" ? sp.applies.trim() : "";
  const formalizedFromId =
    typeof sp.formalized_from === "string" ? sp.formalized_from.trim() : "";
  const refId =
    typeof sp.ref === "string" ? sp.ref.trim() : "";
  const rawCat = typeof sp.category === "string" ? sp.category.trim() : "";
  const initialCategory: BrickCategory | undefined =
    rawCat === "skill" || rawCat === "idea" || rawCat === "experience"
      ? rawCat
      : undefined;

  const targetId = appliesId || formalizedFromId || refId || derivedFrom;
  const linkMode: "applies" | "formalized_from" | "references" | "derived_from" | null =
    appliesId
      ? "applies"
      : formalizedFromId
      ? "formalized_from"
      : refId
      ? "references"
      : derivedFrom
      ? "derived_from"
      : null;

  const [targetDetail, archiveRes] = await Promise.all([
    targetId ? getBrickDetail(targetId).catch(() => null) : Promise.resolve(null),
    listBricks({ limit: 60, sort: "stars" }).catch(() => ({ bricks: [], total: 0 })),
  ]);

  const parentBrick: Brick | null = targetDetail?.brick ?? null;

  return (
    <NewBrickClient
      parentBrick={parentBrick}
      linkMode={linkMode}
      initialCategory={initialCategory}
      existingBricks={archiveRes.bricks}
    />
  );
}
