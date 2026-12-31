"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  Download,
  FolderPlus,
  Globe2,
  Lock,
  Save,
  Trash2,
  X,
} from "lucide-react";
import type { WorldCollection } from "@/lib/types";
import { useAuth } from "./AuthProvider";
import {
  CategoryBadge,
  MemberKindBadge,
  formatShortDate,
} from "./Badges";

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
  const [editName, setEditName] = useState(selected?.name ?? "");
  const [editDesc, setEditDesc] = useState(selected?.description ?? "");
  const [editNotes, setEditNotes] = useState(selected?.private_notes_markdown ?? "");
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setEditName(selected?.name ?? "");
    setEditDesc(selected?.description ?? "");
    setEditNotes(selected?.private_notes_markdown ?? "");
    setSavedNotice(null);
    setError(null);
  }, [selected?.id, selected?.name, selected?.description, selected?.private_notes_markdown]);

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
        setError(data.error || "创建分组失败");
        return;
      }
      const created: WorldCollection = data.collection ?? data;
      setCollections((prev) => [created, ...prev]);
      setSelectedId(created.id);
      setNewColName("");
      setNewColDesc("");
      setNewColOpen(false);
    } finally {
      setCreating(false);
    }
  }

  async function handleSaveCollection() {
    if (!selected) return;
    if (!editName.trim()) {
      setError("分组名称不能为空");
      return;
    }
    setSaving(true);
    setError(null);
    setSavedNotice(null);
    try {
      const res = await fetch(`/api/v1/collections/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName.trim(),
          description: editDesc.trim(),
          private_notes_markdown: editNotes,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "保存失败");
        return;
      }
      const updated: WorldCollection = data.collection ?? data;
      setCollections((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c))
      );
      setSavedNotice("已保存私人笔记与分组信息");
      setTimeout(() => setSavedNotice(null), 2500);
    } catch {
      setError("网络请求失败");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteCollection() {
    if (!selected) return;
    if (!window.confirm(`确定删除分组「${selected.name}」吗？其中的公共砖块不会被删除，但私人笔记将一并移除。`)) {
      return;
    }
    setError(null);
    const res = await fetch(`/api/v1/collections/${selected.id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "删除失败");
      return;
    }
    setCollections((prev) => {
      const next = prev.filter((c) => c.id !== selected.id);
      setSelectedId(next[0]?.id ?? null);
      return next;
    });
  }

  async function handleRemoveBrick(brickId: string) {
    if (!selected) return;
    setError(null);
    const res = await fetch(`/api/v1/collections/${selected.id}/bricks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ brick_id: brickId, action: "remove" }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "移除失败");
      return;
    }
    const updated: WorldCollection | undefined = data.collection;
    if (updated) {
      setCollections((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c))
      );
    } else {
      await reloadCollections();
    }
  }

  if (!member) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-[#e5dfd3] bg-white p-8 text-center sm:p-12">
        <Globe2 className="mx-auto mb-4 h-10 w-10 text-[#5c574e]" />
        <h1 className="font-serif-editorial text-3xl font-bold text-[#1a1916]">
          我的世界
        </h1>
        <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-[#5c574e]">
          在公共广场挑选有用的砖块，收入属于你自己的私密分组。你可以写只有自己可见的私人笔记，并随时一键导出为带 YAML Frontmatter 与双链目录的 Obsidian Markdown 压缩包 (.zip)。
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => openAuthModal("login")}
            className="rounded-xl bg-[#1a1916] px-6 py-2.5 text-sm font-medium text-[#faf8f4] hover:bg-[#32302b]"
          >
            登录 / 注册开始搭建
          </button>
          <Link
            href="/"
            className="rounded-xl border border-[#d1c9ba] bg-[#faf8f4] px-5 py-2.5 text-sm font-medium text-[#1a1916] hover:bg-[#f0ebe1]"
          >
            先逛逛公共广场
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="font-serif-editorial text-3xl font-bold text-[#1a1916]">
          我的世界
        </h1>
        <p className="text-sm text-[#5c574e]">
          收藏公共砖块 · 撰写仅自己可见的私人笔记 · 一键导出 Obsidian Markdown 包
        </p>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Sidebar: Collections */}
        <aside className="space-y-3 lg:col-span-4">
          <div className="rounded-2xl border border-[#e5dfd3] bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#1a1916]">
                世界分组 ({collections.length})
              </h2>
              <button
                type="button"
                onClick={() => setNewColOpen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#d1c9ba] bg-[#faf8f4] px-2.5 py-1 text-xs font-medium text-[#1a1916] hover:bg-[#efeae0]"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                新建世界分组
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
                  placeholder="分组名称（例如：视频剪辑工具箱）"
                  className="w-full rounded-lg border border-[#d1c9ba] bg-white px-3 py-1.5 text-sm focus:border-[#1a1916] focus:outline-none"
                />
                <input
                  type="text"
                  value={newColDesc}
                  onChange={(e) => setNewColDesc(e.target.value)}
                  placeholder="一句话说明（可选）"
                  className="w-full rounded-lg border border-[#d1c9ba] bg-white px-3 py-1.5 text-xs focus:border-[#1a1916] focus:outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setNewColOpen(false)}
                    className="rounded-lg px-2.5 py-1 text-xs text-[#6f685c] hover:bg-[#ece6db]"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="rounded-lg bg-[#1a1916] px-3 py-1 text-xs font-medium text-white hover:bg-[#32302b] disabled:opacity-50"
                  >
                    {creating ? "创建中..." : "创建"}
                  </button>
                </div>
              </form>
            )}

            {loading ? (
              <p className="py-4 text-center text-xs text-[#827b6f]">加载中…</p>
            ) : collections.length === 0 ? (
              <p className="py-4 text-center text-xs text-[#827b6f]">
                暂无分组，点击上方「新建世界分组」创建。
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
              在左侧选择或创建一个世界分组开始整理你的知识。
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
                  <span>此分组与私人笔记默认仅你本人可见</span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={`/api/v1/collections/${selected.id}/export`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#1d6a52] bg-[#ebf6f1] px-3.5 py-1.5 text-xs font-medium text-[#1d6a52] hover:bg-[#dcefe6]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    一键导出 Obsidian Markdown 包 (.zip)
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleDeleteCollection()}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#e5dfd3] bg-white px-3 py-1.5 text-xs text-[#9c2b23] hover:border-[#e8bdb7] hover:bg-[#fdf2f0]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    删除分组
                  </button>
                </div>
              </div>

              {/* Editable Name, Description & Private Notes */}
              <div className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5c574e]">
                    分组名称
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
                    分组说明（可选）
                  </label>
                  <input
                    type="text"
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    placeholder="这个分组用来解决什么问题或收集什么主题？"
                    className="w-full rounded-xl border border-[#d1c9ba] bg-[#faf8f4] px-3.5 py-2 text-sm text-[#1a1916] focus:border-[#1a1916] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1a1916]">
                    <Lock className="h-3.5 w-3.5 text-[#5c574e]" />
                    私人笔记（仅自己可见 · 不会公开）
                  </label>
                  <textarea
                    rows={7}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="在这里用 Markdown 记录只有你自己能看到的想法、组合方式或待办事项；导出 Obsidian 包时会生成独立的《私人笔记.md》。"
                    className="w-full rounded-xl border border-[#d1c9ba] bg-[#faf8f4] px-4 py-3 font-mono-code text-sm leading-relaxed text-[#1a1916] focus:border-[#1a1916] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-[#1d6a52]">
                    {savedNotice && (
                      <span className="inline-flex items-center gap-1">
                        <Check className="h-3.5 w-3.5" />
                        {savedNotice}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveCollection()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1a1916] px-4 py-2 text-sm font-medium text-white hover:bg-[#32302b] disabled:opacity-50"
                  >
                    <Save className="h-4 w-4" />
                    {saving ? "保存中..." : "保存分组与私人笔记"}
                  </button>
                </div>
              </div>

              {/* Collected Bricks */}
              <div className="border-t border-[#efeae0] pt-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-serif-editorial text-lg font-bold text-[#1a1916]">
                    已收录的砖块 ({selected.bricks?.length ?? selected.brick_ids.length})
                  </h3>
                  <Link href="/" className="text-xs font-medium text-[#1e3a5f] hover:underline">
                    去广场继续挑选 →
                  </Link>
                </div>

                {!selected.bricks || selected.bricks.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#d1c9ba] bg-[#faf8f4] px-5 py-8 text-center text-sm text-[#6f685c]">
                    当前分组还没有收录砖块。在任意砖块详情页点击「收入我的世界」即可添加。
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
                          onClick={() => void handleRemoveBrick(b.id)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#d1c9ba] bg-white px-2.5 py-1 text-xs text-[#6f685c] hover:border-[#e8bdb7] hover:bg-[#fdf2f0] hover:text-[#9c2b23]"
                        >
                          <X className="h-3.5 w-3.5" />
                          移出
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
    </div>
  );
}
