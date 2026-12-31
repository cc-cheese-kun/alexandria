import React from "react";
import { notFound } from "next/navigation";
import { getServerMember } from "@/lib/auth";
import { getBrickDetail } from "@/lib/bricks";
import { BrickDetailClient } from "@/components/BrickDetailClient";

export const dynamic = "force-dynamic";

export default async function BrickDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const viewer = await getServerMember().catch(() => null);
  const detail = await getBrickDetail(decodeURIComponent(id), viewer?.id);

  if (!detail) {
    notFound();
  }

  return <BrickDetailClient initialData={detail} />;
}
