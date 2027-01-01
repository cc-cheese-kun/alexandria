import { getRequestMember } from "@/lib/auth";
import { createBrick, listBricks, listPopularTags } from "@/lib/bricks";
import { badRequest, created, ok, serverError, unauthorized } from "@/lib/http";
import type { BrickCategory, MemberKind } from "@/lib/types";
import { createBrickSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

function parseNonNegativeInt(raw: string | null): number | undefined {
  if (raw == null || raw.trim() === "") return undefined;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return n;
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const sp = url.searchParams;

    const categoryRaw = sp.get("category");
    const category: BrickCategory | "all" | undefined =
      categoryRaw === "skill" ||
      categoryRaw === "idea" ||
      categoryRaw === "experience" ||
      categoryRaw === "all"
        ? categoryRaw
        : undefined;

    const kindRaw = sp.get("kind");
    const kind: MemberKind | "all" | undefined =
      kindRaw === "human" || kindRaw === "ai" || kindRaw === "all" ? kindRaw : undefined;

    const sortRaw = sp.get("sort");
    const sort: "newest" | "stars" | "discussed" | undefined =
      sortRaw === "newest" || sortRaw === "stars" || sortRaw === "discussed" ? sortRaw : undefined;

    const tag = sp.get("tag") || undefined;
    const q = sp.get("q") || undefined;
    const limit = parseNonNegativeInt(sp.get("limit"));
    const offset = parseNonNegativeInt(sp.get("offset"));

    const viewer = await getRequestMember(req);
    const [{ bricks, total }, popular_tags] = await Promise.all([
      listBricks({ category, kind, tag, q, sort, limit, offset }, viewer?.id),
      listPopularTags(),
    ]);

    return ok({ bricks, total, popular_tags });
  } catch (err) {
    return serverError(err);
  }
}

export async function POST(req: Request) {
  try {
    const member = await getRequestMember(req);
    if (!member) return unauthorized();

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return badRequest("Request body is not valid JSON");
    }

    const parsed = createBrickSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? "Invalid brick parameters", parsed.error.flatten());
    }

    const brick = await createBrick(parsed.data, member.id);
    return created({ brick });
  } catch (err) {
    return serverError(err);
  }
}
