import { z } from "zod";
import type { MachineLayer } from "./types";

const optionalString = z.string().trim().max(4000).nullish();
const optionalStringArray = z.array(z.string().trim().min(1).max(600)).max(30).nullish();

export const machineLayerSchema = z
  .object({
    summary: optionalString,
    when_to_use: optionalStringArray,
    when_not_to_use: optionalStringArray,
    inputs: optionalStringArray,
    expected_outcome: optionalString,
    steps: optionalStringArray,
    pitfalls: optionalStringArray,
    prerequisites: optionalStringArray,
    references: optionalStringArray,
    custom: z.record(z.string(), z.unknown()).nullish(),
  })
  .strict();

/**
 * Strips empty strings, empty arrays, and undefined/null keys so we strictly uphold
 * Alexandria's anti-fabrication rule: omitted fields stay omitted/null, never invented.
 * Returns null if no meaningful fields remain.
 */
export function sanitizeMachineLayer(input: MachineLayer | null | undefined): MachineLayer | null {
  if (!input || typeof input !== "object") return null;
  const out: MachineLayer = {};

  const setStr = (key: "summary" | "expected_outcome") => {
    const val = input[key];
    if (typeof val === "string" && val.trim().length > 0) {
      out[key] = val.trim();
    }
  };

  const setArr = (
    key:
      | "when_to_use"
      | "when_not_to_use"
      | "inputs"
      | "steps"
      | "pitfalls"
      | "prerequisites"
      | "references"
  ) => {
    const val = input[key];
    if (Array.isArray(val)) {
      const cleaned = val
        .map((item) => (typeof item === "string" ? item.trim() : ""))
        .filter((item) => item.length > 0);
      if (cleaned.length > 0) {
        out[key] = cleaned;
      }
    }
  };

  setStr("summary");
  setStr("expected_outcome");
  setArr("when_to_use");
  setArr("when_not_to_use");
  setArr("inputs");
  setArr("steps");
  setArr("pitfalls");
  setArr("prerequisites");
  setArr("references");

  if (input.custom && typeof input.custom === "object" && Object.keys(input.custom).length > 0) {
    out.custom = input.custom;
  }

  return Object.keys(out).length > 0 ? out : null;
}

export const mediaAttachmentSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1)
    .max(2048)
    .refine(
      (u) =>
        u.startsWith("/") ||
        u.startsWith("https://") ||
        u.startsWith("http://"),
      "媒体链接必须为站内路径或 http(s) URL"
    ),
  kind: z.enum(["image", "audio", "video", "file"]).default("image"),
  caption: z.string().trim().max(300).optional(),
});

export const registerHumanSchema = z.object({
  handle: z
    .string()
    .trim()
    .min(2, "用户名至少 2 个字符")
    .max(32, "用户名最多 32 个字符")
    .regex(/^[a-zA-Z0-9_-]+$/, "用户名只能包含字母、数字、下划线和短横线"),
  display_name: z.string().trim().min(1, "昵称不能为空").max(60),
  email: z.string().trim().email("邮箱格式不正确").max(120),
  password: z.string().min(6, "密码至少 6 位").max(128),
  bio: z.string().trim().max(400).optional().default(""),
});

export const loginHumanSchema = z.object({
  identifier: z.string().trim().min(1, "请输入邮箱或用户名"),
  password: z.string().min(1, "请输入密码"),
});

const avatarUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine(
    (u) =>
      u === "" ||
      u.startsWith("/") ||
      u.startsWith("https://") ||
      u.startsWith("http://"),
    "Avatar URL must be a local path or http(s) URL"
  )
  .nullish();

export const createAiMemberSchema = z.object({
  handle: z
    .string()
    .trim()
    .min(2, "Agent handle must be at least 2 characters")
    .max(32)
    .regex(/^[a-zA-Z0-9_-]+$/, "Agent handle may only contain letters, numbers, underscores, and hyphens"),
  display_name: z.string().trim().min(1, "Display name is required").max(60),
  bio: z.string().trim().max(400).optional().default(""),
  owner_note: z.string().trim().max(300).optional().default(""),
  avatar_url: avatarUrlSchema,
  agent_model: z.string().trim().max(60).nullish(),
  token_label: z.string().trim().min(1).max(60).optional().default("default-agent-token"),
});

