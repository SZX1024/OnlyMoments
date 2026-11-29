import { Copy, HardDrive, Music, Trash2, Upload, Video } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { MediaLibraryItem } from "../../../shared/types";
import { ApiError, api } from "../../lib/api";
import { formatBytes, formatMomentDate } from "../../lib/time";

export function AdminMediaPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<MediaLibraryItem[]>([]);
  const [r2Enabled, setR2Enabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadMedia = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAdminMedia();
      setItems(res.items);
      setR2Enabled(res.r2Enabled);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMedia();
  }, [loadMedia]);

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        await api.uploadMedia(file);
      }
      await loadMedia();
    } catch (err) {
      alert(err instanceof ApiError ? err.message : "上传失败");
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (item: MediaLibraryItem) => {
    const msg =
      item.refCount > 0
        ? `该文件正被 ${item.refCount} 条动态引用，删除后对应动态媒体将失效，确定删除？`
        : "确定删除这个媒体文件吗？";
    if (!window.confirm(msg)) return;
    await api.deleteMedia(item.key);
    await loadMedia();
  };

  const handleCopy = async (item: MediaLibraryItem) => {
    const abs = item.url.startsWith("/") ? `${window.location.origin}${item.url}` : item.url;
    await navigator.clipboard.writeText(abs);
    setCopiedKey(item.key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  return (
    <div className="card-base p-5 md:p-6 onload-animation space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-dashed border-(--line-color)">
        <div>
          <h1 className="text-xl font-bold text-90">媒体库</h1>
          <p className="text-xs text-50 mt-1">
            {r2Enabled
              ? "已连接 Cloudflare R2 存储桶（支持图片、视频、音频直传）"
              : "当前未绑定 R2 存储桶，使用外链模式运行"}
          </p>
        </div>

        {r2Enabled && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,video/mp4,video/webm,audio/*"
              className="hidden"
              onChange={(e) => {
                void handleUpload(e.target.files);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="btn-regular h-9 px-3.5 rounded-lg text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>{uploading ? "上传中..." : "上传文件"}</span>
            </button>
          </>
        )}
      </div>

      {!r2Enabled && (
        <div className="p-4 rounded-xl bg-(--btn-plain-bg-hover) border border-(--line-divider) text-sm text-75 flex items-start gap-3">
          <HardDrive className="w-5 h-5 text-(--primary) shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-semibold text-90">外链模式已就绪</div>
            <p className="text-xs text-50 leading-relaxed">
              若需要直接在后台上传媒体，请在 Cloudflare 开通免费 R2（10GB/月免费额度、零出站流量费）并确保{" "}
              <code className="px-1 py-0.5 rounded bg-(--code-bg)">wrangler.jsonc</code> 中已启用{" "}
              <code className="px-1 py-0.5 rounded bg-(--code-bg)">r2_buckets</code> 绑定。未开通时可直接通过外链 URL 发布图片/音视频。
            </p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="py-10 text-center text-sm text-50">加载中...</div>
      ) : items.length === 0 ? (
        <div className="py-10 text-center text-sm text-50">暂无已上传的媒体资源</div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {items.map((item) => (
            <div
              key={item.key}
              className="rounded-xl overflow-hidden border border-(--line-divider) bg-black/[0.02] dark:bg-white/[0.03] flex flex-col"
            >
              <div className="aspect-square bg-(--btn-regular-bg) flex items-center justify-center overflow-hidden">
                {item.contentType.startsWith("image/") ? (
                  <img src={item.url} alt={item.key} className="w-full h-full object-cover" loading="lazy" />
                ) : item.contentType.startsWith("video/") ? (
                  <Video className="w-8 h-8 text-(--primary)" />
                ) : (
                  <Music className="w-8 h-8 text-(--primary)" />
                )}
              </div>
              <div className="p-2.5 text-xs space-y-1.5">
                <div className="flex items-center justify-between text-50">
                  <span>{formatBytes(item.size)}</span>
                  <span>{formatMomentDate(item.createdAt)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-50">引用: {item.refCount}</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleCopy(item)}
                      className="btn-plain h-7 px-2 rounded flex items-center gap-1 cursor-pointer"
                      title="复制链接"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{copiedKey === item.key ? "已复制" : "链接"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      className="btn-plain h-7 w-7 rounded flex items-center justify-center hover:text-red-500 cursor-pointer"
                      title="删除"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
