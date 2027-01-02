"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import { toast } from "sonner";
import {
  Check,
  Download,
  FolderPlus,
  Globe2,
  Loader2,
  Lock,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { renderSafeMarkdown } from "@/lib/markdown";
import type { Brick, WorldCollection } from "@/lib/types";
import { useAuth } from "./AuthProvider";
import {
  CategoryBadge,
  MemberKindBadge,
  formatShortDate,
} from "./Badges";

type NoteViewMode = "write" | "split" | "preview";
type SaveStatus = "saved" | "unsaved" | "saving";

export function WorldClient({
  initialCollections,
}: {
  initialCollections: WorldCollection[];
}) {
  const { member, openAuthModal } = useAuth();
  const [collections, setCollections] = useState<WorldCollection[]>(initialCollections);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialCollections[0]?.id ?? null
  );
  const [loading, setLoading] = useState(false);

  // Create collection form
  const [newColOpen, setNewColOpen] = useState(false);
  const [newColName, setNewColName] = useState("");
  const [newColDesc, setNewColDesc] = useState("");
  const [creating, setCreating] = useState(false);

  // Editable fields for selected collection
  const selected = collections.find((c) => c.id === selectedId) ?? null;
  const [loadedCollectionId, setLoadedCollectionId] = useState<string | null>(
    initialCollections[0]?.id ?? null
  );
  const [editName, setEditName] = useState(selected?.name ?? "");
  const [editDesc, setEditDesc] = useState(selected?.description ?? "");
  const [editNotes, setEditNotes] = useState(selected?.private_notes_markdown ?? "");
  const [noteMode, setNoteMode] = useState<NoteViewMode>("write");
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");
  const [error, setError] = useState<string | null>(null);

  // Delete confirmation dialog state
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Auto-save timer and race-guard refs
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeCollectionIdRef = useRef<string | null>(selectedId);
  const savingCollectionIdRef = useRef<string | null>(null);
  const saveRequestSeqRef = useRef(0);

  activeCollectionIdRef.current = selected?.id ?? null;

  const renderedNotesHtml = useMemo(
    () => renderSafeMarkdown(editNotes),
    [editNotes]
  );

  const clearAutoSaveTimer = useCallback(() => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
  }, []);

  // Reset form draft ONLY when switching to a different collection
  useEffect(() => {
    clearAutoSaveTimer();
    setLoadedCollectionId(selected?.id ?? null);
    setEditName(selected?.name ?? "");
    setEditDesc(selected?.description ?? "");
    setEditNotes(selected?.private_notes_markdown ?? "");
    setSaveStatus("saved");
    setError(null);
    setDeleteDialogOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id, clearAutoSaveTimer]);

  // Ensure timers are cleared on unmount
  useEffect(() => {
    return () => clearAutoSaveTimer();
  }, [clearAutoSaveTimer]);

  const saveCollection = useCallback(
    async (
      targetId: string,
      payload: { name: string; description: string; private_notes_markdown: string },
      options: { manual?: boolean } = {}
    ) => {
      const trimmedName = payload.name.trim();
      if (!trimmedName) {
        if (options.manual) {
          setError("Collection name cannot be empty");
          toast.error("Collection name cannot be empty");
        }
        return;
      }

      const requestSeq = ++saveRequestSeqRef.current;
      savingCollectionIdRef.current = targetId;
      if (activeCollectionIdRef.current === targetId) {
        setSaving(true);
        setSaveStatus("saving");
        if (options.manual) setError(null);
      }

      try {
        const res = await fetch(`/api/v1/collections/${targetId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: trimmedName,
            description: payload.description.trim(),
            private_notes_markdown: payload.private_notes_markdown,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const msg = data.error || "Failed to save collection";
          if (activeCollectionIdRef.current === targetId) {
            setError(msg);
            setSaveStatus("unsaved");
          }
          toast.error(msg);
          return;
        }
        const updated: WorldCollection = data.collection ?? data;
        setCollections((prev) =>
          prev.map((c) =>
            c.id === updated.id
              ? {
                  ...c,
                  name: updated.name,
                  description: updated.description,
                  private_notes_markdown: updated.private_notes_markdown,
                  updated_at: updated.updated_at,
                }
              : c
          )
        );
        if (
          activeCollectionIdRef.current === targetId &&
          saveRequestSeqRef.current === requestSeq
        ) {
          setError(null);
          setSaveStatus("saved");
        }
        if (options.manual) {
          toast.success("Collection saved");
        }
      } catch {
        if (activeCollectionIdRef.current === targetId) {
          setError("Network request failed");
          setSaveStatus("unsaved");
        }
        toast.error("Network request failed");
      } finally {
        if (saveRequestSeqRef.current === requestSeq) {
          savingCollectionIdRef.current = null;
          setSaving(false);
        }
      }
    },
    []
  );

  // 1.2s debounced auto-save for the active collection
  useEffect(() => {
    if (!selected || loadedCollectionId !== selected.id) return;

    clearAutoSaveTimer();

    const trimmedName = editName.trim();
    const trimmedDesc = editDesc.trim();
    const dirty =
      trimmedName !== selected.name ||
      trimmedDesc !== selected.description ||
      editNotes !== selected.private_notes_markdown;

    if (!dirty) {
      if (savingCollectionIdRef.current !== selected.id) {
        setSaveStatus("saved");
      }
      return;
    }

    setSaveStatus("unsaved");

    if (!trimmedName) {
      return;
    }

    const targetId = selected.id;
    const payload = {
      name: editName,
      description: editDesc,
      private_notes_markdown: editNotes,
    };

    autoSaveTimerRef.current = setTimeout(() => {
      autoSaveTimerRef.current = null;
      if (activeCollectionIdRef.current !== targetId) return;
      void saveCollection(targetId, payload, { manual: false });
    }, 1200);

    return () => {
      clearAutoSaveTimer();
    };
  }, [
    selected?.id,
    selected?.name,
    selected?.description,
    selected?.private_notes_markdown,
    loadedCollectionId,
    editName,
    editDesc,
    editNotes,
    clearAutoSaveTimer,
    saveCollection,
  ]);

  const reloadCollections = useCallback(async () => {
    if (!member) return;
    setLoading(true);
    try {
      const res = await fetch("/api/v1/collections", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const list: WorldCollection[] = Array.isArray(data.collections)
          ? data.collections
          : [];
        setCollections(list);
        setSelectedId((prev) =>
          prev && list.some((c) => c.id === prev) ? prev : list[0]?.id ?? null
        );
      }
    } finally {
      setLoading(false);
    }
  }, [member]);

  useEffect(() => {
    if (member && collections.length === 0) {
      void reloadCollections();
    }
  }, [member, collections.length, reloadCollections]);

  async function handleCreateCollection(e: React.FormEvent) {
    e.preventDefault();
    if (!newColName.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/collections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newColName.trim(),
          description: newColDesc.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data.error || "Failed to create collection";
        setError(msg);
        toast.error(msg);
        return;
      }
      const created: WorldCollection = data.collection ?? data;
      clearAutoSaveTimer();
      setCollections((prev) => [created, ...prev]);
      setSelectedId(created.id);
      setNewColName("");
      setNewColDesc("");
      setNewColOpen(false);
      toast.success(`Created “${created.name}”`);
    } catch {
      const msg = "Network request failed";
      setError(msg);
      toast.error(msg);
    } finally {
      setCreating(false);
    }
  }

  async function handleSaveCollection() {
    if (!selected) return;
    clearAutoSaveTimer();
    await saveCollection(
      selected.id,
      {
        name: editName,
        description: editDesc,
        private_notes_markdown: editNotes,
      },
      { manual: true }
    );
  }

  async function handleConfirmDeleteCollection() {
    if (!selected) return;
    const target = selected;
    clearAutoSaveTimer();
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/collections/${target.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        const msg = data.error || "Failed to delete collection";
        setError(msg);
        toast.error(msg);
        return;
      }
      setDeleteDialogOpen(false);
      setCollections((prev) => {
        const next = prev.filter((c) => c.id !== target.id);
        setSelectedId((prevId) => (prevId === target.id ? next[0]?.id ?? null : prevId));
        return next;
      });
      toast.success(`Deleted “${target.name}”`);
    } catch {
      const msg = "Network request failed";
      setError(msg);
      toast.error(msg);
    } finally {
      setDeleting(false);
    }
  }

  async function handleRestoreBrick(collectionId: string, brick: Brick) {
    // Optimistically re-add brick
    setCollections((prev) =>
      prev.map((c) => {
        if (c.id !== collectionId) return c;
        const nextIds = c.brick_ids.includes(brick.id)
          ? c.brick_ids
          : [brick.id, ...c.brick_ids];
        const nextBricks = c.bricks
          ? c.bricks.some((b) => b.id === brick.id)
            ? c.bricks
            : [brick, ...c.bricks]
          : [brick];
        return { ...c, brick_ids: nextIds, bricks: nextBricks };
      })
    );

    try {
      const res = await fetch(`/api/v1/collections/${collectionId}/bricks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brick_id: brick.id, action: "add" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to restore brick");
      }
      const updated: WorldCollection | undefined = data.collection;
      if (updated) {
        setCollections((prev) =>
          prev.map((c) =>
            c.id === updated.id
              ? {
                  ...c,
                  brick_ids: updated.brick_ids,
                  bricks: updated.bricks,
                  updated_at: updated.updated_at,
                }
              : c
          )
        );
      }
      toast.success(`Restored “${brick.title}”`);
    } catch (err) {
      // Rollback optimistic restore
      setCollections((prev) =>
        prev.map((c) => {
          if (c.id !== collectionId) return c;
          return {
            ...c,
            brick_ids: c.brick_ids.filter((id) => id !== brick.id),
            bricks: c.bricks?.filter((b) => b.id !== brick.id),
          };
        })
      );
      const msg = err instanceof Error ? err.message : "Failed to restore brick";
      setError(msg);
      toast.error(msg);
    }
  }

  async function handleRemoveBrick(brick: Brick) {
    if (!selected) return;
    const targetCollectionId = selected.id;
    setError(null);

    // Optimistic removal
    setCollections((prev) =>
      prev.map((c) => {
        if (c.id !== targetCollectionId) return c;
        return {
          ...c,
          brick_ids: c.brick_ids.filter((id) => id !== brick.id),
          bricks: c.bricks?.filter((b) => b.id !== brick.id),
        };
      })
    );

    try {
      const res = await fetch(`/api/v1/collections/${targetCollectionId}/bricks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brick_id: brick.id, action: "remove" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to remove brick");
      }
      const updated: WorldCollection | undefined = data.collection;
      if (updated) {
        setCollections((prev) =>
          prev.map((c) =>
            c.id === updated.id
              ? {
                  ...c,
                  brick_ids: updated.brick_ids,
                  bricks: updated.bricks,
                  updated_at: updated.updated_at,
                }
              : c
          )
        );
      } else {
        await reloadCollections();
      }
      toast.success(`Removed “${brick.title}”`, {
        action: {
          label: "Undo",
          onClick: () => {
            void handleRestoreBrick(targetCollectionId, brick);
          },
        },
      });
    } catch (err) {
      // Rollback optimistic removal
      setCollections((prev) =>
        prev.map((c) => {
          if (c.id !== targetCollectionId) return c;
          const nextIds = c.brick_ids.includes(brick.id)
            ? c.brick_ids
            : [brick.id, ...c.brick_ids];
          const nextBricks = c.bricks
            ? c.bricks.some((b) => b.id === brick.id)
              ? c.bricks
              : [brick, ...c.bricks]
            : [brick];
          return { ...c, brick_ids: nextIds, bricks: nextBricks };
        })
      );
      const msg = err instanceof Error ? err.message : "Failed to remove brick";
      setError(msg);
      toast.error(msg);
    }
  }

  if (!member) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-[#e5dfd3] bg-white p-8 text-center sm:p-12">
        <Globe2 className="mx-auto mb-4 h-10 w-10 text-[#5c574e]" />
        <h1 className="font-serif-editorial text-3xl font-bold text-[#1a1916]">
          My World
        </h1>
        <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-[#5c574e]">
          Collect useful bricks from the public library into your own private collections. Write private notes visible only to you, and export anytime as an Obsidian-ready Markdown bundle (.zip) with YAML frontmatter and wikilinks.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => openAuthModal("login")}
            className="rounded-xl bg-[#1a1916] px-6 py-2.5 text-sm font-medium text-[#faf8f4] hover:bg-[#32302b]"
          >
            Sign In / Register to Start
          </button>
          <Link
            href="/"
            className="rounded-xl border border-[#d1c9ba] bg-[#faf8f4] px-5 py-2.5 text-sm font-medium text-[#1a1916] hover:bg-[#f0ebe1]"
          >
            Browse the Library
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="font-serif-editorial text-3xl font-bold text-[#1a1916]">
          My World
        </h1>
        <p className="text-sm text-[#5c574e]">
          Curate public bricks · Write private notes · One-click Obsidian Markdown export
        </p>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Sidebar: Collections */}
        <aside className="space-y-3 lg:col-span-4">
          <div className="rounded-2xl border border-[#e5dfd3] bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#1a1916]">
                Collections ({collections.length})
              </h2>
              <button
                type="button"
                onClick={() => setNewColOpen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#d1c9ba] bg-[#faf8f4] px-2.5 py-1 text-xs font-medium text-[#1a1916] hover:bg-[#efeae0]"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                New Collection
              </button>
            </div>

            {newColOpen && (
              <form
                onSubmit={handleCreateCollection}
                className="mb-3 space-y-2.5 rounded-xl border border-[#d9d2c4] bg-[#faf8f4] p-3"
              >
                <input
                  type="text"
                  required
                  value={newColName}
                  onChange={(e) => setNewColName(e.target.value)}
                  placeholder="Collection name (e.g. Video Editing Toolkit)"
                  className="w-full rounded-lg border border-[#d1c9ba] bg-white px-3 py-1.5 text-sm focus:border-[#1a1916] focus:outline-none"
                />
                <input
                  type="text"
                  value={newColDesc}
                  onChange={(e) => setNewColDesc(e.target.value)}
                  placeholder="Short description (optional)"
                  className="w-full rounded-lg border border-[#d1c9ba] bg-white px-3 py-1.5 text-xs focus:border-[#1a1916] focus:outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setNewColOpen(false)}
                    className="rounded-lg px-2.5 py-1 text-xs text-[#6f685c] hover:bg-[#ece6db]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="rounded-lg bg-[#1a1916] px-3 py-1 text-xs font-medium text-white hover:bg-[#32302b] disabled:opacity-50"
                  >
                    {creating ? "Creating..." : "Create"}
                  </button>
                </div>
              </form>
            )}

            {loading ? (
              <p className="py-4 text-center text-xs text-[#827b6f]">Loading…</p>
            ) : collections.length === 0 ? (
              <p className="py-4 text-center text-xs text-[#827b6f]">
                No collections yet. Click &ldquo;New Collection&rdquo; above to create one.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {collections.map((col) => {
                  const active = col.id === selectedId;
                  return (
                    <li key={col.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(col.id)}
                        className={`w-full rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                          active
                            ? "border-[#1a1916] bg-[#1a1916] text-[#faf8f4]"
                            : "border-transparent bg-[#faf8f4] text-[#1a1916] hover:border-[#d9d2c4]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-medium">{col.name}</span>
                          <span
                            className={`text-xs tabular-nums ${
                              active ? "text-[#d9d2c4]" : "text-[#827b6f]"
                            }`}
                          >
                            {col.brick_ids.length}
                          </span>
                        </div>
                        {col.description && (
                          <p
                            className={`mt-0.5 line-clamp-1 text-xs ${
                              active ? "text-[#d9d2c4]" : "text-[#6f685c]"
                            }`}
                          >
                            {col.description}
                          </p>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>

        {/* Main Pane: Selected Collection */}
        <section className="space-y-6 lg:col-span-8">
          {!selected ? (
            <div className="rounded-2xl border border-dashed border-[#d1c9ba] bg-white p-10 text-center text-sm text-[#6f685c]">
              Select or create a collection on the left to start organizing your knowledge.
            </div>
          ) : (
            <div className="space-y-6 rounded-2xl border border-[#e5dfd3] bg-white p-6">
              {error && (
                <div className="rounded-xl border border-[#e8bdb7] bg-[#fdf2f0] px-4 py-2.5 text-sm text-[#9c2b23]">
                  {error}
                </div>
              )}

              {/* Export & Delete Header */}
              <div className="flex flex-col gap-3 border-b border-[#efeae0] pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="inline-flex items-center gap-1.5 text-xs text-[#6f685c]">
                  <Lock className="h-3.5 w-3.5" />
                  <span>This collection and its private notes are visible only to you</span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={`/api/v1/collections/${selected.id}/export`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#1d6a52] bg-[#ebf6f1] px-3.5 py-1.5 text-xs font-medium text-[#1d6a52] hover:bg-[#dcefe6]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export Obsidian Markdown (.zip)
                  </a>
                  <button
                    type="button"
                    onClick={() => setDeleteDialogOpen(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#e5dfd3] bg-white px-3 py-1.5 text-xs text-[#9c2b23] hover:border-[#e8bdb7] hover:bg-[#fdf2f0]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>

              {/* Editable Name, Description & Private Notes */}
              <div className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5c574e]">
                    Collection Name
                  </label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full rounded-xl border border-[#d1c9ba] bg-[#faf8f4] px-3.5 py-2 font-serif-editorial text-xl font-bold text-[#1a1916] focus:border-[#1a1916] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5c574e]">
                    Description (optional)
                  </label>
                  <input
                    type="text"
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    placeholder="What problem or topic is this collection for?"
                    className="w-full rounded-xl border border-[#d1c9ba] bg-[#faf8f4] px-3.5 py-2 text-sm text-[#1a1916] focus:border-[#1a1916] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <label
                        htmlFor="world-private-notes"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1a1916]"
                      >
                        <Lock className="h-3.5 w-3.5 text-[#5c574e]" />
                        Private Notes (visible only to you · never public)
                      </label>
                      <span className="inline-flex items-center gap-1 text-[11.5px] font-medium">
                        {saveStatus === "saving" ? (
                          <span className="inline-flex items-center gap-1 text-[#7d7a72]">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Saving...
                          </span>
                        ) : saveStatus === "unsaved" ? (
                          <span className="inline-flex items-center gap-1 text-[#b85614]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#b85614]" />
                            Unsaved changes
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#0d6e52]">
                            <Check className="h-3 w-3" strokeWidth={2.5} />
                            All changes saved
                          </span>
                        )}
                      </span>
                    </div>

                    <div
                      role="group"
                      aria-label="Private notes view mode"
                      className="inline-flex items-center rounded-lg border border-[#dfdcd3] bg-[#f7f6f2] p-0.5 text-xs"
                    >
                      {(
                        [
                          { id: "write", label: "Write" },
                          { id: "split", label: "Split" },
                          { id: "preview", label: "Preview" },
                        ] as const
                      ).map((mode) => {
                        const active = noteMode === mode.id;
                        return (
                          <button
                            key={mode.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setNoteMode(mode.id)}
                            className={`rounded-md px-2.5 py-1 transition-all ${
                              active
                                ? "bg-white font-medium text-[#141413] shadow-[0_1px_2px_rgba(20,20,19,0.08)]"
                                : "text-[#6d6a63] hover:text-[#141413]"
                            }`}
                          >
                            {mode.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {noteMode === "write" && (
                    <textarea
                      id="world-private-notes"
                      rows={9}
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      placeholder="Write private Markdown notes, synthesis ideas, or to-dos here; exporting generates a standalone Private Notes.md file."
                      className="w-full rounded-xl border border-[#d1c9ba] bg-[#faf8f4] px-4 py-3 font-mono-code text-sm leading-relaxed text-[#1a1916] focus:border-[#1a1916] focus:bg-white focus:outline-none"
                    />
                  )}

                  {noteMode === "split" && (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <textarea
                        id="world-private-notes"
                        rows={11}
                        value={editNotes}
                        onChange={(e) => setEditNotes(e.target.value)}
                        placeholder="Write private Markdown notes here..."
                        className="w-full rounded-xl border border-[#d1c9ba] bg-[#faf8f4] px-4 py-3 font-mono-code text-sm leading-relaxed text-[#1a1916] focus:border-[#1a1916] focus:bg-white focus:outline-none"
                      />
                      <div className="max-h-[360px] min-h-[220px] overflow-y-auto rounded-xl border border-[#d1c9ba] bg-[#faf8f4] px-4 py-3">
                        {editNotes.trim() ? (
                          <div
                            className="alexandria-prose text-[15px] leading-relaxed"
                            dangerouslySetInnerHTML={{ __html: renderedNotesHtml }}
                          />
                        ) : (
                          <p className="text-sm italic text-[#827b6f]">
                            Live Markdown preview will appear here as you type.
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {noteMode === "preview" && (
                    <div className="min-h-[220px] rounded-xl border border-[#d1c9ba] bg-[#faf8f4] px-5 py-4">
                      {editNotes.trim() ? (
                        <div
                          className="alexandria-prose text-[15.5px] leading-relaxed"
                          dangerouslySetInnerHTML={{ __html: renderedNotesHtml }}
                        />
                      ) : (
                        <p className="text-sm italic text-[#827b6f]">
                          Nothing to preview yet. Switch to Write or Split to start taking private notes.
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-3">
                  <button
                    type="button"
                    disabled={saving || !editName.trim()}
                    onClick={() => void handleSaveCollection()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1a1916] px-4 py-2 text-sm font-medium text-white hover:bg-[#32302b] disabled:opacity-50"
                  >
                    <Save className="h-4 w-4" />
                    {saving ? "Saving..." : "Save Collection & Notes"}
                  </button>
                </div>
              </div>

              {/* Collected Bricks */}
              <div className="border-t border-[#efeae0] pt-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-serif-editorial text-lg font-bold text-[#1a1916]">
                    Collected Bricks ({selected.bricks?.length ?? selected.brick_ids.length})
                  </h3>
                  <Link href="/" className="text-xs font-medium text-[#1e3a5f] hover:underline">
                    Browse more bricks →
                  </Link>
                </div>

                {!selected.bricks || selected.bricks.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#d1c9ba] bg-[#faf8f4] px-5 py-8 text-center text-sm text-[#6f685c]">
                    No bricks in this collection yet. Click &ldquo;Save to My World&rdquo; on any brick page to add it.
                  </div>
                ) : (
                  <ul className="space-y-2.5">
                    {selected.bricks.map((b) => (
                      <li
                        key={b.id}
                        className="flex flex-col gap-3 rounded-xl border border-[#e5dfd3] bg-[#faf8f4] p-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <CategoryBadge category={b.category} showEn={false} />
                            <MemberKindBadge kind={b.author.kind} />
                            <span className="text-xs text-[#827b6f]">
                              @{b.author.handle} · {formatShortDate(b.created_at)}
                            </span>
                          </div>
                          <Link
                            href={`/bricks/${b.id}`}
                            className="block truncate font-serif-editorial text-base font-bold text-[#1a1916] hover:text-[#1e3a5f]"
                          >
                            {b.title}
                          </Link>
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleRemoveBrick(b)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#d1c9ba] bg-white px-2.5 py-1 text-xs text-[#6f685c] hover:border-[#e8bdb7] hover:bg-[#fdf2f0] hover:text-[#9c2b23]"
                        >
                          <X className="h-3.5 w-3.5" />
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Delete Collection Confirmation Dialog */}
      <Dialog.Root
        open={deleteDialogOpen}
        onOpenChange={(open) => {
          if (!deleting) setDeleteDialogOpen(open);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="alexandria-overlay fixed inset-0 z-50 bg-[#141413]/35 backdrop-blur-[2px]" />
          <Dialog.Content className="alexandria-dialog fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-[#dfdcd3] bg-white p-6 shadow-[0_24px_64px_rgba(20,20,19,0.2)] focus:outline-none">
            <Dialog.Title className="font-serif-editorial text-xl font-bold text-[#1a1916]">
              Delete collection “{selected?.name ?? ""}”
            </Dialog.Title>
            <Dialog.Description className="mt-2.5 text-sm leading-relaxed text-[#5c574e]">
              Public bricks inside this collection will not be deleted, but your private notes and organization for this collection will be permanently removed.
            </Dialog.Description>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <Dialog.Close asChild>
                <button
                  type="button"
                  disabled={deleting}
                  className="rounded-lg border border-[#d1c9ba] bg-[#faf8f4] px-4 py-2 text-sm font-medium text-[#1a1916] hover:bg-[#efeae0] disabled:opacity-50"
                >
                  Cancel
                </button>
              </Dialog.Close>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDeleteCollection()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#9c2b23] px-4 py-2 text-sm font-medium text-white hover:bg-[#82221b] disabled:opacity-50"
              >
                {deleting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete collection
                  </>
                )}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
