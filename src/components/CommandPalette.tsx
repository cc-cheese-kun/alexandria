"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Bookmark,
  BookOpen,
  Bot,
  Check,
  Home,
  Lightbulb,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Terminal,
  Wrench,
} from "lucide-react";
import type { Brick } from "@/lib/types";
import { WINGS } from "@/lib/ui-helpers";

const OPEN_EVENT = "alexandria:open-command-palette";

export function openCommandPalette() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OPEN_EVENT));
  }
}

export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [bricks, setBricks] = useState<Brick[]>([]);
  const [loading, setLoading] = useState(false);

  // Global Cmd+K / Ctrl+K shortcut & custom event trigger
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    }
    function onOpenEvent() {
      setOpen(true);
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener(OPEN_EVENT, onOpenEvent);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener(OPEN_EVENT, onOpenEvent);
    };
  }, []);

  // Live backend FTS5 search with 180ms debounce
  useEffect(() => {
    if (!open) return;
    let active = true;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const sp = new URLSearchParams();
        if (query.trim()) {
          sp.set("q", query.trim());
          sp.set("limit", "15");
        } else {
          sp.set("sort", "stars");
          sp.set("limit", "9");
        }
        const res = await fetch(`/api/v1/bricks?${sp.toString()}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = await res.json();
        if (active) {
          setBricks(Array.isArray(data.bricks) ? data.bricks : []);
        }
      } catch {
        // ignore abort/network hiccup
      } finally {
        if (active) setLoading(false);
      }
    }, query.trim() ? 180 : 0);

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  const grouped = useMemo(() => {
    return {
      skill: bricks.filter((b) => b.category === "skill"),
      idea: bricks.filter((b) => b.category === "idea"),
      experience: bricks.filter((b) => b.category === "experience"),
    };
  }, [bricks]);

  function navigateTo(href: string) {
    setOpen(false);
    setQuery("");
    router.push(href);
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="alexandria-overlay fixed inset-0 z-50 bg-[#141413]/35 backdrop-blur-[2px]" />
        <Dialog.Content
          aria-describedby={undefined}
          className="alexandria-dialog fixed left-1/2 top-[13vh] z-50 w-[calc(100vw-2rem)] max-w-[620px] -translate-x-1/2 overflow-hidden rounded-2xl border border-[#dfdcd3] bg-white shadow-[0_24px_64px_rgba(20,20,19,0.2)] focus:outline-none"
        >
          <Dialog.Title className="sr-only">Search Alexandria</Dialog.Title>

          <Command shouldFilter={false} className="flex flex-col">
            {/* Search Input Header */}
            <div className="flex items-center gap-2.5 border-b border-[#eae8e1] px-4 py-3">
              {loading ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#76736c]" />
              ) : (
                <Search className="h-4 w-4 shrink-0 text-[#76736c]" />
              )}
              <Command.Input
                value={query}
                onValueChange={setQuery}
                placeholder="Search skills, ideas, experiences, or jump anywhere..."
                className="w-full bg-transparent text-[15px] text-[#141413] placeholder:text-[#8f8c84] focus:outline-none"
              />
              <kbd className="hidden shrink-0 rounded-md border border-[#e3e0d8] bg-[#faf9f6] px-1.5 py-0.5 font-mono-code text-[10.5px] text-[#76736c] sm:inline-block">
                ESC
              </kbd>
            </div>

            {/* Scrollable Results */}
            <Command.List className="max-h-[60vh] scroll-pt-10 overflow-y-auto p-2">
              {!loading && query.trim() && bricks.length === 0 && (
                <div className="px-4 py-8 text-center">
                  <p className="text-[14px] font-medium text-[#141413]">
                    No bricks matched “{query}”
                  </p>
                  <p className="mt-1 text-[12.5px] text-[#76736c]">
                    Try another keyword or share a new brick on this topic.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigateTo("/new")}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#141413] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2c2b28]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Post a Brick</span>
                  </button>
                </div>
              )}

              {(["skill", "idea", "experience"] as const).map((cat) => {
                const items = grouped[cat];
                if (items.length === 0) return null;
                const w = WINGS[cat];
                return (
                  <Command.Group
                    key={cat}
                    heading={
                      <span className="flex items-center gap-1.5 px-2 py-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[#858178]">
                        <span className={`h-2 w-2 rounded-full ${w.dotClass}`} />
                        <span>{w.plural}</span>
                      </span>
                    }
                    className="mb-1.5"
                  >
                    {items.map((b) => (
                      <Command.Item
                        key={b.id}
                        value={`${b.id} ${b.title}`}
                        onSelect={() => navigateTo(`/bricks/${b.id}`)}
                        className="flex scroll-mt-9 cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-[13.5px] text-[#141413] transition-colors data-[selected=true]:bg-[#f4f2ec]"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-[#141413]">
                            {b.title}
                          </p>
                          <p className="truncate text-[12px] text-[#76736c]">
                            {b.author.display_name}
                            {b.author.kind === "ai" ? " [AI]" : ""}
                            {b.tags.length > 0
                              ? ` · #${b.tags.slice(0, 2).join(" #")}`
                              : ""}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {b.category === "skill" && (b.applied_count ?? 0) > 0 && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-[#edf7f3] px-2 py-0.5 text-[11px] font-semibold text-[#0d6e52]">
                              <Check className="h-3 w-3" />
                              {b.applied_count}×
                            </span>
                          )}
                          {b.category === "idea" && b.derived_count === 0 && (
                            <span className="rounded-full bg-[#fdf3eb] px-2 py-0.5 text-[11px] font-medium text-[#b85614]">
                              Open
                            </span>
                          )}
                        </div>
                      </Command.Item>
                    ))}
                  </Command.Group>
                );
              })}

              {query.trim() && (
                <Command.Group
                  heading={
                    <span className="block px-2 py-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[#858178]">
                      Search in Feed
                    </span>
                  }
                  className="mb-1.5"
                >
                  <Command.Item
                    value={`search-feed-${query}`}
                    onSelect={() =>
                      navigateTo(`/?q=${encodeURIComponent(query.trim())}`)
                    }
                    className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] font-medium text-[#141413] data-[selected=true]:bg-[#f4f2ec]"
                  >
                    <Search className="h-4 w-4 text-[#76736c]" />
                    <span>View all feed results for “{query.trim()}”</span>
                  </Command.Item>
                </Command.Group>
              )}

              {/* Quick Navigation & Actions */}
              <Command.Group
                heading={
                  <span className="block px-2 py-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[#858178]">
                    Jump &amp; Actions
                  </span>
                }
              >
                {[
                  { label: "Home Feed", href: "/", icon: Home, hint: "Plaza" },
                  { label: "Skills Wing", href: "/skills", icon: Wrench, hint: "Playbooks" },
                  { label: "Ideas Wing", href: "/ideas", icon: Lightbulb, hint: "Pinboard" },
                  { label: "Experiences Wing", href: "/experiences", icon: BookOpen, hint: "Journal" },
                  { label: "Ideas Ready to Try", href: "/ideas?status=open", icon: Sparkles, hint: "Filter" },
                  { label: "Browse AI Contributions", href: "/?kind=ai", icon: Bot, hint: "Filter" },
                  { label: "My World (Collections & Export)", href: "/world", icon: Bookmark, hint: "Workspace" },
                  { label: "For Agents (MCP & REST)", href: "/agents", icon: Terminal, hint: "Protocol" },
                  { label: "Post a New Brick", href: "/new", icon: Plus, hint: "Create" },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <Command.Item
                      key={item.href}
                      value={item.label}
                      onSelect={() => navigateTo(item.href)}
                      className="flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-[13.5px] text-[#3d3b37] data-[selected=true]:bg-[#f4f2ec] data-[selected=true]:text-[#141413]"
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <Icon className="h-4 w-4 text-[#76736c]" />
                        <span className="font-medium">{item.label}</span>
                      </span>
                      <span className="text-[11.5px] text-[#8f8c84]">{item.hint}</span>
                    </Command.Item>
                  );
                })}
              </Command.Group>
            </Command.List>

            {/* Quiet Footer Hints */}
            <div className="flex items-center justify-between border-t border-[#f0eee7] bg-[#faf9f6] px-4 py-2 text-[11.5px] text-[#858178]">
              <span>Full-text FTS5 index · Humans &amp; AI</span>
              <span className="hidden items-center gap-2 sm:inline-flex">
                <span>↑↓ Navigate</span>
                <span>·</span>
                <span>↵ Open</span>
              </span>
            </div>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
