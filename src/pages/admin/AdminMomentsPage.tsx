import {
  Bold,
  Code,
  Edit3,
  Eye,
  Heart,
  ImagePlus,
  Italic,
  Link2,
  Lock,
  MessageSquare,
  Music,
  Pin,
  PinOff,
  Plus,
  Quote,
  Search,
  Send,
  Trash2,
  Unlock,
  Upload,
  Video,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AdminStats, MediaType, MomentItem, Visibility } from "../../../shared/types";
import { Pagination } from "../../components/Pagination";
import { ApiError, api } from "../../lib/api";
import { renderMarkdown } from "../../lib/markdown";
import { useSite } from "../../lib/site";
import { formatFullDateTime } from "../../lib/time";

interface DraftMediaItem {
  id?: string;
  type: MediaType;
  url: string;
  storageKey?: string | null;
  width?: number | null;
  height?: number | null;
  alt: string;
}

function readImageDimensions(file: File): Promise<{ width?: number; height?: number }> {
  if (!file.type.startsWith("image/")) return Promise.resolve({});
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ width: img.naturalWidth || undefined, height: img.naturalHeight || undefined });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({});
    };
    img.src = objectUrl;
  });
}

function toDatetimeLocalValue(unixSec?: number): string {
  if (!unixSec) return "";
  const d = new Date(unixSec * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AdminMomentsPage() {
  const { site, tags: allTags, refreshSite, refreshTags } = useSite();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [moments, setMoments] = useState<MomentItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingList, setLoadingList] = useState(true);

  const [filterQ, setFilterQ] = useState("");
  const [filterVis, setFilterVis] = useState<"all" | "public" | "private">("all");
  const [filterTag, setFilterTag] = useState("");

  // Composer state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [content, setContent] = useState("");
  const [previewMode, setPreviewMode] = useState(false);
  const [visibility, setVisibility] = useState<Visibility>("public");
  const [isPinned, setIsPinned] = useState(false);
  const [allowComment, setAllowComment] = useState(true);
  const [customTime, setCustomTime] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [media, setMedia] = useState<DraftMediaItem[]>([]);

  const [showUrlInput, setShowUrlInput] = useState(false);
  const [extType, setExtType] = useState<MediaType>("image");
  const [extUrl, setExtUrl] = useState("");
  const [extAlt, setExtAlt] = useState("");

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [composerMsg, setComposerMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoadingList(true);
    try {
      const [statsRes, listRes] = await Promise.all([
        api.getAdminStats(),
        api.getMoments({
          page,
          pageSize: 10,
          visibility: filterVis,
          q: filterQ.trim() || undefined,
          tag: filterTag || undefined,
        }),
      ]);
      setStats(statsRes);
      setMoments(listRes.items);
      setTotalPages(listRes.totalPages);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingList(false);
    }
  }, [page, filterVis, filterQ, filterTag]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const resetComposer = () => {
    setEditingId(null);
    setContent("");
    setPreviewMode(false);
    setVisibility("public");
    setIsPinned(false);
    setAllowComment(true);
    setCustomTime("");
    setTags([]);
    setTagInput("");
    setMedia([]);
  };

  const startEdit = (m: MomentItem) => {
    setEditingId(m.id);
    setContent(m.content);
    setPreviewMode(false);
    setVisibility(m.visibility);
    setIsPinned(m.isPinned);
    setAllowComment(m.allowComment);
    setCustomTime(toDatetimeLocalValue(m.createdAt));
    setTags(m.tags);
    setMedia(
      m.media.map((x) => ({
        id: x.id,
        type: x.type,
        url: x.url,
        storageKey: x.storageKey,
        width: x.width,
        height: x.height,
        alt: x.alt,
      })),
    );
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const wrapSelection = (before: string, after = "") => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = content.slice(start, end) || "文字";
    const next = content.slice(0, start) + before + selected + after + content.slice(end);
    setContent(next);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    }, 0);
  };

  const addTag = (raw: string) => {
    const clean = raw.trim().replace(/^#/, "");
    if (!clean || tags.includes(clean) || tags.length >= 20) return;
    setTags((prev) => [...prev, clean]);
    setTagInput("");
  };

  const handleUploadFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;
    if (!site.r2Enabled) {
      setShowUrlInput(true);
      setComposerMsg({ type: "err", text: "未绑定 R2 存储桶，请使用「添加外链媒体」" });
      return;
    }

    setUploading(true);
    setComposerMsg(null);
    try {
      for (const file of list) {
        const dims = await readImageDimensions(file);
        const uploaded = await api.uploadMedia(file, dims);
        setMedia((prev) => [
          ...prev,
          {
            type: uploaded.type,
            url: uploaded.url,
            storageKey: uploaded.key,
            width: uploaded.width,
            height: uploaded.height,
            alt: "",
          },
        ]);
      }
    } catch (err) {
      setComposerMsg({
        type: "err",
        text: err instanceof ApiError ? err.message : "上传失败",
      });
    } finally {
      setUploading(false);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const imageFiles: File[] = [];
    for (const item of Array.from(items)) {
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const f = item.getAsFile();
        if (f) imageFiles.push(f);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      void handleUploadFiles(imageFiles);
    }
  };

  const handleAddExternalMedia = () => {
    const trimmed = extUrl.trim();
    if (!trimmed) return;
    if (!trimmed.startsWith("/") && !/^https?:\/\//i.test(trimmed)) {
      setComposerMsg({ type: "err", text: "媒体链接需以 http(s):// 或 / 开头" });
      return;
    }
    setMedia((prev) => [
      ...prev,
      { type: extType, url: trimmed, alt: extAlt.trim() },
    ]);
    setExtUrl("");
    setExtAlt("");
    setShowUrlInput(false);
    setComposerMsg(null);
  };

  const handleSubmit = async () => {
    if (!content.trim() || saving) return;
    setSaving(true);
    setComposerMsg(null);

    const createdAt = customTime
      ? Math.floor(new Date(customTime).getTime() / 1000)
      : undefined;

    const payload = {
      content: content.trim(),
      visibility,
      isPinned,
      allowComment,
      tags,
      media: media.map((m, idx) => ({
        id: m.id,
        type: m.type,
        url: m.url,
        storageKey: m.storageKey ?? null,
        width: m.width ?? null,
        height: m.height ?? null,
        alt: m.alt,
        sortOrder: idx,
      })),
      ...(createdAt && Number.isFinite(createdAt) ? { createdAt } : {}),
    };

    try {
      if (editingId) {
        await api.updateMoment(editingId, payload);
        setComposerMsg({ type: "ok", text: "动态已更新" });
      } else {
        await api.createMoment(payload);
        setComposerMsg({ type: "ok", text: "发布成功！" });
      }
      resetComposer();
      await Promise.all([loadData(), refreshSite(), refreshTags()]);
    } catch (err) {
      setComposerMsg({
        type: "err",
        text: err instanceof ApiError ? err.message : "保存失败",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleQuickPatch = async (
    m: MomentItem,
    patch: { isPinned?: boolean; visibility?: Visibility },
  ) => {
    try {
      await api.patchMoment(m.id, patch);
      await Promise.all([loadData(), refreshSite(), refreshTags()]);
    } catch (err) {
      alert(err instanceof ApiError ? err.message : "操作失败");
    }
  };

  const handleDelete = async (m: MomentItem) => {
    const hasStoredMedia = m.media.some((x) => Boolean(x.storageKey));
    const ok = window.confirm("确定要删除这条动态吗？此操作不可恢复。");
    if (!ok) return;
    let deleteMedia = false;
    if (hasStoredMedia && site.r2Enabled) {
      deleteMedia = window.confirm("是否同时清理该动态关联的 R2 媒体文件？");
    }
    try {
      await api.deleteMoment(m.id, deleteMedia);
      if (editingId === m.id) resetComposer();
      await Promise.all([loadData(), refreshSite(), refreshTags()]);
    } catch (err) {
      alert(err instanceof ApiError ? err.message : "删除失败");
    }
  };

  const previewHtml = useMemo(() => renderMarkdown(content), [content]);

  const suggestedTags = allTags
    .map((t) => t.name)
    .filter((name) => !tags.includes(name) && (!tagInput.trim() || name.includes(tagInput.trim())))
    .slice(0, 8);

  return (
    <div className="space-y-4">
      {/* Stats Strip */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 onload-animation">
          <div className="card-base p-4">
            <div className="text-xs text-50">公开动态</div>
            <div className="text-2xl font-bold text-90 mt-1">{stats.publicMoments}</div>
          </div>
          <div className="card-base p-4">
            <div className="text-xs text-50">私密动态</div>
            <div className="text-2xl font-bold text-90 mt-1">{stats.privateMoments}</div>
          </div>
          <div className="card-base p-4">
            <div className="text-xs text-50">累计点赞</div>
            <div className="text-2xl font-bold text-(--primary) mt-1">{stats.totalLikes}</div>
          </div>
          <div className="card-base p-4">
            <div className="text-xs text-50">待审评论</div>
            <div className="text-2xl font-bold text-90 mt-1">{stats.pendingComments}</div>
          </div>
        </div>
      )}

      {/* Composer Card */}
      <div
        className="card-base p-5 md:p-6 onload-animation"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (e.dataTransfer.files?.length) {
            void handleUploadFiles(e.dataTransfer.files);
          }
        }}
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-lg font-bold text-90 flex items-center gap-2">
            <span className="w-1 h-4 rounded-md bg-(--primary)" />
            <span>{editingId ? "编辑动态" : "记录此刻"}</span>
          </h2>
          <div className="flex items-center gap-1.5">
            {editingId && (
              <button
                type="button"
                onClick={resetComposer}
                className="btn-plain h-8 px-2.5 rounded-lg text-xs font-medium cursor-pointer"
              >
                取消编辑
              </button>
            )}
            <button
              type="button"
              onClick={() => setPreviewMode((v) => !v)}
              className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                previewMode ? "bg-(--primary) text-white" : "btn-regular"
              }`}
            >
              {previewMode ? <Edit3 className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{previewMode ? "继续编辑" : "预览"}</span>
            </button>
          </div>
        </div>

        {/* Markdown Toolbar */}
        {!previewMode && (
          <div className="flex items-center gap-1 pb-2 mb-2 border-b border-dashed border-(--line-color) flex-wrap">
            <button
              type="button"
              onClick={() => wrapSelection("**", "**")}
              className="btn-plain h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer"
              title="加粗"
            >
              <Bold className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => wrapSelection("*", "*")}
              className="btn-plain h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer"
              title="斜体"
            >
              <Italic className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => wrapSelection("> ", "")}
              className="btn-plain h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer"
              title="引用"
            >
              <Quote className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => wrapSelection("`", "`")}
              className="btn-plain h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer"
              title="行内代码"
            >
              <Code className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => wrapSelection("[", "](https://)")}
              className="btn-plain h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer"
              title="链接"
            >
              <Link2 className="w-4 h-4" />
            </button>

            <span className="mx-1 h-4 w-[1px] bg-(--line-divider)" />

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,video/mp4,video/webm,audio/*"
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void handleUploadFiles(e.target.files);
                e.target.value = "";
              }}
            />

            {site.r2Enabled && (
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="btn-regular h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? "上传中..." : "上传媒体 (支持粘贴/拖拽)"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowUrlInput((v) => !v)}
              className="btn-plain h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>添加外链媒体</span>
            </button>
          </div>
        )}

        {/* Editor / Preview */}
        {previewMode ? (
          <div className="min-h-[8rem] p-3.5 rounded-xl bg-black/[0.02] dark:bg-white/[0.03] border border-(--line-divider)">
            {content.trim() ? (
              <div className="custom-md" dangerouslySetInnerHTML={{ __html: previewHtml }} />
            ) : (
              <span className="text-sm text-50">暂无内容可预览</span>
            )}
          </div>
        ) : (
          <textarea
            ref={textareaRef}
            rows={5}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onPaste={handlePaste}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                void handleSubmit();
              }
            }}
            placeholder="写下此刻的想法... 支持 Markdown、Ctrl/Cmd + Enter 快捷发布，或直接粘贴/拖拽图片"
            className="w-full p-3.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.05] border border-(--line-divider) text-base sm:text-sm text-90 placeholder:text-50 focus:outline-none focus:border-(--primary) resize-y"
          />
        )}

        {/* External Media Panel */}
        {showUrlInput && (
          <div className="mt-3 p-3 rounded-xl bg-(--btn-plain-bg-hover) flex flex-wrap items-center gap-2">
            <select
              value={extType}
              onChange={(e) => setExtType(e.target.value as MediaType)}
              className="h-9 px-2.5 rounded-lg bg-(--card-bg) border border-(--line-divider) text-xs font-semibold text-90"
            >
              <option value="image">图片</option>
              <option value="video">视频</option>
              <option value="audio">音频</option>
            </select>
            <input
              type="text"
              value={extUrl}
              onChange={(e) => setExtUrl(e.target.value)}
              placeholder="输入媒体 URL (https://... 或 /media/...)"
              className="flex-1 min-w-[12rem] h-9 px-3 rounded-lg bg-(--card-bg) border border-(--line-divider) text-xs text-90 focus:outline-none focus:border-(--primary)"
            />
            <input
              type="text"
              value={extAlt}
              onChange={(e) => setExtAlt(e.target.value)}
              placeholder="描述/标题 (可选)"
              className="w-36 h-9 px-3 rounded-lg bg-(--card-bg) border border-(--line-divider) text-xs text-90 focus:outline-none focus:border-(--primary)"
            />
            <button
              type="button"
              onClick={handleAddExternalMedia}
              className="btn-regular h-9 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>添加</span>
            </button>
          </div>
        )}

        {/* Attached Media Preview */}
        {media.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2.5">
            {media.map((m, idx) => (
              <div
                key={m.url + idx}
                className="relative group w-24 h-24 rounded-xl overflow-hidden bg-(--btn-regular-bg) border border-(--line-divider) flex items-center justify-center"
              >
                {m.type === "image" ? (
                  <img src={m.url} alt={m.alt || ""} className="w-full h-full object-cover" />
                ) : m.type === "video" ? (
                  <div className="flex flex-col items-center text-xs text-75 p-2 text-center">
                    <Video className="w-5 h-5 mb-1 text-(--primary)" />
                    <span className="truncate w-full">视频</span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center text-xs text-75 p-2 text-center">
                    <Music className="w-5 h-5 mb-1 text-(--primary)" />
                    <span className="truncate w-full">{m.alt || "音频"}</span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setMedia((prev) => prev.filter((_, i) => i !== idx))}
                  className="absolute top-1 right-1 h-6 w-6 rounded-full bg-black/65 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition cursor-pointer"
                  aria-label="移除媒体"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Tags Input */}
        <div className="mt-3 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {tags.map((t) => (
              <span
                key={t}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-(--btn-regular-bg) text-(--btn-content)"
              >
                #{t}
                <button
                  type="button"
                  onClick={() => setTags((prev) => prev.filter((x) => x !== t))}
                  className="hover:opacity-75 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
            <input
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault();
                  addTag(tagInput);
                }
              }}
              placeholder="输入标签后回车..."
              className="h-8 px-2.5 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] text-xs text-90 placeholder:text-50 focus:outline-none min-w-[8rem]"
            />
          </div>

          {suggestedTags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-50">常用标签：</span>
              {suggestedTags.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => addTag(t)}
                  className="px-2 py-0.5 rounded-md bg-black/[0.04] dark:bg-white/[0.06] text-75 hover:text-(--primary) cursor-pointer"
                >
                  +{t}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Bottom Options & Submit */}
        <div className="mt-4 pt-3 border-t border-dashed border-(--line-color) flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs text-75">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as Visibility)}
                className="h-8 px-2.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] text-90 font-semibold focus:outline-none"
              >
                <option value="public">公开可见</option>
                <option value="private">仅自己私密</option>
              </select>
            </label>

            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={isPinned}
                onChange={(e) => setIsPinned(e.target.checked)}
                className="accent-(--primary)"
              />
              <span>置顶</span>
            </label>

            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={allowComment}
                onChange={(e) => setAllowComment(e.target.checked)}
                className="accent-(--primary)"
              />
              <span>允许评论</span>
            </label>

            <input
              type="datetime-local"
              value={customTime}
              onChange={(e) => setCustomTime(e.target.value)}
              title="自定义发布时间 (留空则使用当前时间)"
              className="h-8 px-2 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] text-75 text-xs focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
            {composerMsg && (
              <span
                className={`text-xs ${
                  composerMsg.type === "err" ? "text-red-500" : "text-(--primary)"
                }`}
              >
                {composerMsg.text}
              </span>
            )}
            <button
              type="button"
              disabled={saving || !content.trim()}
              onClick={handleSubmit}
              className="w-full sm:w-auto h-10 sm:h-9 px-4 rounded-xl bg-(--primary) text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 transition disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{saving ? "保存中..." : editingId ? "保存修改" : "发布动态"}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Moments List Manager */}
      <div className="card-base p-5 md:p-6 onload-animation">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-dashed border-(--line-color)">
          <h2 className="text-lg font-bold text-90">动态管理</h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center h-9 px-3 rounded-lg bg-black/[0.04] dark:bg-white/[0.06]">
              <Search className="w-3.5 h-3.5 text-50 mr-1.5" />
              <input
                type="text"
                value={filterQ}
                onChange={(e) => {
                  setPage(1);
                  setFilterQ(e.target.value);
                }}
                placeholder="筛选内容..."
                className="w-32 sm:w-44 bg-transparent text-xs text-90 placeholder:text-50 focus:outline-none"
              />
            </div>

            <select
              value={filterVis}
              onChange={(e) => {
                setPage(1);
                setFilterVis(e.target.value as "all" | "public" | "private");
              }}
              className="h-9 px-2.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] text-xs font-semibold text-90"
            >
              <option value="all">全部状态</option>
              <option value="public">仅公开</option>
              <option value="private">仅私密</option>
            </select>

            <select
              value={filterTag}
              onChange={(e) => {
                setPage(1);
                setFilterTag(e.target.value);
              }}
              className="h-9 px-2.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] text-xs font-semibold text-90"
            >
              <option value="">全部标签</option>
              {allTags.map((t) => (
                <option key={t.id} value={t.name}>
                  #{t.name} ({t.count})
                </option>
              ))}
            </select>
          </div>
        </div>

        {loadingList ? (
          <div className="py-10 text-center text-sm text-50">加载中...</div>
        ) : moments.length === 0 ? (
          <div className="py-10 text-center text-sm text-50">暂无匹配的动态</div>
        ) : (
          <div className="divide-y divide-dashed divide-(--line-color)">
            {moments.map((m) => (
              <div key={m.id} className="py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap text-xs text-50">
                    <span className="font-mono">{formatFullDateTime(m.createdAt)}</span>
                    {m.isPinned && (
                      <span className="px-1.5 py-0.5 rounded bg-(--btn-regular-bg) text-(--btn-content) font-semibold">
                        置顶
                      </span>
                    )}
                    {m.visibility === "private" && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 font-semibold">
                        私密
                      </span>
                    )}
                    {m.media.length > 0 && <span>· {m.media.length} 个媒体</span>}
                    <span className="inline-flex items-center gap-1">
                      <Heart className="w-3 h-3" /> {m.likeCount}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare className="w-3 h-3" /> {m.commentCount}
                    </span>
                  </div>
                  <p className="text-sm text-90 line-clamp-2 whitespace-pre-wrap break-words">
                    {m.content}
                  </p>
                  {m.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {m.tags.map((t) => (
                        <span
                          key={t}
                          className="px-2 py-0.5 rounded text-[11px] bg-(--btn-regular-bg) text-(--btn-content)"
                        >
                          #{t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEdit(m)}
                    className="btn-plain h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>编辑</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickPatch(m, { isPinned: !m.isPinned })}
                    className="btn-plain h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer"
                    title={m.isPinned ? "取消置顶" : "置顶"}
                  >
                    {m.isPinned ? <PinOff className="w-3.5 h-3.5 text-(--primary)" /> : <Pin className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleQuickPatch(m, {
                        visibility: m.visibility === "public" ? "private" : "public",
                      })
                    }
                    className="btn-plain h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer"
                    title={m.visibility === "public" ? "设为私密" : "设为公开"}
                  >
                    {m.visibility === "public" ? (
                      <Unlock className="w-3.5 h-3.5" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-amber-500" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(m)}
                    className="btn-plain h-8 w-8 rounded-lg flex items-center justify-center hover:text-red-500 cursor-pointer"
                    title="删除"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Pagination page={page} totalPages={totalPages} onChange={setPage} />
    </div>
  );
}
