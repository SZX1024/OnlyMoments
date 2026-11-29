import { Download, Upload } from "lucide-react";
import { useRef, useState } from "react";
import type { ExportBackupV1 } from "../../../shared/types";
import { ApiError, api } from "../../lib/api";
import { useSite } from "../../lib/site";

export function AdminBackupPage() {
  const { refreshSite, refreshTags } = useSite();
  const fileRef = useRef<HTMLInputElement>(null);

  const [overwrite, setOverwrite] = useState(false);
  const [importSettings, setImportSettings] = useState(false);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    setImporting(true);
    setResult(null);
    setError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ExportBackupV1;
      const res = await api.importBackup({
        ...parsed,
        overwrite,
        importSettings,
      });
      await Promise.all([refreshSite(), refreshTags()]);
      setResult(
        `导入成功：新增/更新动态 ${res.importedMoments} 条，跳过重复 ${res.skippedMoments} 条，导入评论 ${res.importedComments} 条。`,
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "导入失败，请检查 JSON 备份文件格式");
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-4 onload-animation">
      {/* Export */}
      <div className="card-base p-5 md:p-6 space-y-3">
        <h1 className="text-xl font-bold text-90">数据备份与恢复</h1>
        <p className="text-sm text-50 leading-relaxed">
          导出包含所有公开/私密动态、标签、媒体引用、评论与站点设置的完整 JSON 备份文件，方便迁移或定期存档。
        </p>
        <div>
          <a
            href="/api/admin/export"
            download="only-moments-backup.json"
            className="btn-regular h-10 px-4 rounded-xl text-sm font-semibold inline-flex items-center gap-2"
          >
            <Download className="w-4 h-4" />
            <span>导出全量 JSON 备份</span>
          </a>
        </div>
      </div>

      {/* Import */}
      <div className="card-base p-5 md:p-6 space-y-4">
        <h2 className="text-lg font-bold text-90">导入 JSON 备份</h2>
        <div className="flex flex-wrap gap-5 text-sm text-75">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={overwrite}
              onChange={(e) => setOverwrite(e.target.checked)}
              className="accent-(--primary)"
            />
            <span>覆盖同 ID 已有动态</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={importSettings}
              onChange={(e) => setImportSettings(e.target.checked)}
              className="accent-(--primary)"
            />
            <span>同时覆盖站点外观设置</span>
          </label>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            void handleImportFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />

        <button
          type="button"
          disabled={importing}
          onClick={() => fileRef.current?.click()}
          className="h-10 px-4 rounded-xl bg-(--primary) text-white text-sm font-semibold inline-flex items-center gap-2 hover:opacity-90 transition disabled:opacity-50 cursor-pointer"
        >
          <Upload className="w-4 h-4" />
          <span>{importing ? "导入中..." : "选择 JSON 备份文件并导入"}</span>
        </button>

        {result && (
          <div className="p-3 rounded-xl bg-(--btn-regular-bg) text-(--btn-content) text-sm">
            {result}
          </div>
        )}
        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 text-red-500 text-sm">
            {error}
          </div>
        )}
      </div>
    </div>
  );
}
