import { getRequestMember } from "@/lib/auth";
import { createCollection, listCollections } from "@/lib/bricks";
import { badRequest, created, ok, serverError, unauthorized } from "@/lib/http";
import { createCollectionSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const member = await getRequestMember(req);
    if (!member) return unauthorized();

    const collections = await listCollections(member.id);
    return ok({ collections });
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

    const parsed = createCollectionSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? "Invalid collection parameters", parsed.error.flatten());
    }

    const collection = await createCollection(member.id, parsed.data);
    return created({ collection });
  } catch (err) {
    return serverError(err);
  }
}
