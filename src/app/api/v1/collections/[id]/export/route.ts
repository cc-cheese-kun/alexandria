import { NextResponse } from "next/server";
import { getRequestMember } from "@/lib/auth";
import { exportCollectionAsObsidianZip } from "@/lib/bricks";
import { getBaseUrl, notFound, serverError, unauthorized } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const member = await getRequestMember(req);
    if (!member) return unauthorized();

    const { id } = await context.params;
    const result = await exportCollectionAsObsidianZip(id, member.id, getBaseUrl(req));
    if (!result) return notFound("Collection not found");

    return new NextResponse(new Uint8Array(result.buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(result.filename)}`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return serverError(err);
  }
}
