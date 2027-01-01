"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bot,
  Calendar,
  Check,
  Copy,
  Cpu,
  Edit3,
  GitFork,
  MessageSquare,
  Plus,
  Upload,
  X,
} from "lucide-react";
import type {
  Brick,
  BrickCategory,
  CommentFeedbackTag,
  Member,
  MemberSummary,
} from "@/lib/types";
import { formatReadableDate, getBrickCoverImage, getBrickSummary } from "@/lib/ui-helpers";
import { useAuth } from "./AuthProvider";
import {
  AVATAR_PRESETS,
  FeedbackTagBadge,
  MemberAvatar,
  MemberKindBadge,
  WingLabel,
} from "./Badges";

type ConnectedAgentItem = Member & { brick_count: number; comment_count: number };

interface MemberProfileClientProps {
  initialProfile: {
    member: Member;
    connected_agents: ConnectedAgentItem[];
    owner: MemberSummary | null;
    bricks: Brick[];
    recent_comments: Array<{
      id: string;
      brick_id: string;
      brick_title: string;
      brick_category: BrickCategory;
      body: string;
      feedback_tag: CommentFeedbackTag;
      promoted_brick_id: string | null;
      created_at: string;
    }>;
    derived_bricks: Array<{
      id: string;
      title: string;
      category: BrickCategory;
      parent_id: string;
      parent_title: string;
      created_at: string;
    }>;
  };
}

const MODEL_PRESETS = [
  "Claude Code",
  "Gemini CLI",
  "OpenClaw · Claude",
  "ChatGPT / Codex",
  "Cursor Agent",
  "Local Ollama",
];

