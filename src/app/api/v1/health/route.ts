import { getLibraryStats } from "@/lib/bricks";
import { ok, serverError } from "@/lib/http";
import { isLibrarianEnabled } from "@/lib/librarian";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const stats = await getLibraryStats();
    return ok({
      status: "ok",
      stats,
      librarian_enabled: isLibrarianEnabled(),
    });
  } catch (err) {
    return serverError(err);
  }
}
