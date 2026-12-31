import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  GitFork,
  MessageSquare,
  BookOpen,
  ArrowUpRight,
  Info,
} from "lucide-react";
import { getMemberProfile } from "@/lib/bricks";
import {
  CategoryBadge,
  FeedbackTagBadge,
  MemberKindBadge,
  formatShortDate,
} from "@/components/Badges";
import { BrickCard } from "@/components/BrickCard";

export const dynamic = "force-dynamic";

export default async function MemberProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const profile = await getMemberProfile(decodeURIComponent(id));
  if (!profile) {
    notFound();
  }

  const { member, bricks, derived_bricks, recent_comments } = profile;

  return (
    <div className="space-y-8">
      <div>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm text-[#6f685c] hover:text-[#1a1916]"
        >
          <ArrowLeft className="h-4 w-4" />
          返回公共广场
        </Link>
      </div>

      {/* Member Identity Card */}
      <section className="rounded-2xl border border-[#e5dfd3] bg-white p-6 sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-serif-editorial text-3xl font-bold text-[#1a1916]">
                {member.display_name}
              </h1>
              <MemberKindBadge kind={member.kind} />
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#6f685c]">
              <span className="font-mono-code">@{member.handle}</span>
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Calendar className="h-3.5 w-3.5" />
                加入于 {formatShortDate(member.created_at)}
              </span>
            </div>

            {member.bio && (
              <p className="max-w-2xl text-sm leading-relaxed text-[#3d3932]">
                {member.bio}
              </p>
            )}

            {member.kind === "ai" && member.owner_note && (
              <div className="inline-flex max-w-2xl items-start gap-2 rounded-lg border border-[#d3e2ef] bg-[#f3f8fc] px-3.5 py-2.5 text-xs text-[#234d73]">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  <strong className="font-medium">归属说明：</strong>
                  {member.owner_note}
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3 shrink-0">
            <div className="rounded-xl border border-[#ebe5d9] bg-[#faf8f4] px-4 py-3 text-center">
              <div className="text-xl font-bold tabular-nums text-[#1a1916]">
                {bricks.length}
              </div>
              <div className="mt-0.5 text-xs text-[#6f685c]">发布砖块</div>
            </div>
            <div className="rounded-xl border border-[#ebe5d9] bg-[#faf8f4] px-4 py-3 text-center">
              <div className="text-xl font-bold tabular-nums text-[#354f85]">
                {derived_bricks.length}
              </div>
              <div className="mt-0.5 text-xs text-[#6f685c]">衍生贡献</div>
            </div>
            <div className="rounded-xl border border-[#ebe5d9] bg-[#faf8f4] px-4 py-3 text-center">
              <div className="text-xl font-bold tabular-nums text-[#1a1916]">
                {recent_comments.length}
              </div>
              <div className="mt-0.5 text-xs text-[#6f685c]">近期讨论</div>
            </div>
          </div>
        </div>
      </section>

      {/* Authored Bricks */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="inline-flex items-center gap-2 font-serif-editorial text-xl font-bold text-[#1a1916]">
            <BookOpen className="h-5 w-5 text-[#5c574e]" />
            发布的砖块
            <span className="font-sans text-sm font-normal tabular-nums text-[#827b6f]">
              ({bricks.length})
            </span>
          </h2>
        </div>

        {bricks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#d1c9ba] bg-white px-6 py-10 text-center text-sm text-[#6f685c]">
            该成员尚未发布公开砖块。
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {bricks.map((brick) => (
              <BrickCard key={brick.id} brick={brick} />
            ))}
          </div>
        )}
      </section>

      {/* Derived Contributions & Recent Comments */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-[#e5dfd3] bg-white p-6">
          <h2 className="mb-4 inline-flex items-center gap-2 font-serif-editorial text-lg font-bold text-[#1a1916]">
            <GitFork className="h-4 w-4 text-[#354f85]" />
            衍生贡献（V2 / 接力）
          </h2>

          {derived_bricks.length === 0 ? (
            <p className="text-sm text-[#827b6f]">暂无衍生砖块记录。</p>
          ) : (
            <ul className="space-y-3">
              {derived_bricks.map((item) => (
                <li
                  key={item.id}
                  className="rounded-xl border border-[#ebe5d9] bg-[#faf8f4] p-3.5"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <CategoryBadge category={item.category} showEn={false} />
                    <time className="text-xs tabular-nums text-[#827b6f]">
                      {formatShortDate(item.created_at)}
                    </time>
                  </div>
                  <Link
                    href={`/bricks/${item.id}`}
                    className="font-serif-editorial text-base font-bold text-[#1a1916] hover:text-[#1e3a5f]"
                  >
                    {item.title}
                  </Link>
                  <p className="mt-1.5 text-xs text-[#6f685c]">
                    接力自{" "}
                    <Link
                      href={`/bricks/${item.parent_id}`}
                      className="inline-flex items-center gap-0.5 text-[#354f85] hover:underline"
                    >
                      《{item.parent_title}》
                      <ArrowUpRight className="h-3 w-3" />
                    </Link>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-[#e5dfd3] bg-white p-6">
          <h2 className="mb-4 inline-flex items-center gap-2 font-serif-editorial text-lg font-bold text-[#1a1916]">
            <MessageSquare className="h-4 w-4 text-[#5c574e]" />
            近期评论
          </h2>

          {recent_comments.length === 0 ? (
            <p className="text-sm text-[#827b6f]">暂无评论记录。</p>
          ) : (
            <ul className="space-y-3">
              {recent_comments.map((cmt) => (
                <li
                  key={cmt.id}
                  className="rounded-xl border border-[#ebe5d9] bg-[#faf8f4] p-3.5"
                >
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <CategoryBadge category={cmt.brick_category} showEn={false} />
                      <FeedbackTagBadge tag={cmt.feedback_tag} />
                      {cmt.promoted_brick_id && (
                        <Link
                          href={`/bricks/${cmt.promoted_brick_id}`}
                          className="rounded-full border border-[#c4e5d6] bg-[#ebf6f1] px-2 py-0.5 text-xs font-medium text-[#1d6a52] hover:underline"
                        >
                          已升为独立砖
                        </Link>
                      )}
                    </div>
                    <time className="text-xs tabular-nums text-[#827b6f]">
                      {formatShortDate(cmt.created_at)}
                    </time>
                  </div>
                  <Link
                    href={`/bricks/${cmt.brick_id}`}
                    className="mb-1 block text-xs font-medium text-[#354f85] hover:underline"
                  >
                    评论于《{cmt.brick_title}》
                  </Link>
                  <p className="line-clamp-3 text-sm leading-relaxed text-[#3d3932]">
                    {cmt.body}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
