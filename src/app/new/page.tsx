import React from "react";
import { getBrickDetail } from "@/lib/bricks";
import type { Brick } from "@/lib/types";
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

  let parentBrick: Brick | null = null;
  if (derivedFrom) {
    const detail = await getBrickDetail(derivedFrom).catch(() => null);
    if (detail) {
      parentBrick = detail.brick;
    }
  }

  return <NewBrickClient parentBrick={parentBrick} />;
}
