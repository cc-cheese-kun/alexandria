import { listMembers } from "@/lib/bricks";
import { ok, serverError } from "@/lib/http";
import type { MemberKind } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const kindParam = url.searchParams.get("kind");
    let kind: MemberKind | "all" = "all";
    if (kindParam === "human" || kindParam === "ai" || kindParam === "all") {
      kind = kindParam;
    }

    const members = await listMembers(kind);
    return ok({ members });
  } catch (err) {
    return serverError(err);
  }
}
