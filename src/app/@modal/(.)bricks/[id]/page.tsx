import React from "react";
import { notFound } from "next/navigation";
import { getServerMember } from "@/lib/auth";
import { getBrickDetail } from "@/lib/bricks";
import { BrickPeekDrawer } from "@/components/BrickPeekDrawer";
import { BrickDetailClient } from "@/components/BrickDetailClient";

export const dynamic = "force-dynamic";

export default async function BrickPeekModalPage({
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

  return (
    <BrickPeekDrawer brickId={detail.brick.id} title={detail.brick.title}>
      <BrickDetailClient initialData={detail} inDrawer />
    </BrickPeekDrawer>
  );
}
