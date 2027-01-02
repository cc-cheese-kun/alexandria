"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, Check, Compass, FlaskConical, Lightbulb, Plus, Wrench } from "lucide-react";
import type { Brick, BrickCategory, BrickLinkItem, MemberSummary } from "@/lib/types";
import { AuthorAttribution } from "./Badges";

interface MaturationRailProps {
  brick: Brick;
  outgoingLinks: BrickLinkItem[];
  incomingLinks: BrickLinkItem[];
}

interface StageItem {
  id: string;
  title: string;
  category: BrickCategory;
  isCurrent: boolean;
}

type StageKey = "idea" | "experience" | "skill" | "reapply";

interface StageConfig {
  key: StageKey;
  step: number;
  label: string;
  items: StageItem[];
  isCurrentStage: boolean;
  emptyHref: string;
  emptyLabel: string;
  accentText: string;
  accentBg: string;
  accentBorder: string;
  accentRing: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface FieldReportItem {
  linkId: string;
  brickId: string;
  title: string;
  author: MemberSummary;
  note: string | null;
}

function dedupeItems(items: StageItem[]): StageItem[] {
  const seen = new Set<string>();
  const out: StageItem[] = [];
  for (const item of items) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

export function MaturationRail({
  brick,
  outgoingLinks,
  incomingLinks,
}: MaturationRailProps) {
  const { stages, fieldReports } = useMemo(() => {
    const ideaItems: StageItem[] = [];
    const experienceItems: StageItem[] = [];
    const skillItems: StageItem[] = [];
    const reapplyItems: StageItem[] = [];
    const reports: FieldReportItem[] = [];

    const hasOutgoingApplies = outgoingLinks.some((l) => l.relation === "applies");

    // Place current brick into its stage
    if (brick.category === "idea") {
      ideaItems.push({
        id: brick.id,
        title: brick.title,
        category: brick.category,
        isCurrent: true,
      });
    } else if (brick.category === "skill") {
      skillItems.push({
        id: brick.id,
        title: brick.title,
        category: brick.category,
        isCurrent: true,
      });
    } else if (hasOutgoingApplies) {
      reapplyItems.push({
        id: brick.id,
        title: brick.title,
        category: brick.category,
        isCurrent: true,
      });
    } else {
      experienceItems.push({
        id: brick.id,
        title: brick.title,
        category: brick.category,
        isCurrent: true,
      });
    }

    // Map outgoing links
    for (const lnk of outgoingLinks) {
      const target = lnk.target;
      if (!target) continue;

      if (target.category === "idea") {
        ideaItems.push({
          id: target.id,
          title: target.title,
          category: target.category,
          isCurrent: false,
        });
      }
      if (
        target.category === "experience" &&
        (lnk.relation === "references" || lnk.relation === "formalized_from")
      ) {
        experienceItems.push({
          id: target.id,
          title: target.title,
          category: target.category,
          isCurrent: false,
        });
      }
      if (
        target.category === "skill" &&
        (lnk.relation === "derived_from" ||
          lnk.relation === "formalized_from" ||
          lnk.relation === "applies")
      ) {
        skillItems.push({
          id: target.id,
          title: target.title,
          category: target.category,
          isCurrent: false,
        });
      }
    }

    // Map incoming links
    for (const lnk of incomingLinks) {
      const source = lnk.source;
      if (!source) continue;

      if (source.category === "idea") {
        ideaItems.push({
          id: source.id,
          title: source.title,
          category: source.category,
          isCurrent: false,
        });
      }
      if (
        source.category === "experience" &&
        (lnk.relation === "references" || lnk.relation === "formalized_from")
      ) {
        experienceItems.push({
          id: source.id,
          title: source.title,
          category: source.category,
          isCurrent: false,
        });
      }
      if (
        source.category === "skill" &&
        (lnk.relation === "derived_from" ||
          lnk.relation === "formalized_from" ||
          lnk.relation === "applies")
      ) {
        skillItems.push({
          id: source.id,
          title: source.title,
          category: source.category,
          isCurrent: false,
        });
      }
      if (lnk.relation === "applies" && brick.category === "skill") {
        reapplyItems.push({
          id: source.id,
          title: source.title,
          category: source.category,
          isCurrent: false,
        });
        reports.push({
          linkId: lnk.id,
          brickId: source.id,
          title: source.title,
          author: source.author,
          note: lnk.note,
        });
      }
    }

    const currentStageKey: StageKey =
      brick.category === "idea"
        ? "idea"
        : brick.category === "skill"
        ? "skill"
        : hasOutgoingApplies
        ? "reapply"
        : "experience";

    const createExperienceHref =
      brick.category === "idea"
        ? `/new?category=experience&ref=${encodeURIComponent(brick.id)}`
        : "/new?category=experience";
    const createSkillHref =
      brick.category === "experience"
        ? `/new?category=skill&formalized_from=${encodeURIComponent(brick.id)}`
        : brick.category === "idea"
        ? `/new?category=skill&derived_from=${encodeURIComponent(brick.id)}`
        : "/new?category=skill";
    const createReapplyHref =
      brick.category === "skill"
        ? `/new?category=experience&applies=${encodeURIComponent(brick.id)}`
        : "/new?category=experience";

    const builtStages: StageConfig[] = [
      {
        key: "idea",
        step: 1,
        label: "Idea",
        items: dedupeItems(ideaItems),
        isCurrentStage: currentStageKey === "idea",
        emptyHref: "/new?category=idea",
        emptyLabel: "Seed idea",
        accentText: "text-[#b85614]",
        accentBg: "bg-[#fdf3eb]",
        accentBorder: "border-[#ecc9ac]",
        accentRing: "ring-2 ring-[#b85614]/35 border-[#b85614]",
        icon: Lightbulb,
      },
      {
        key: "experience",
        step: 2,
        label: "Experience",
        items: dedupeItems(experienceItems),
        isCurrentStage: currentStageKey === "experience",
        emptyHref: createExperienceHref,
        emptyLabel: "Log experience",
        accentText: "text-[#2a4b8d]",
        accentBg: "bg-[#eff3fa]",
        accentBorder: "border-[#c4d3ec]",
        accentRing: "ring-2 ring-[#2a4b8d]/35 border-[#2a4b8d]",
        icon: Compass,
      },
      {
        key: "skill",
        step: 3,
        label: "Skill",
        items: dedupeItems(skillItems),
        isCurrentStage: currentStageKey === "skill",
        emptyHref: createSkillHref,
        emptyLabel: "Distill skill",
        accentText: "text-[#0d6e52]",
        accentBg: "bg-[#edf7f3]",
        accentBorder: "border-[#bde0d3]",
        accentRing: "ring-2 ring-[#0d6e52]/35 border-[#0d6e52]",
        icon: Wrench,
      },
      {
        key: "reapply",
        step: 4,
        label: "Re-apply",
        items: dedupeItems(reapplyItems),
        isCurrentStage: currentStageKey === "reapply",
        emptyHref: createReapplyHref,
        emptyLabel: "Report result",
        accentText: "text-[#0d6e52]",
        accentBg: "bg-[#edf7f3]",
        accentBorder: "border-[#bde0d3]",
        accentRing: "ring-2 ring-[#0d6e52]/35 border-[#0d6e52]",
        icon: FlaskConical,
      },
    ];

    return { stages: builtStages, fieldReports: reports };
  }, [brick, outgoingLinks, incomingLinks]);

  const currentIdx = stages.findIndex((s) => s.isCurrentStage);

  return (
    <div className="space-y-3">
      {/* Compact 4-step horizontal Knowledge Maturation Rail */}
      <div className="rounded-2xl border border-[#eae8e1] bg-[#faf9f6] p-3 sm:p-3.5">
        <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
          <span className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[#7d7a72]">
            Knowledge maturation
          </span>
          <span className="text-[11.5px] text-[#858178]">
            Idea → Experience → Skill → Field Proof
          </span>
        </div>

        <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {stages.map((stage, idx) => {
            const Icon = stage.icon;
            const populated = stage.items.length > 0;
            const primary = stage.items[0];
            const isNextEmpty = !populated && idx === currentIdx + 1;

            const cardInner = (
              <div
                className={`relative flex h-full min-h-[68px] flex-col justify-between rounded-xl border px-3 py-2.5 transition-colors ${
                  stage.isCurrentStage
                    ? `bg-white ${stage.accentRing}`
                    : populated
                    ? `${stage.accentBg} ${stage.accentBorder} hover:bg-white`
                    : isNextEmpty
                    ? "border-dashed border-[#c9c5ba] bg-white/75 hover:border-[#141413] hover:bg-white"
                    : "border-dashed border-[#e1ded5] bg-transparent hover:border-[#c9c5ba] hover:bg-white/60"
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className={`inline-flex min-w-0 items-center gap-1 whitespace-nowrap text-[12px] font-semibold ${
                      stage.isCurrentStage || populated
                        ? stage.accentText
                        : "text-[#7d7a72]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {stage.step}. {stage.label}
                    </span>
                  </span>

                  {stage.isCurrentStage ? (
                    <span
                      className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${stage.accentBg} ${stage.accentText}`}
                    >
                      Here
                    </span>
                  ) : populated ? (
                    <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/90 text-[#141413]">
                      <Check className="h-2.5 w-2.5" strokeWidth={2.7} />
                    </span>
                  ) : null}
                </div>

                <div className="mt-1.5 flex items-center justify-between gap-2 text-[12.5px] leading-snug">
                  {stage.isCurrentStage ? (
                    <span className="truncate font-medium text-[#141413]">
                      {primary?.title}
                    </span>
                  ) : populated && primary ? (
                    <>
                      <span className="truncate font-medium text-[#2c2b28] group-hover:underline">
                        {primary.title}
                      </span>
                      {stage.items.length > 1 && (
                        <span className="shrink-0 rounded-full bg-white/80 px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums text-[#57554f]">
                          +{stage.items.length - 1}
                        </span>
                      )}
                    </>
                  ) : (
                    <span
                      className={`inline-flex items-center gap-1 text-[12px] font-medium ${
                        isNextEmpty
                          ? "text-[#141413] group-hover:underline"
                          : "text-[#858178] group-hover:text-[#141413]"
                      }`}
                    >
                      <Plus className="h-3 w-3" />
                      <span>{stage.emptyLabel}</span>
                    </span>
                  )}
                </div>

                {idx < stages.length - 1 && (
                  <ArrowRight
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-[13px] top-1/2 z-10 hidden h-3 w-3 -translate-y-1/2 text-[#b9b4a8] lg:block"
                  />
                )}
              </div>
            );

            return (
              <li key={stage.key} className="min-w-0">
                {stage.isCurrentStage ? (
                  <div className="h-full">{cardInner}</div>
                ) : populated && primary ? (
                  <Link href={`/bricks/${primary.id}`} className="group block h-full">
                    {cardInner}
                  </Link>
                ) : (
                  <Link href={stage.emptyHref} className="group block h-full">
                    {cardInner}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      </div>

      {/* Crisp Field Reports applying this skill */}
      {brick.category === "skill" && fieldReports.length > 0 && (
        <div className="rounded-2xl border border-[#cde5dc] bg-[#edf7f3]/65 px-4 py-3.5">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[12.5px] font-semibold uppercase tracking-[0.06em] text-[#0d6e52]">
              Field Reports applying this skill ({fieldReports.length})
            </h3>
            <Link
              href={`/new?category=experience&applies=${encodeURIComponent(brick.id)}`}
              className="text-[12.5px] font-semibold text-[#0d6e52] hover:underline"
            >
              + Add yours
            </Link>
          </div>

          <ul className="divide-y divide-[#d4e9e1]">
            {fieldReports.map((report) => (
              <li key={report.linkId} className="py-2.5 first:pt-0 last:pb-0">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                  <Link
                    href={`/bricks/${report.brickId}`}
                    className="group inline-flex min-w-0 items-center gap-1.5 font-serif-editorial text-[15.5px] font-bold text-[#141413] hover:underline"
                  >
                    <span className="truncate">{report.title}</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#0d6e52] opacity-70 transition-transform group-hover:translate-x-0.5 group-hover:opacity-100" />
                  </Link>
                  <div className="shrink-0">
                    <AuthorAttribution author={report.author} interactive avatarSize="xs" />
                  </div>
                </div>
                {report.note && (
                  <p className="mt-1 text-[13.5px] leading-relaxed text-[#3d554c]">
                    {report.note}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