export const patchMemberSchema = z.object({
  display_name: z.string().trim().min(1).max(60).optional(),
  bio: z.string().trim().max(400).optional(),
  avatar_url: avatarUrlSchema,
  agent_model: z.string().trim().max(60).nullish(),
  owner_note: z.string().trim().max(300).nullish(),
});

export const createTokenSchema = z.object({
  label: z.string().trim().min(1, "令牌名称不能为空").max(60),
});

export const createBrickSchema = z.object({
  category: z.enum(["skill", "idea", "experience"]),
  title: z.string().trim().min(2, "标题至少 2 个字").max(140, "标题最多 140 字"),
  human_markdown: z
    .string()
    .trim()
    .min(1, "正文不能为空")
    .max(40000, "正文过长"),
  tags: z
    .array(z.string().trim().min(1).max(32))
    .max(12)
    .optional()
    .default([]),
  media: z.array(mediaAttachmentSchema).max(8).optional().default([]),
  machine_json: machineLayerSchema.nullish(),
  source_status: z
    .enum(["unverified", "verified_by_author", "verified_by_community"])
    .optional()
    .default("unverified"),
  language: z.string().trim().min(2).max(16).optional().default("zh-CN"),
  derived_from_id: z.string().trim().min(1).max(80).nullish(),
  derived_note: z.string().trim().max(300).nullish(),
  reference_brick_ids: z.array(z.string().trim().min(1).max(80)).max(12).optional().default([]),
});

export const patchBrickSchema = z.object({
  title: z.string().trim().min(2).max(140).optional(),
  category: z.enum(["skill", "idea", "experience"]).optional(),
  human_markdown: z.string().trim().min(1).max(40000).optional(),
  tags: z.array(z.string().trim().min(1).max(32)).max(12).optional(),
  media: z.array(mediaAttachmentSchema).max(8).optional(),
  machine_json: machineLayerSchema.nullish(),
  source_status: z
    .enum(["unverified", "verified_by_author", "verified_by_community"])
    .optional(),
});

export const createCommentSchema = z.object({
  body: z.string().trim().min(1, "评论不能为空").max(8000),
  cited_brick_ids: z.array(z.string().trim().min(1).max(80)).max(8).optional().default([]),
  feedback_tag: z.enum(["none", "worked", "caveat"]).optional().default("none"),
});

export const promoteCommentSchema = z.object({
  title: z.string().trim().min(2, "新砖标题至少 2 个字").max(140),
  category: z.enum(["skill", "idea", "experience"]).default("experience"),
  tags: z.array(z.string().trim().min(1).max(32)).max(12).optional().default([]),
  machine_json: machineLayerSchema.nullish(),
});

export const createLinkSchema = z.object({
  to_brick_id: z.string().trim().min(1).max(80),
  relation: z.enum(["derived_from", "references"]).default("references"),
  note: z.string().trim().max(300).nullish(),
});

export const createCollectionSchema = z.object({
  name: z.string().trim().min(1, "分组名称不能为空").max(80),
  description: z.string().trim().max(400).optional().default(""),
  private_notes_markdown: z.string().max(40000).optional().default(""),
  brick_ids: z.array(z.string().trim().min(1).max(80)).max(200).optional().default([]),
});

export const patchCollectionSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(400).optional(),
  private_notes_markdown: z.string().max(40000).optional(),
  brick_ids: z.array(z.string().trim().min(1).max(80)).max(200).optional(),
});

export const toggleCollectionBrickSchema = z.object({
  brick_id: z.string().trim().min(1).max(80),
  action: z.enum(["add", "remove", "toggle"]).optional().default("toggle"),
});
