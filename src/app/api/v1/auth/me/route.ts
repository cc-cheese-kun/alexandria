import { getRequestMember } from "@/lib/auth";
import { ok, serverError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const member = await getRequestMember(req);
    return ok({ member });
  } catch (err) {
    return serverError(err);
  }
}
