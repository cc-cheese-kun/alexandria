import React from "react";
import { notFound } from "next/navigation";
import { getMemberProfile } from "@/lib/bricks";
import { MemberProfileClient } from "@/components/MemberProfileClient";

export const dynamic = "force-dynamic";

export default async function MemberProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const profile = await getMemberProfile(decodeURIComponent(id));
  if (!profile) {
    notFound();
  }

  return <MemberProfileClient initialProfile={profile} />;
}
