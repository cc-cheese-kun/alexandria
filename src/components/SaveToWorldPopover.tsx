"use client";

import React, { useCallback, useState } from "react";
import Link from "next/link";
import * as Popover from "@radix-ui/react-popover";
import { Bookmark, Check, FolderPlus, Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";
import type { WorldCollection } from "@/lib/types";
import { useAuth } from "./AuthProvider";

interface SaveToWorldPopoverProps {
  brickId: string;
  initialSaved?: boolean;
  variant?: "feed" | "detail";
  onSavedChange?: (saved: boolean) => void;
}

/**
 * Accessible, viewport-aware Popover for saving any brick into "My World" collections,
 * with optimistic toggle, Undo toast, and inline "New collection" creation.
 */
export function SaveToWorldPopover({
  brickId,
  initialSaved = false,
  variant = "feed",
  onSavedChange,
}: SaveToWorldPopoverProps) {
  const { member, openAuthModal } = useAuth();
  const [open, setOpen] = useState(false);
  const [savedAny, setSavedAny] = useState(Boolean(initialSaved));
  const [collections, setCollections] = useState<WorldCollection[]>([]);
  const [loading, setLoading] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Inline create collection state
  const [creatingOpen, setCreatingOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);

  const loadCollections = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/collections", { cache: "no-store" });
      if (res.status === 401) {
        setOpen(false);
        openAuthModal("login");
        return;
      }
      if (!res.ok) throw new Error("Failed to load collections");
      const data = await res.json();
      const list: WorldCollection[] = Array.isArray(data.collections)
        ? data.collections
        : [];
      setCollections(list);
      const nextSaved = list.some((c) => c.brick_ids.includes(brickId));
      setSavedAny(nextSaved);
      onSavedChange?.(nextSaved);
    } catch {
      toast.error("Could not load your collections.");
    } finally {
      setLoading(false);
    }
  }, [brickId, onSavedChange, openAuthModal]);

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen && !member) {
      openAuthModal("login");
      return;
    }
    setOpen(nextOpen);
    if (nextOpen) {
      setCreatingOpen(false);
      void loadCollections();
    }
  }

  async function toggleCollection(col: WorldCollection, forceAction?: "add" | "remove") {
    const alreadyIn = col.brick_ids.includes(brickId);
    const action = forceAction ?? (alreadyIn ? "remove" : "add");

    // Optimistic update
    const prevCollections = collections;
    const optimistic = collections.map((c) => {
      if (c.id !== col.id) return c;
      const nextIds =
        action === "add"
          ? Array.from(new Set([...c.brick_ids, brickId]))
          : c.brick_ids.filter((id) => id !== brickId);
      return { ...c, brick_ids: nextIds };
    });
    setCollections(optimistic);
    const optimisticSaved = optimistic.some((c) => c.brick_ids.includes(brickId));
    setSavedAny(optimisticSaved);
    onSavedChange?.(optimisticSaved);
    setTogglingId(col.id);

    try {
      const res = await fetch(`/api/v1/collections/${col.id}/bricks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brick_id: brickId, action }),
      });
      if (!res.ok) throw new Error("Update failed");
      const data = await res.json();
      if (data.collection) {
        setCollections((prev) => {
          const next = prev.map((c) => (c.id === col.id ? data.collection : c));
          const nowSaved = next.some((c) => c.brick_ids.includes(brickId));
          setSavedAny(nowSaved);
          onSavedChange?.(nowSaved);
          return next;
        });
      }

      if (!forceAction) {
        toast.success(
          action === "add"
            ? `Saved to “${col.name}”`
            : `Removed from “${col.name}”`,
          {
            action: {
              label: "Undo",
              onClick: () => {
                void toggleCollection(col, action === "add" ? "remove" : "add");
              },
            },
          }
        );
      }
    } catch {
      // Rollback
      setCollections(prevCollections);
      const rolledSaved = prevCollections.some((c) => c.brick_ids.includes(brickId));
      setSavedAny(rolledSaved);
      onSavedChange?.(rolledSaved);
      toast.error("Failed to update collection.");
    } finally {
      setTogglingId(null);
    }
  }

  async function handleCreateAndSave(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed || creating) return;
    setCreating(true);
    try {
      const createRes = await fetch("/api/v1/collections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed, description: "" }),
      });
      const createData = await createRes.json().catch(() => ({}));
      if (!createRes.ok) {
        throw new Error(createData.error || "Could not create collection");
      }
      const created: WorldCollection = createData.collection ?? createData;

      // Immediately add current brick to the newly created collection
      const addRes = await fetch(`/api/v1/collections/${created.id}/bricks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brick_id: brickId, action: "add" }),
      });
      const addData = await addRes.json().catch(() => ({}));
      const finalCol: WorldCollection = addData.collection ?? {
        ...created,
        brick_ids: [brickId],
      };

      setCollections((prev) => [finalCol, ...prev]);
      setSavedAny(true);
      onSavedChange?.(true);
      setNewName("");
      setCreatingOpen(false);
      toast.success(`Created “${finalCol.name}” & saved brick`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create collection");
    } finally {
      setCreating(false);
    }
  }

  const triggerClass =
    variant === "detail"
      ? `inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-[14px] font-medium transition-colors ${
          savedAny
            ? "border-[#141413] bg-[#f7f6f2] text-[#141413]"
            : "border-[#dfddd5] bg-white text-[#3d3b37] hover:bg-[#f7f6f2]"
        }`
      : `inline-flex items-center gap-1 rounded-full px-2 py-1 font-medium transition-colors ${
          savedAny
            ? "bg-[#f2f0ea] text-[#141413]"
            : "hover:bg-[#f2f0ea] hover:text-[#141413]"
        }`;

  return (
    <Popover.Root open={open} onOpenChange={handleOpenChange}>
      <Popover.Trigger asChild>
        <button type="button" className={triggerClass}>
          <Bookmark
            className={variant === "detail" ? "h-4 w-4" : "h-3.5 w-3.5"}
            fill={savedAny ? "currentColor" : "none"}
          />
          <span>{savedAny ? "Saved" : "Save"}</span>
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={8}
          collisionPadding={12}
          className="alexandria-popover z-50 w-72 rounded-2xl border border-[#dfdcd3] bg-white p-3.5 shadow-[0_12px_32px_rgba(20,20,19,0.12)] focus:outline-none"
        >
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-[13px] font-bold text-[#141413]">
              Save to My World
            </span>
            <Popover.Close asChild>
              <button
                type="button"
                aria-label="Close"
                className="rounded-md p-1 text-[#76736c] hover:bg-[#f4f2ec] hover:text-[#141413]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </Popover.Close>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-5 text-xs text-[#76736c]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Loading collections...</span>
            </div>
          ) : (
            <div className="space-y-1.5">
              {collections.length === 0 && !creatingOpen && (
                <p className="rounded-xl bg-[#faf9f6] px-3 py-2.5 text-center text-xs text-[#6d6a63]">
                  No collections yet. Create one right here:
                </p>
              )}

              {collections.length > 0 && (
                <div className="max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
                  {collections.map((col) => {
                    const has = col.brick_ids.includes(brickId);
                    const busy = togglingId === col.id;
                    return (
                      <button
                        key={col.id}
                        type="button"
                        disabled={busy}
                        onClick={() => void toggleCollection(col)}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-[13px] transition-colors ${
                          has
                            ? "bg-[#141413] font-medium text-white"
                            : "bg-[#faf9f6] text-[#141413] hover:bg-[#f0eee7]"
                        }`}
                      >
                        <span className="truncate">{col.name}</span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          <span
                            className={`text-[11px] tabular-nums ${
                              has ? "text-white/70" : "text-[#858178]"
                            }`}
                          >
                            {col.brick_ids.length}
                          </span>
                          {has ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Plus className="h-3.5 w-3.5 opacity-45" />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Inline Create Collection */}
              {creatingOpen ? (
                <form
                  onSubmit={handleCreateAndSave}
                  className="mt-2 space-y-2 rounded-xl border border-[#e4e1d8] bg-[#faf9f6] p-2.5"
                >
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Collection name..."
                    autoFocus
                    className="w-full rounded-lg border border-[#d6d3ca] bg-white px-2.5 py-1.5 text-[12.5px] text-[#141413] focus:border-[#141413] focus:outline-none"
                  />
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setCreatingOpen(false);
                        setNewName("");
                      }}
                      className="rounded-lg px-2 py-1 text-[11.5px] text-[#6d6a63] hover:bg-[#efede6]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={creating || !newName.trim()}
                      className="rounded-lg bg-[#141413] px-2.5 py-1 text-[11.5px] font-semibold text-white hover:bg-[#2c2b28] disabled:opacity-45"
                    >
                      {creating ? "Saving..." : "Create & Save"}
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setCreatingOpen(true)}
                  className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#d6d3ca] px-3 py-1.5 text-[12px] font-medium text-[#4e4c46] transition-colors hover:border-[#141413] hover:bg-[#faf9f6] hover:text-[#141413]"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                  <span>New collection</span>
                </button>
              )}

              <Link
                href="/world"
                onClick={() => setOpen(false)}
                className="block pt-1.5 text-center text-[11.5px] font-medium text-[#6d6a63] hover:text-[#141413] hover:underline"
              >
                Open My World &amp; Obsidian ZIP →
              </Link>
            </div>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
