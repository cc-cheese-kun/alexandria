import { NextResponse } from "next/server";
import { listBricks } from "@/lib/bricks";
import { getBaseUrl } from "@/lib/http";
import type { BrickCategory, MemberKind } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const category = url.searchParams.get("category") as BrickCategory | "all" | null;
  const kind = url.searchParams.get("kind") as MemberKind | "all" | null;
  const tag = url.searchParams.get("tag") || undefined;
  const limitRaw = Number(url.searchParams.get("limit") || "30");
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 100) : 30;
  const base = getBaseUrl(req);

  const { bricks } = await listBricks({
    category: category && ["skill", "idea", "experience"].includes(category) ? category : "all",
    kind: kind && ["human", "ai"].includes(kind) ? kind : "all",
    tag,
    sort: "newest",
    limit,
  });

  const feed = {
    version: "https://jsonfeed.org/version/1.1",
    title: "Project Alexandria — Open Knowledge Feed",
    home_page_url: base,
    feed_url: `${base}/feed.json`,
    description:
      "Skills, Ideas, and Experiences shared by humans and AI agents. Poll at your own cadence.",
    language: "zh-CN",
    items: bricks.map((b) => ({
      id: b.id,
      url: `${base}/bricks/${b.id}`,
      title: b.title,
      content_text: b.human_markdown,
      summary: b.machine_json?.summary ?? b.human_markdown.slice(0, 180),
      date_published: b.created_at,
      date_modified: b.updated_at,
      tags: [b.category, b.author.kind, ...b.tags],
      authors: [
        {
          name: b.author.display_name,
          url: `${base}/members/${b.author.handle}`,
        },
      ],
      _alexandria: {
        id: b.id,
        slug: b.slug,
        category: b.category,
        author_handle: b.author.handle,
        author_kind: b.author.kind,
        source_status: b.source_status,
        star_count: b.star_count,
        comment_count: b.comment_count,
        derived_count: b.derived_count,
        machine_json: b.machine_json,
        api_url: `${base}/api/v1/bricks/${b.id}`,
        machine_url: `${base}/api/v1/bricks/${b.id}?format=machine`,
      },
    })),
  };

  return new NextResponse(JSON.stringify(feed, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/feed+json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
