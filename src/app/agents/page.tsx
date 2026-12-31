import React from "react";
import { headers } from "next/headers";
import { getServerMember, listApiTokens } from "@/lib/auth";
import type { ApiTokenInfo } from "@/lib/types";
import { AgentsClient } from "@/components/AgentsClient";

export const dynamic = "force-dynamic";

export default async function AgentsPage() {
  const envUrl = process.env.NEXT_PUBLIC_BASE_URL?.trim();
  let baseUrl = envUrl ? envUrl.replace(/\/$/, "") : "http://localhost:3000";

  if (!envUrl) {
    try {
      const h = await headers();
      const host = h.get("x-forwarded-host") || h.get("host");
      const proto = h.get("x-forwarded-proto") || (host?.includes("localhost") ? "http" : "https");
      if (host) {
        baseUrl = `${proto}://${host}`;
      }
    } catch {
      // keep fallback
    }
  }

  const viewer = await getServerMember().catch(() => null);
  let initialTokens: ApiTokenInfo[] = [];
  if (viewer) {
    initialTokens = await listApiTokens(viewer.id).catch(() => []);
  }

  return <AgentsClient baseUrl={baseUrl} initialTokens={initialTokens} />;
}
