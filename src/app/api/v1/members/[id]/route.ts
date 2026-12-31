import { getMemberProfile } from "@/lib/bricks";
import { notFound, ok, serverError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const profile = await getMemberProfile(id);
    if (!profile) return notFound("未找到该成员");

    return ok(profile);
  } catch (err) {
    return serverError(err);
  }
}