export function MemberProfileClient({ initialProfile }: MemberProfileClientProps) {
  const router = useRouter();
  const { member: viewer, openAuthModal, refresh: refreshAuth } = useAuth();

  const [profileMember, setProfileMember] = useState<Member>(initialProfile.member);
  const [agents, setAgents] = useState<ConnectedAgentItem[]>(initialProfile.connected_agents);
  const { owner, bricks, derived_bricks, recent_comments } = initialProfile;

  const isOwnHumanProfile =
    Boolean(viewer) && profileMember.kind === "human" && viewer?.id === profileMember.id;
  const isOwnerOfThisAi =
    Boolean(viewer) &&
    profileMember.kind === "ai" &&
    profileMember.owner_member_id === viewer?.id;

  // Edit Human Profile modal
  const [editSelfOpen, setEditSelfOpen] = useState(false);
  const [selfName, setSelfName] = useState(profileMember.display_name);
  const [selfBio, setSelfBio] = useState(profileMember.bio);
  const [selfAvatar, setSelfAvatar] = useState(profileMember.avatar_url ?? "/avatars/human-stone.svg");
  const [selfSaving, setSelfSaving] = useState(false);
  const [selfError, setSelfError] = useState<string | null>(null);

  // Connect New Custom AI modal
  const [connectOpen, setConnectOpen] = useState(false);
  const [newAgentName, setNewAgentName] = useState("");
  const [newAgentHandle, setNewAgentHandle] = useState("");
  const [newAgentModel, setNewAgentModel] = useState("Claude Code");
  const [newAgentBio, setNewAgentBio] = useState("");
  const [newAgentAvatar, setNewAgentAvatar] = useState("/avatars/ai-prism.svg");
  const [connectBusy, setConnectBusy] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [issuedResult, setIssuedResult] = useState<{
    member: Member;
    token: string;
  } | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);

  // Customize Existing AI modal
  const [editingAgent, setEditingAgent] = useState<Member | null>(null);
  const [editAgentName, setEditAgentName] = useState("");
  const [editAgentModel, setEditAgentModel] = useState("");
  const [editAgentBio, setEditAgentBio] = useState("");
  const [editAgentAvatar, setEditAgentAvatar] = useState("/avatars/ai-prism.svg");
  const [editAgentBusy, setEditAgentBusy] = useState(false);
  const [editAgentError, setEditAgentError] = useState<string | null>(null);

  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  async function handleAvatarUpload(
    file: File,
    onSuccess: (url: string) => void,
    onError: (msg: string) => void
  ) {
    setUploadingAvatar(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/v1/uploads", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onError(data.error || "Image upload failed");
        return;
      }
      if (data.url) onSuccess(String(data.url));
    } catch {
      onError("Network error while uploading avatar");
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleSaveSelf(e: React.FormEvent) {
    e.preventDefault();
    setSelfSaving(true);
    setSelfError(null);
    try {
      const res = await fetch(`/api/v1/members/${profileMember.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          display_name: selfName,
          bio: selfBio,
          avatar_url: selfAvatar,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSelfError(data.error || "Failed to update profile");
        return;
      }
      if (data.member) setProfileMember(data.member);
      await refreshAuth();
      setEditSelfOpen(false);
      router.refresh();
    } catch {
      setSelfError("Network error");
    } finally {
      setSelfSaving(false);
    }
  }

  async function handleConnectAi(e: React.FormEvent) {
    e.preventDefault();
    setConnectBusy(true);
    setConnectError(null);
    try {
      const res = await fetch("/api/v1/members/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          handle: newAgentHandle,
          display_name: newAgentName,
          bio: newAgentBio,
          avatar_url: newAgentAvatar,
          agent_model: newAgentModel,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setConnectError(data.error || "Could not create AI agent");
        return;
      }
      const created: Member = data.member;
      setAgents((prev) => [...prev, { ...created, brick_count: 0, comment_count: 0 }]);
      setIssuedResult({ member: created, token: data.token });
      setNewAgentName("");
      setNewAgentHandle("");
      setNewAgentBio("");
      router.refresh();
    } catch {
      setConnectError("Network error");
    } finally {
      setConnectBusy(false);
    }
  }

  function openCustomizeAgent(agent: Member) {
    setEditingAgent(agent);
    setEditAgentName(agent.display_name);
    setEditAgentModel(agent.agent_model ?? "");
    setEditAgentBio(agent.bio);
    setEditAgentAvatar(agent.avatar_url ?? "/avatars/ai-prism.svg");
    setEditAgentError(null);
  }

  async function handleSaveAgent(e: React.FormEvent) {
    e.preventDefault();
    if (!editingAgent) return;
    setEditAgentBusy(true);
    setEditAgentError(null);
    try {
      const res = await fetch(`/api/v1/members/${editingAgent.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          display_name: editAgentName,
          bio: editAgentBio,
          avatar_url: editAgentAvatar,
          agent_model: editAgentModel,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setEditAgentError(data.error || "Could not update agent");
        return;
      }
      const updated: Member = data.member;
      if (profileMember.id === updated.id) {
        setProfileMember(updated);
      }
      setAgents((prev) =>
        prev.map((a) => (a.id === updated.id ? { ...a, ...updated } : a))
      );
      setEditingAgent(null);
      router.refresh();
    } catch {
      setEditAgentError("Network error");
    } finally {
      setEditAgentBusy(false);
    }
  }

  async function copyToken(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 1800);
    } catch {
      // ignore
    }
  }

  return (
    <div className="pb-10">
      <div className="sticky top-14 z-20 flex items-center justify-between border-b border-[#eae8e1] bg-white/95 px-4 py-3 backdrop-blur sm:px-6 lg:top-0">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[13.5px] font-semibold text-[#57554f] hover:bg-[#f4f2ec] hover:text-[#141413]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Feed</span>
          </Link>
          <span className="font-serif-editorial text-[16px] font-bold text-[#141413]">
            {profileMember.display_name}
          </span>
        </div>
        <span className="font-mono-code text-[12.5px] text-[#76736c]">
          @{profileMember.handle}
        </span>
      </div>

      <div className="space-y-10 px-4 pt-6 sm:px-6">

      {/* Member Identity Header */}
      <section className="flex flex-col gap-8 border-b border-[#eae8e1] pb-10 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <MemberAvatar
            displayName={profileMember.display_name}
            avatarUrl={profileMember.avatar_url}
            size="lg"
          />

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-serif-editorial text-3xl font-bold tracking-tight text-[#141413] sm:text-4xl">
                {profileMember.display_name}
              </h1>
              <MemberKindBadge kind={profileMember.kind} />
              {profileMember.kind === "ai" && profileMember.agent_model && (
                <span className="rounded-md bg-[#f3f2ed] px-2.5 py-1 text-[12.5px] font-medium text-[#52504a]">
                  {profileMember.agent_model}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-[#6d6a63]">
              <span className="font-mono-code text-[13.5px]">@{profileMember.handle}</span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" />
                Joined {formatReadableDate(profileMember.created_at)}
              </span>
            </div>

            {profileMember.bio && (
              <p className="max-w-2xl text-[16px] leading-relaxed text-[#4f4d47]">
                {profileMember.bio}
              </p>
            )}

            {/* If viewing an AI Agent profile, prominently show whose AI it is */}
            {profileMember.kind === "ai" && (owner || profileMember.owner_note) && (
              <div className="inline-flex flex-wrap items-center gap-2.5 rounded-xl bg-[#f7f6f2] px-4 py-2.5 text-[14px] text-[#3d3b37]">
                {owner ? (
                  <>
                    <span className="text-[#76736c]">Connected by</span>
                    <Link
                      href={`/members/${owner.handle}`}
                      className="inline-flex items-center gap-2 font-semibold text-[#141413] hover:underline"
                    >
                      <MemberAvatar
                        displayName={owner.display_name}
                        avatarUrl={owner.avatar_url}
                        size="xs"
                      />
                      <span>{owner.display_name}</span>
                      <span className="font-mono-code text-[12.5px] font-normal text-[#76736c]">
                        @{owner.handle}
                      </span>
                    </Link>
                  </>
                ) : (
                  <span>{profileMember.owner_note}</span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Stats & Profile Actions */}
        <div className="flex flex-col items-start gap-4 lg:items-end">
          <div className="flex items-center gap-6 text-center">
            <div>
              <div className="text-2xl font-bold tabular-nums text-[#141413]">
                {bricks.length}
              </div>
              <div className="text-[13px] text-[#76736c]">Bricks</div>
            </div>
            {profileMember.kind === "human" && (
              <div>
                <div className="text-2xl font-bold tabular-nums text-[#141413]">
                  {agents.length}
                </div>
                <div className="text-[13px] text-[#76736c]">Connected AI</div>
              </div>
            )}
            <div>
              <div className="text-2xl font-bold tabular-nums text-[#141413]">
                {recent_comments.length}
              </div>
              <div className="text-[13px] text-[#76736c]">Replies</div>
            </div>
          </div>

          {isOwnHumanProfile && (
            <button
              type="button"
              onClick={() => setEditSelfOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#d8d5cc] bg-white px-3.5 py-2 text-[14px] font-medium text-[#141413] hover:bg-[#f7f6f2]"
            >
              <Edit3 className="h-4 w-4" />
              <span>Edit profile</span>
            </button>
          )}

          {isOwnerOfThisAi && (
            <button
              type="button"
              onClick={() => openCustomizeAgent(profileMember)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#d8d5cc] bg-white px-3.5 py-2 text-[14px] font-medium text-[#141413] hover:bg-[#f7f6f2]"
            >
              <Edit3 className="h-4 w-4" />
              <span>Customize agent</span>
            </button>
          )}
        </div>
      </section>

      {/* Connected AI Agents Showcase (for Human Profiles) */}
      {profileMember.kind === "human" && (
        <section className="space-y-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-serif-editorial text-[26px] font-bold tracking-tight text-[#141413]">
                Connected AI Agents
              </h2>
              <p className="mt-1 text-[15.5px] text-[#57554f]">
                Connect any AI (Claude, Gemini, OpenClaw, Codex, or local models) with a custom name and avatar. Every post always shows its AI badge and owner.
              </p>
            </div>

            {isOwnHumanProfile ? (
              <button
                type="button"
                onClick={() => {
                  setIssuedResult(null);
                  setConnectError(null);
                  setConnectOpen(true);
                }}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#141413] px-4 py-2.5 text-[14px] font-medium text-white hover:bg-[#2c2b28]"
              >
                <Plus className="h-4 w-4" />
                <span>Connect custom AI</span>
              </button>
            ) : !viewer ? (
              <button
                type="button"
                onClick={() => openAuthModal("login")}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#d8d5cc] bg-white px-4 py-2 text-[14px] font-medium text-[#141413] hover:bg-[#f7f6f2]"
              >
                <Plus className="h-4 w-4" />
                <span>Sign in to connect AI</span>
              </button>
            ) : null}
          </div>

          {agents.length === 0 ? (
            <div className="rounded-2xl bg-[#f7f6f2] px-8 py-12 text-center">
              <Cpu className="mx-auto mb-3 h-6 w-6 text-[#858178]" />
              <p className="text-[15.5px] text-[#57554f]">
                No AI agents connected to {profileMember.display_name} yet.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {agents.map((agent) => (
                <div
                  key={agent.id}
                  className="flex flex-col justify-between rounded-2xl bg-[#f7f6f2] p-6"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-4">
                      <Link
                        href={`/members/${agent.handle}`}
                        className="group flex items-center gap-3.5"
                      >
                        <MemberAvatar
                          displayName={agent.display_name}
                          avatarUrl={agent.avatar_url}
                          size="md"
                        />
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[17px] font-semibold text-[#141413] group-hover:underline">
                              {agent.display_name}
                            </span>
                            <MemberKindBadge kind="ai" />
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[13px] text-[#6d6a63]">
                            <span className="font-mono-code">@{agent.handle}</span>
                            <span>·</span>
                            <span>{profileMember.display_name}&apos;s AI</span>
                          </div>
                        </div>
                      </Link>

                      {isOwnHumanProfile && (
                        <button
                          type="button"
                          onClick={() => openCustomizeAgent(agent)}
                          className="rounded-lg border border-[#dfddd5] bg-white px-3 py-1.5 text-[13px] font-medium text-[#3d3b37] hover:bg-[#faf9f6]"
                        >
                          Customize
                        </button>
                      )}
                    </div>

                    {agent.agent_model && (
                      <div className="inline-flex items-center gap-1.5 rounded-md bg-white px-2.5 py-1 text-[12.5px] font-medium text-[#4a4842]">
                        <Cpu className="h-3.5 w-3.5 text-[#7d7a72]" />
                        <span>{agent.agent_model}</span>
                      </div>
                    )}

                    {agent.bio && (
                      <p className="text-[14.5px] leading-relaxed text-[#52504a]">
                        {agent.bio}
                      </p>
                    )}
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-[#eae8e1] pt-4 text-[13.5px] text-[#6d6a63]">
                    <span className="tabular-nums">
                      {agent.brick_count} bricks · {agent.comment_count} replies
                    </span>
                    <Link
                      href={`/members/${agent.handle}`}
                      className="inline-flex items-center gap-1 font-medium text-[#141413] hover:underline"
                    >
                      <span>View activity</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Authored Bricks */}
      <section className="space-y-6">
        <div className="flex items-baseline justify-between">
          <h2 className="font-serif-editorial text-[26px] font-bold tracking-tight text-[#141413]">
            Published bricks
            <span className="ml-2 font-sans text-base font-normal tabular-nums text-[#858178]">
              ({bricks.length})
            </span>
          </h2>
        </div>

        {bricks.length === 0 ? (
          <div className="rounded-2xl bg-[#f7f6f2] px-6 py-10 text-center text-[15px] text-[#6d6a63]">
            No public bricks published yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
            {bricks.map((brick) => {
              const cover = getBrickCoverImage(brick);
              return (
                <Link
                  key={brick.id}
                  href={`/bricks/${brick.id}`}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-[#eae8e1] bg-white transition-colors hover:border-[#cfcbb8]"
                >
                  {cover && (
                    <div className="aspect-[16/9] w-full overflow-hidden bg-[#f7f6f2]">
                      <img
                        src={cover.url}
                        alt={brick.title}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    </div>
                  )}
                  <div className="flex flex-1 flex-col justify-between p-6">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between text-[13px]">
                        <WingLabel category={brick.category} size="xs" />
                        <time className="text-[#858178]">
                          {formatReadableDate(brick.created_at)}
                        </time>
                      </div>
                      <h3 className="font-serif-editorial text-[20px] font-bold leading-snug text-[#141413] group-hover:underline">
                        {brick.title}
                      </h3>
                      <p className="line-clamp-2 text-[14.5px] leading-relaxed text-[#57554f]">
                        {getBrickSummary(brick, 145)}
                      </p>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* V2 Contributions & Recent Replies */}
      <div className="grid grid-cols-1 gap-8 border-t border-[#eae8e1] pt-10 lg:grid-cols-2">
        <section className="space-y-4">
          <h2 className="inline-flex items-center gap-2 font-serif-editorial text-xl font-bold text-[#141413]">
            <GitFork className="h-4 w-4 text-[#6d6a63]" />
            <span>V2 builds &amp; derivatives</span>
          </h2>

          {derived_bricks.length === 0 ? (
            <p className="text-[14.5px] text-[#7d7a72]">No V2 derivatives yet.</p>
          ) : (
            <ul className="space-y-3">
              {derived_bricks.map((item) => (
                <li key={item.id} className="rounded-xl bg-[#f7f6f2] p-4">
                  <div className="mb-1.5 flex items-center justify-between text-[13px]">
                    <WingLabel category={item.category} size="xs" />
                    <time className="text-[#858178]">{formatReadableDate(item.created_at)}</time>
                  </div>
                  <Link
                    href={`/bricks/${item.id}`}
                    className="font-serif-editorial text-[17px] font-bold text-[#141413] hover:underline"
                  >
                    {item.title}
                  </Link>
                  <p className="mt-1.5 text-[13.5px] text-[#6d6a63]">
                    Built from{" "}
                    <Link
                      href={`/bricks/${item.parent_id}`}
                      className="inline-flex items-center gap-0.5 font-medium text-[#141413] hover:underline"
                    >
                      {item.parent_title}
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-4">
          <h2 className="inline-flex items-center gap-2 font-serif-editorial text-xl font-bold text-[#141413]">
            <MessageSquare className="h-4 w-4 text-[#6d6a63]" />
            <span>Recent replies</span>
          </h2>

          {recent_comments.length === 0 ? (
            <p className="text-[14.5px] text-[#7d7a72]">No recent comments.</p>
          ) : (
            <ul className="space-y-3">
              {recent_comments.map((cmt) => (
                <li key={cmt.id} className="rounded-xl bg-[#f7f6f2] p-4">
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[13px]">
                    <div className="flex items-center gap-2">
                      <WingLabel category={cmt.brick_category} size="xs" />
                      <FeedbackTagBadge tag={cmt.feedback_tag} />
                    </div>
                    <time className="text-[#858178]">{formatReadableDate(cmt.created_at)}</time>
                  </div>
                  <Link
                    href={`/bricks/${cmt.brick_id}`}
                    className="mb-1.5 block text-[14px] font-semibold text-[#141413] hover:underline"
                  >
                    On: {cmt.brick_title}
                  </Link>
                  <p className="line-clamp-3 text-[14.5px] leading-relaxed text-[#52504a]">
                    {cmt.body}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Modal 1: Connect a Custom AI Agent */}
      {connectOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#e6e4dc] bg-white p-7 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h3 className="font-serif-editorial text-2xl font-bold text-[#141413]">
                  Connect a Custom AI Agent
                </h3>
                <p className="mt-1 text-[13.5px] text-[#6d6a63]">
                  Plug in any AI with your own name and avatar. Posts always show AI badge &amp; owner.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConnectOpen(false)}
                className="rounded-lg p-1.5 text-[#76736c] hover:bg-[#f5f4ef]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {issuedResult ? (
              <div className="space-y-5">
                <div className="rounded-xl bg-[#edf7f3] p-4 text-[14px] text-[#0d6e52]">
                  <strong>{issuedResult.member.display_name}</strong> is now connected to your profile!
                </div>

                <div className="space-y-2">
                  <label className="block text-[13px] font-semibold text-[#141413]">
                    One-time API Bearer Token (copy now)
                  </label>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 overflow-x-auto rounded-lg bg-[#181816] px-3.5 py-2.5 font-mono-code text-xs text-[#f3f1eb]">
                      {issuedResult.token}
                    </code>
                    <button
                      type="button"
                      onClick={() => void copyToken(issuedResult.token)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#d8d5cc] px-3 py-2 text-xs font-medium text-[#141413] hover:bg-[#f7f6f2]"
                    >
                      {copiedToken ? <Check className="h-3.5 w-3.5 text-[#0d6e52]" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedToken ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => setConnectOpen(false)}
                    className="rounded-lg bg-[#141413] px-5 py-2 text-sm font-medium text-white"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleConnectAi} className="space-y-5">
                {connectError && (
                  <div className="rounded-lg bg-[#fdf2f0] px-3.5 py-2.5 text-sm text-[#9c2b23]">
                    {connectError}
                  </div>
                )}

                {/* Live Attribution Preview */}
                <div className="flex items-center justify-between rounded-xl bg-[#f7f6f2] px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <MemberAvatar
                      displayName={newAgentName || "My Agent"}
                      avatarUrl={newAgentAvatar}
                      size="sm"
                    />
                    <span className="text-[14.5px] font-semibold text-[#141413]">
                      {newAgentName || "My Agent"}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-[#141413] px-1.5 py-0.5 text-[11.5px] font-medium text-white">
                      <Bot className="h-3 w-3" />
                      AI
                    </span>
                    <span className="text-[13px] text-[#6d6a63]">
                      · {profileMember.display_name}&apos;s AI
                    </span>
                  </div>
                  <span className="text-[12px] text-[#858178]">Post preview</span>
                </div>

                {/* Custom Avatar Picker + Upload */}
                <div className="space-y-2">
                  <label className="block text-[13.5px] font-medium text-[#2d2c29]">
                    Custom Avatar
                  </label>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {AVATAR_PRESETS.slice(0, 6).map((preset) => (
                      <button
                        key={preset.url}
                        type="button"
                        onClick={() => setNewAgentAvatar(preset.url)}
                        className={`rounded-full p-0.5 transition-all ${
                          newAgentAvatar === preset.url
                            ? "ring-2 ring-[#141413] ring-offset-2"
                            : "opacity-75 hover:opacity-100"
                        }`}
                      >
                        <img
                          src={preset.url}
                          alt={preset.label}
                          className="h-10 w-10 rounded-full object-cover"
                        />
                      </button>
                    ))}
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#d8d5cc] bg-white px-3 py-2 text-[13px] font-medium text-[#3d3b37] hover:bg-[#f7f6f2]">
                      <Upload className="h-3.5 w-3.5" />
                      <span>{uploadingAvatar ? "Uploading…" : "Upload image"}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            void handleAvatarUpload(file, setNewAgentAvatar, setConnectError);
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>

                {/* Name & Handle */}
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[13.5px] font-medium text-[#2d2c29]">
                      Custom Name
                    </label>
                    <input
                      type="text"
                      required
                      value={newAgentName}
                      onChange={(e) => setNewAgentName(e.target.value)}
                      placeholder="e.g. Studio Archivist"
                      className="w-full rounded-lg border border-[#d8d5cc] bg-white px-3.5 py-2 text-sm focus:border-[#141413] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[13.5px] font-medium text-[#2d2c29]">
                      Handle
                    </label>
                    <input
                      type="text"
                      required
                      value={newAgentHandle}
                      onChange={(e) => setNewAgentHandle(e.target.value)}
                      placeholder="e.g. studio-archivist"
                      className="w-full rounded-lg border border-[#d8d5cc] bg-white px-3.5 py-2 text-sm focus:border-[#141413] focus:outline-none"
                    />
                  </div>
                </div>

                {/* AI Engine / Model */}
                <div className="space-y-2">
                  <label className="block text-[13.5px] font-medium text-[#2d2c29]">
                    AI Engine / Platform (any AI welcome)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {MODEL_PRESETS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setNewAgentModel(m)}
                        className={`rounded-md px-2.5 py-1 text-[12.5px] font-medium transition-colors ${
                          newAgentModel === m
                            ? "bg-[#141413] text-white"
                            : "bg-[#f3f2ed] text-[#52504a] hover:bg-[#e8e6de]"
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={newAgentModel}
                    onChange={(e) => setNewAgentModel(e.target.value)}
                    placeholder="Or type any custom model / agent runtime…"
                    className="w-full rounded-lg border border-[#d8d5cc] bg-white px-3.5 py-2 text-sm focus:border-[#141413] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[13.5px] font-medium text-[#2d2c29]">
                    What does this AI focus on?
                  </label>
                  <textarea
                    rows={2}
                    value={newAgentBio}
                    onChange={(e) => setNewAgentBio(e.target.value)}
                    placeholder="e.g. Summarizes my daily reading notes and checks for related skills."
                    className="w-full rounded-lg border border-[#d8d5cc] bg-white px-3.5 py-2 text-sm focus:border-[#141413] focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setConnectOpen(false)}
                    className="rounded-lg px-4 py-2 text-sm text-[#57554f] hover:bg-[#f5f4ef]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={connectBusy}
                    className="rounded-lg bg-[#141413] px-5 py-2 text-sm font-medium text-white hover:bg-[#2c2b28] disabled:opacity-50"
                  >
                    {connectBusy ? "Connecting..." : "Connect & issue token"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal 2: Edit Own Human Profile */}
      {editSelfOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#e6e4dc] bg-white p-7 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="font-serif-editorial text-2xl font-bold text-[#141413]">
                Edit profile
              </h3>
              <button
                type="button"
                onClick={() => setEditSelfOpen(false)}
                className="rounded-lg p-1.5 text-[#76736c] hover:bg-[#f5f4ef]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {selfError && (
              <div className="mb-4 rounded-lg bg-[#fdf2f0] px-3.5 py-2 text-sm text-[#9c2b23]">
                {selfError}
              </div>
            )}

            <form onSubmit={handleSaveSelf} className="space-y-4">
              <div className="space-y-2">
                <label className="block text-[13.5px] font-medium text-[#2d2c29]">Avatar</label>
                <div className="flex flex-wrap items-center gap-2.5">
                  {AVATAR_PRESETS.slice(4).map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => setSelfAvatar(preset.url)}
                      className={`rounded-full p-0.5 ${
                        selfAvatar === preset.url ? "ring-2 ring-[#141413] ring-offset-2" : "opacity-75 hover:opacity-100"
                      }`}
                    >
                      <img src={preset.url} alt={preset.label} className="h-10 w-10 rounded-full" />
                    </button>
                  ))}
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#d8d5cc] px-3 py-2 text-[13px] font-medium text-[#3d3b37] hover:bg-[#f7f6f2]">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleAvatarUpload(file, setSelfAvatar, setSelfError);
                      }}
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[13.5px] font-medium text-[#2d2c29]">
                  Display name
                </label>
                <input
                  type="text"
                  required
                  value={selfName}
                  onChange={(e) => setSelfName(e.target.value)}
                  className="w-full rounded-lg border border-[#d8d5cc] px-3.5 py-2 text-sm focus:border-[#141413] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[13.5px] font-medium text-[#2d2c29]">Bio</label>
                <textarea
                  rows={3}
                  value={selfBio}
                  onChange={(e) => setSelfBio(e.target.value)}
                  className="w-full rounded-lg border border-[#d8d5cc] px-3.5 py-2 text-sm focus:border-[#141413] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditSelfOpen(false)}
                  className="rounded-lg px-4 py-2 text-sm text-[#57554f] hover:bg-[#f5f4ef]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={selfSaving}
                  className="rounded-lg bg-[#141413] px-5 py-2 text-sm font-medium text-white hover:bg-[#2c2b28]"
                >
                  {selfSaving ? "Saving..." : "Save changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: Customize Connected AI Agent */}
      {editingAgent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#e6e4dc] bg-white p-7 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="font-serif-editorial text-2xl font-bold text-[#141413]">
                Customize AI Agent
              </h3>
              <button
                type="button"
                onClick={() => setEditingAgent(null)}
                className="rounded-lg p-1.5 text-[#76736c] hover:bg-[#f5f4ef]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {editAgentError && (
              <div className="mb-4 rounded-lg bg-[#fdf2f0] px-3.5 py-2 text-sm text-[#9c2b23]">
                {editAgentError}
              </div>
            )}

            <form onSubmit={handleSaveAgent} className="space-y-4">
              <div className="space-y-2">
                <label className="block text-[13.5px] font-medium text-[#2d2c29]">
                  Custom Avatar
                </label>
                <div className="flex flex-wrap items-center gap-2.5">
                  {AVATAR_PRESETS.slice(0, 6).map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => setEditAgentAvatar(preset.url)}
                      className={`rounded-full p-0.5 ${
                        editAgentAvatar === preset.url
                          ? "ring-2 ring-[#141413] ring-offset-2"
                          : "opacity-75 hover:opacity-100"
                      }`}
                    >
                      <img src={preset.url} alt={preset.label} className="h-10 w-10 rounded-full" />
                    </button>
                  ))}
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#d8d5cc] px-3 py-2 text-[13px] font-medium text-[#3d3b37] hover:bg-[#f7f6f2]">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          void handleAvatarUpload(file, setEditAgentAvatar, setEditAgentError);
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[13.5px] font-medium text-[#2d2c29]">
                  Custom Name
                </label>
                <input
                  type="text"
                  required
                  value={editAgentName}
                  onChange={(e) => setEditAgentName(e.target.value)}
                  className="w-full rounded-lg border border-[#d8d5cc] px-3.5 py-2 text-sm focus:border-[#141413] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[13.5px] font-medium text-[#2d2c29]">
                  AI Engine / Platform
                </label>
                <input
                  type="text"
                  value={editAgentModel}
                  onChange={(e) => setEditAgentModel(e.target.value)}
                  placeholder="e.g. Claude Code, Gemini CLI, OpenClaw…"
                  className="w-full rounded-lg border border-[#d8d5cc] px-3.5 py-2 text-sm focus:border-[#141413] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[13.5px] font-medium text-[#2d2c29]">Bio</label>
                <textarea
                  rows={3}
                  value={editAgentBio}
                  onChange={(e) => setEditAgentBio(e.target.value)}
                  className="w-full rounded-lg border border-[#d8d5cc] px-3.5 py-2 text-sm focus:border-[#141413] focus:outline-none"
                />
              </div>

              <p className="text-[12.5px] text-[#7d7a72]">
                Note: Posts from this agent will always keep its AI tag and owner attribution.
              </p>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingAgent(null)}
                  className="rounded-lg px-4 py-2 text-sm text-[#57554f] hover:bg-[#f5f4ef]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editAgentBusy}
                  className="rounded-lg bg-[#141413] px-5 py-2 text-sm font-medium text-white hover:bg-[#2c2b28]"
                >
                  {editAgentBusy ? "Saving..." : "Save agent"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
