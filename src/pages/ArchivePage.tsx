import { Calendar, Flame } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { ArchiveData } from "../../shared/types";
import { api } from "../lib/api";

function getHeatmapCells(countsByDate: Map<string, number>) {
  const days = 365;
  const today = new Date();
  const cells: { date: string; count: number; level: number }[] = [];

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86400 * 1000);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const dateStr = `${yyyy}-${mm}-${dd}`;
    const count = countsByDate.get(dateStr) ?? 0;
    const level = count === 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : 3;
    cells.push({ date: dateStr, count, level });
  }
  return cells;
}

export function ArchivePage() {
  const [data, setData] = useState<ArchiveData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getArchive()
      .then(setData)
      .catch(() => setData({ heatmap: [], months: [], totalPublic: 0 }))
      .finally(() => setLoading(false));
  }, []);

  const cells = useMemo(() => {
    const map = new Map<string, number>();
    for (const h of data?.heatmap ?? []) {
      map.set(h.date, h.count);
    }
    return getHeatmapCells(map);
  }, [data]);

  const cellColor = (level: number): string => {
    switch (level) {
      case 1:
        return "oklch(0.84 0.08 var(--hue))";
      case 2:
        return "oklch(0.74 0.12 var(--hue))";
      case 3:
        return "oklch(0.64 0.16 var(--hue))";
      default:
        return "var(--btn-regular-bg)";
    }
  };

  return (
    <div className="space-y-4">
      <div className="card-base px-5 py-5 md:px-7 md:py-6 onload-animation">
        <div className="flex items-center justify-between pb-4 border-b border-dashed border-(--line-color)">
          <div>
            <h1 className="text-2xl font-bold text-90 flex items-center gap-2">
              <Flame className="w-6 h-6 text-(--primary)" />
              <span>归档与足迹</span>
            </h1>
            <p className="text-sm text-50 mt-1">
              {loading ? "统计中..." : `共记录 ${data?.totalPublic ?? 0} 条公开瞬间`}
            </p>
          </div>
          <Link to="/" className="btn-regular h-9 px-3.5 rounded-lg text-sm font-semibold inline-flex items-center">
            返回时间流
          </Link>
        </div>

        {/* 365-Day Heatmap */}
        <div className="mt-5">
          <div className="flex items-center justify-between text-xs text-50 mb-3">
            <span>近一年活跃热力图</span>
            <div className="flex items-center gap-1.5">
              <span>少</span>
              {[0, 1, 2, 3].map((lvl) => (
                <span
                  key={lvl}
                  className="inline-block w-3 h-3 rounded-[3px]"
                  style={{ backgroundColor: cellColor(lvl) }}
                />
              ))}
              <span>多</span>
            </div>
          </div>

          <div className="overflow-x-auto pb-2">
            <div className="grid grid-flow-col grid-rows-7 gap-1 w-max">
              {cells.map((cell) => (
                <div
                  key={cell.date}
                  title={`${cell.date}：${cell.count} 条动态`}
                  className="w-3 h-3 rounded-[3px] transition-transform hover:scale-125"
                  style={{ backgroundColor: cellColor(cell.level) }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Monthly Breakdown */}
        <div className="mt-6 pt-5 border-t border-dashed border-(--line-color)">
          <h2 className="text-base font-bold text-90 flex items-center gap-2 mb-3">
            <Calendar className="w-4 h-4 text-(--primary)" />
            <span>月度统计</span>
          </h2>

          {loading ? (
            <div className="text-sm text-50 py-4">加载中...</div>
          ) : !data || data.months.length === 0 ? (
            <div className="text-sm text-50 py-4">暂无归档记录</div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {data.months.map((m) => (
                <div
                  key={m.month}
                  className="px-3.5 py-2.5 rounded-xl bg-(--btn-plain-bg-hover) flex items-center justify-between"
                >
                  <span className="text-sm font-semibold text-90">{m.month}</span>
                  <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-(--btn-regular-bg) text-(--btn-content)">
                    {m.count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
