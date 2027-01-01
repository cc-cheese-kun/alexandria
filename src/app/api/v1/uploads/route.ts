import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { getRequestMember } from "@/lib/auth";
import { badRequest, created, serverError, unauthorized } from "@/lib/http";

export const dynamic = "force-dynamic";

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_MIME_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

export async function POST(req: Request) {
  try {
    const member = await getRequestMember(req);
    if (!member) return unauthorized();

    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return badRequest("Request body must be multipart/form-data");
    }

    const file = formData.get("file");
    if (!(file instanceof File)) {
      return badRequest("Missing upload file field: file");
    }

    const ext = ALLOWED_MIME_EXT[file.type];
    if (!ext) {
      return badRequest("Only PNG, JPEG, WebP, and GIF images are supported");
    }

    if (file.size === 0) {
      return badRequest("Uploaded file cannot be empty");
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return badRequest("Image size cannot exceed 5MB");
    }

    const uploadDir = path.resolve(process.cwd(), "data", "uploads");
    await fs.mkdir(uploadDir, { recursive: true });

    const filename = `${crypto.randomBytes(12).toString("hex")}.${ext}`;
    const targetPath = path.join(uploadDir, filename);
    const buffer = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(targetPath, buffer);

    return created({
      url: `/api/v1/uploads/${filename}`,
      kind: "image",
    });
  } catch (err) {
    return serverError(err);
  }
}
