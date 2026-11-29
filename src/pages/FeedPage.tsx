import { Rss, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import type { MomentItem, PaginatedResponse } from "../../shared/types";
import { MomentCard } from "../components/MomentCard";
import { Pagination } from "../components/Pagination";
import { api } from "../lib/api";
import { useSite } from "../lib/site";

export function FeedPage() {
  const { site } = useSite();
  const { tag: tagParam } = useParams<{ tag?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const activeTag = tagParam ? decodeURIComponent(tagParam) : "";
  const query = searchParams.get("q") || "";
  const pageRaw = Number(searchParams.get("page") || "1");
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;

  const [data, setData] = useState<PaginatedResponse<MomentItem> | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .getMoments({
        page,
        pageSize: site.settings.pageSize,
        tag: activeTag || undefined,
        q: query || undefined,
        visibility: site.isAdmin ? "all" : "public",
      })
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch(() => {
        if (!cancelled) {
          setData({ items: [], page: 1, pageSize: 10, total: 0, totalPages: 1 });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [page, activeTag, query, site.settings.pageSize, site.isAdmin]);

  const handlePageChange = (nextPage: number) => {
    const next = new URLSearchParams(searchParams);
    if (nextPage <= 1) {
      next.delete("page");
    } else {
      next.set("page", String(nextPage));
    }
    setSearchParams(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const clearFilters = () => {
    navigate("/");
  };

  return (
    <div className="space-y-4">
      <div className="card-base px-4 py-4 sm:px-5 sm:py-5 md:px-7 md:py-6 onload-animation">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-dashed border-(--line-color)">
          <div>
            <h1 className="text-2xl font-bold text-90 tracking-tight">
              {site.settings.siteSubtitle || "瞬间"}
            </h1>
            <p className="text-sm text-50 mt-1">
              {loading ? "加载中..." : `${data?.total ?? 0} 条动态`}
              {activeTag && (
                <span className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-(--btn-regular-bg) text-(--btn-content)">
                  #{activeTag}
                  <Link to="/" aria-label="清除标签筛选" className="hover:opacity-75">
                    <X className="w-3 h-3" />
                  </Link>
                </span>
              )}
              {query && (
                <span className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-(--btn-regular-bg) text-(--btn-content)">
                  搜索: {query}
                  <button
                    type="button"
                    onClick={clearFilters}
                    aria-label="清除搜索"
                    className="hover:opacity-75 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
            </p>
          </div>

          <a
            href="/rss.xml"
            target="_blank"
            rel="noopener noreferrer"
            className="btn-regular h-9 px-3.5 rounded-lg text-sm font-semibold inline-flex items-center gap-1.5 shrink-0"
          >
            <Rss className="w-4 h-4" />
            <span>RSS</span>
          </a>
        </div>

        {/* Feed List */}
        {loading ? (
          <div className="divide-y divide-dashed divide-(--line-color)">
            {[1, 2, 3].map((i) => (
              <div key={i} className="py-6 flex gap-4 animate-pulse">
                <div className="h-12 w-12 rounded-full bg-black/5 dark:bg-white/5 shrink-0" />
                <div className="flex-1 space-y-2.5">
                  <div className="h-4 w-28 rounded bg-black/5 dark:bg-white/5" />
                  <div className="h-4 w-full rounded bg-black/5 dark:bg-white/5" />
                  <div className="h-4 w-3/4 rounded bg-black/5 dark:bg-white/5" />
                </div>
              </div>
            ))}
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="py-14 text-center space-y-3">
            <p className="text-50 text-sm">
              {activeTag || query ? "没有找到符合条件的动态" : "还没有发布任何瞬间"}
            </p>
            {(activeTag || query) ? (
              <button
                type="button"
                onClick={clearFilters}
                className="btn-regular h-9 px-4 rounded-lg text-sm font-medium cursor-pointer"
              >
                查看全部动态
              </button>
            ) : site.isAdmin ? (
              <Link
                to="/admin"
                className="btn-regular h-9 px-4 rounded-lg text-sm font-medium inline-flex items-center"
              >
                前往后台发布第一条瞬间
              </Link>
            ) : null}
          </div>
        ) : (
          <div className="divide-y divide-dashed divide-(--line-color)">
            {data.items.map((item) => (
              <MomentCard
                key={item.id}
                moment={item}
                onUpdated={(updated) => {
                  setData((prev) =>
                    prev
                      ? {
                          ...prev,
                          items: prev.items.map((x) => (x.id === updated.id ? updated : x)),
                        }
                      : prev,
                  );
                }}
              />
            ))}
          </div>
        )}
      </div>

      {data && (
        <Pagination
          page={data.page}
          totalPages={data.totalPages}
          onChange={handlePageChange}
        />
      )}
    </div>
  );
}
