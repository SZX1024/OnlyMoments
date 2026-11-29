import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { MomentItem } from "../../shared/types";
import { CommentSection } from "../components/CommentSection";
import { MomentCard } from "../components/MomentCard";
import { api } from "../lib/api";

export function MomentDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const [moment, setMoment] = useState<MomentItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    api
      .getMoment(id)
      .then((res) => {
        if (!cancelled) setMoment(res);
      })
      .catch(() => {
        if (!cancelled) setNotFound(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="card-base px-5 py-6 md:px-7 animate-pulse space-y-3">
        <div className="h-5 w-36 rounded bg-black/5 dark:bg-white/5" />
        <div className="h-4 w-full rounded bg-black/5 dark:bg-white/5" />
        <div className="h-4 w-2/3 rounded bg-black/5 dark:bg-white/5" />
      </div>
    );
  }

  if (notFound || !moment) {
    return (
      <div className="card-base px-6 py-14 text-center space-y-4">
        <h1 className="text-xl font-bold text-90">动态不存在或暂无权限查看</h1>
        <Link
          to="/"
          className="btn-regular h-9 px-4 rounded-lg text-sm font-medium inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>返回瞬间列表</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="card-base px-5 py-5 md:px-7 md:py-6 onload-animation">
        <MomentCard
          moment={moment}
          isDetail
          onUpdated={(next) => setMoment(next)}
        />
      </div>

      <CommentSection
        momentId={moment.id}
        allowComment={moment.allowComment}
        onCommentCountChange={(delta) =>
          setMoment((prev) =>
            prev ? { ...prev, commentCount: Math.max(0, prev.commentCount + delta) } : prev,
          )
        }
      />
    </div>
  );
}
