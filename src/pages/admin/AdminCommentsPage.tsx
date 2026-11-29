import { Check, CornerDownRight, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { AdminCommentItem } from "../../../shared/types";
import { Pagination } from "../../components/Pagination";
import { api } from "../../lib/api";
import { useSite } from "../../lib/site";
import { formatFullDateTime } from "../../lib/time";

export function AdminCommentsPage() {
  const { site } = useSite();
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved">("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [items, setItems] = useState<AdminCommentItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);

  const loadComments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAdminComments({ status: statusFilter, page });
      setItems(res.items);
      setTotalPages(res.totalPages);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page]);

  useEffect(() => {
    void loadComments();
  }, [loadComments]);

  const handleToggleStatus = async (c: AdminCommentItem) => {
    const next = c.status === "approved" ? "pending" : "approved";
    await api.updateCommentStatus(c.id, next);
    await loadComments();
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("确定删除该评论吗？")) return;
    await api.deleteComment(id);
    await loadComments();
  };

  const handleReplySubmit = async (c: AdminCommentItem) => {
    if (!replyText.trim() || sendingReply) return;
    setSendingReply(true);
    try {
      await api.createComment(c.momentId, {
        authorName: site.settings.authorName,
        content: replyText.trim(),
        parentId: c.parentId || c.id,
      });
      setReplyingId(null);
      setReplyText("");
      await loadComments();
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="card-base p-5 md:p-6 onload-animation">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-dashed border-(--line-color)">
          <h1 className="text-xl font-bold text-90">评论管理</h1>
          <div className="flex items-center gap-1.5">
            {(
              [
                { key: "all", label: "全部" },
                { key: "pending", label: "待审核" },
                { key: "approved", label: "已通过" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setPage(1);
                  setStatusFilter(tab.key);
                }}
                className={`h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer transition ${
                  statusFilter === tab.key ? "bg-(--primary) text-white" : "btn-plain"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-50">加载中...</div>
        ) : items.length === 0 ? (
          <div className="py-10 text-center text-sm text-50">暂无评论记录</div>
        ) : (
          <div className="divide-y divide-dashed divide-(--line-color)">
            {items.map((c) => (
              <div key={c.id} className="py-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap text-xs">
                    <span className="font-bold text-sm text-90">{c.authorName}</span>
                    {c.isAdmin && (
                      <span className="px-1.5 py-0.5 rounded bg-(--primary) text-white font-semibold">
                        博主
                      </span>
                    )}
                    <span
                      className={`px-1.5 py-0.5 rounded font-semibold ${
                        c.status === "approved"
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      {c.status === "approved" ? "已通过" : "待审核"}
                    </span>
                    <span className="text-50">{formatFullDateTime(c.createdAt)}</span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(c)}
                      className="btn-plain h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      {c.status === "approved" ? (
                        <>
                          <X className="w-3.5 h-3.5" />
                          <span>撤回</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                          <span>通过</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReplyingId(replyingId === c.id ? null : c.id);
                        setReplyText("");
                      }}
                      className="btn-plain h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CornerDownRight className="w-3.5 h-3.5" />
                      <span>回复</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(c.id)}
                      className="btn-plain h-8 w-8 rounded-lg flex items-center justify-center hover:text-red-500 cursor-pointer"
                      title="删除"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-sm text-75 whitespace-pre-wrap">{c.content}</p>

                <div className="text-xs text-50">
                  所属动态：
                  <Link
                    to={`/m/${c.momentId}`}
                    className="text-(--primary) hover:underline"
                  >
                    {c.momentExcerpt || c.momentId}
                  </Link>
                </div>

                {replyingId === c.id && (
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder={`以 ${site.settings.authorName} 身份回复...`}
                      className="flex-1 h-9 px-3 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] border border-(--line-divider) text-sm text-90 focus:outline-none focus:border-(--primary)"
                    />
                    <button
                      type="button"
                      disabled={sendingReply || !replyText.trim()}
                      onClick={() => handleReplySubmit(c)}
                      className="btn-regular h-9 px-3 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      发送
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <Pagination page={page} totalPages={totalPages} onChange={setPage} />
    </div>
  );
}
