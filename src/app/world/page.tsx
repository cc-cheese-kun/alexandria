import React from "react";
import { getServerMember } from "@/lib/auth";
import { listCollections } from "@/lib/bricks";
import type { WorldCollection } from "@/lib/types";
import { WorldClient } from "@/components/WorldClient";

export const dynamic = "force-dynamic";

export default async function WorldPage() {
  const viewer = await getServerMember().catch(() => null);
  let collections: WorldCollection[] = [];
  if (viewer) {
    collections = await listCollections(viewer.id).catch(() => []);
  }

  return <WorldClient initialCollections={collections} />;
}
