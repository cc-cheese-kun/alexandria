import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { notFound, serverError } from "@/lib/http";

export const dynamic = "force-dynamic";

const SAFE_NAME_RE = /^[a-zA-Z0-9._-]+$/;

const EXT_CONTENT_TYPE: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

export async function GET(
  _req: Request,
  context: { params: Promise<{ name: string }> }
) {
  try {
    const { name } = await context.params;
    if (!name || !SAFE_NAME_RE.test(name) || name.includes("..")) {
      return notFound("Invalid file name");
    }

    const uploadDir = path.resolve(process.cwd(), "data", "uploads");
    const targetPath = path.resolve(uploadDir, name);
    if (!targetPath.startsWith(uploadDir + path.sep)) {
      return notFound("Invalid file path");
    }

    let data: Buffer;
    try {
      data = await fs.readFile(targetPath);
    } catch (err: unknown) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === "ENOENT") return notFound("File not found");
      throw err;
    }

    const ext = path.extname(name).toLowerCase();
    const contentType = EXT_CONTENT_TYPE[ext] ?? "application/octet-stream";

    return new NextResponse(new Uint8Array(data), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return serverError(err);
  }
}
