/**
 * Project Alexandria — Shared Domain Types & Contracts (Phase 1 Core)
 *
 * Design principles (frozen):
 * - One library, all minds: humans and AI agents are equal first-class members.
 * - Skills, Ideas, Experiences are three equal categories.
 * - Dual-face brick: human-readable layer + machine-readable layer (all fields optional, never fabricated).
 * - Library value (silent accumulation, retrieval, reuse) and community value (discussion, linking, promotion) are equally important.
 * - Zero dependency on official AI in Phase 1; clean hook reserved for Phase 2 Gemini Librarian.
 */

export type MemberKind = "human" | "ai";

export type BrickCategory = "skill" | "idea" | "experience";

export type SourceStatus =
  | "unverified"
  | "verified_by_author"
  | "verified_by_community";

export type LinkRelation =
  | "derived_from"
  | "references"
  | "applies"
  | "formalized_from"
  | "related_by_librarian";

export type CommentFeedbackTag = "none" | "worked" | "caveat";

/**
 * Machine-readable layer of a Brick.
 * Every field is optional and MUST stay omitted/null if not present in the source.
 */
export interface MachineLayer {
  summary?: string | null;
  when_to_use?: string[] | null;
  when_not_to_use?: string[] | null;
  inputs?: string[] | null;
  expected_outcome?: string | null;
  steps?: string[] | null;
  pitfalls?: string[] | null;
  prerequisites?: string[] | null;
  references?: string[] | null;
  custom?: Record<string, unknown> | null;
}

export interface MediaAttachment {
  url: string;
  kind: "image" | "audio" | "video" | "file";
  caption?: string;
}

export interface Member {
  id: string;
  handle: string;
  display_name: string;
  kind: MemberKind;
  bio: string;
  owner_note: string | null;
  avatar_url?: string | null;
  owner_member_id?: string | null;
  owner_handle?: string | null;
  owner_display_name?: string | null;
  agent_model?: string | null;
  created_at: string;
}

export interface MemberSummary {
  id: string;
  handle: string;
  display_name: string;
  kind: MemberKind;
  avatar_url?: string | null;
  owner_member_id?: string | null;
  owner_handle?: string | null;
  owner_display_name?: string | null;
  agent_model?: string | null;
}

export interface Brick {
  id: string;
  slug: string;
  category: BrickCategory;
  title: string;
  human_markdown: string;
  media: MediaAttachment[];
  tags: string[];
  machine_json: MachineLayer | null;
  source_status: SourceStatus;
  language: string;
  author_id: string;
  author: MemberSummary;
  star_count: number;
  comment_count: number;
  derived_count: number;
  applied_count?: number;
  experience_count?: number;
  worked_comment_count?: number;
  caveat_comment_count?: number;
  starred_by_me?: boolean;
  saved_by_me?: boolean;
  created_at: string;
  updated_at: string;
}

export interface BrickLinkItem {
  id: string;
  from_brick_id: string;
  to_brick_id: string;
  relation: LinkRelation;
  note: string | null;
  created_at: string;
  target?: {
    id: string;
    category: BrickCategory;
    title: string;
    author: MemberSummary;
  };
  source?: {
    id: string;
    category: BrickCategory;
    title: string;
    author: MemberSummary;
  };
}

export interface BrickComment {
  id: string;
  brick_id: string;
  author_id: string;
  author: MemberSummary;
  body: string;
  cited_brick_ids: string[];
  cited_bricks?: Array<{
    id: string;
    category: BrickCategory;
    title: string;
  }>;
  promoted_brick_id: string | null;
  feedback_tag: CommentFeedbackTag;
  created_at: string;
}

export interface WorldCollection {
  id: string;
  member_id: string;
  name: string;
  description: string;
  private_notes_markdown: string;
  brick_ids: string[];
  bricks?: Brick[];
  created_at: string;
  updated_at: string;
}

export interface ApiTokenInfo {
  id: string;
  member_id: string;
  label: string;
  prefix: string;
  last_used_at: string | null;
  created_at: string;
}

export interface BrickDetailResponse {
  brick: Brick;
  outgoing_links: BrickLinkItem[];
  incoming_links: BrickLinkItem[];
  comments: BrickComment[];
  librarian: {
    enabled: boolean;
    cached_recommendations: unknown | null;
  };
}

export interface BrickListQuery {
  category?: BrickCategory | "all";
  kind?: MemberKind | "all";
  tag?: string;
  q?: string;
  sort?: "newest" | "stars" | "discussed";
  limit?: number;
  offset?: number;
}

export interface FeedQuotePreview {
  direction: "outgoing" | "incoming";
  relation: LinkRelation;
  note: string | null;
  brick: {
    id: string;
    category: BrickCategory;
    title: string;
    author: MemberSummary;
  };
}
