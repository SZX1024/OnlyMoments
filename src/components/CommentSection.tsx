import { Check, CornerDownRight, MessageSquare, Send, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { CommentItem } from "../../shared/types";
import { ApiError, api } from "../lib/api";
import { useSite } from "../lib/site";
import { formatFullDateTime } from "../lib/time";

interface CommentSectionProps {
  momentId: string;
  allowComment: boolean;
  onCommentCountChange?: (delta: number) => void;
}

export function CommentSection({
  momentId,
  allowComment,
  onCommentCountChange,
}: CommentSectionProps) {
  const { site } = useSite();
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [replyTo, setReplyTo] = useState<CommentItem | null>(null);

  const [authorName, setAuthorName] = useState(() => localStorage.getItem("om_guest_name") || "");
  const [authorEmail, setAuthorEmail] = useState(() => localStorage.getItem("om_guest_email") || "");
  const [authorUrl, setAuthorUrl] = useState(() => localStorage.getItem("om_guest_url") || "");
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadComments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getComments(momentId);
      setComments(res.items);
    } catch {
      setComments([]);
    } finally {
      setLoading(false);
    }
  }, [momentId]);

  useEffect(() => {
    void loadComments();
  }, [loadComments]);

  const canComment = site.settings.commentsEnabled && allowComment;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() || submitting) return;
    setSubmitting(true);
    setFeedback(null);

    try {
      if (!site.isAdmin) {
        localStorage.setItem("om_guest_name", authorName.trim());
        localStorage.setItem("om_guest_email", authorEmail.trim());
        localStorage.setItem("om_guest_url", authorUrl.trim());
      }

      const created = await api.createComment(momentId, {
        authorName: site.isAdmin ? site.settings.authorName : authorName.trim(),
        authorEmail: authorEmail.trim() || undefined,
        authorUrl: authorUrl.trim() || undefined,
        content: content.trim(),
        parentId: replyTo?.id ?? null,
      });

      setContent("");
      setReplyTo(null);

      if (created.status === "pending") {
        setFeedback({ type: "ok", text: "评论已提交，等待博主审核后展示" });
      } else {
        setComments((prev) => [...prev, created]);
        onCommentCountChange?.(1);
        setFeedback({ type: "ok", text: "评论发布成功" });
      }
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof ApiError ? err.message : "评论发送失败",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const roots = comments.filter((c) => !c.parentId);
  const childrenMap = new Map<string, CommentItem[]>();
  for (const c of comments) {
    if (c.parentId) {
      const arr = childrenMap.get(c.parentId) ?? [];
      arr.push(c);
      childrenMap.set(c.parentId, arr);
    }
  }

  const renderAvatar = (c: CommentItem) => {
    if (c.isAdmin && site.settings.authorAvatar) {
      return (
        <img
          src={site.settings.authorAvatar}
          alt={c.authorName}
          className="w-9 h-9 rounded-full object-cover"
        />
      );
    }
    if (c.authorEmailHash) {
      return (
        <img
          src={`https://cravatar.cn/avatar/${c.authorEmailHash}?d=mp&s=80`}
          alt={c.authorName}
          className="w-9 h-9 rounded-full object-cover"
        />
      );
    }
    return (
      <span className="text-sm font-bold text-(--primary)">
        {c.authorName.slice(0, 1).toUpperCase()}
      </span>
    );
  };

  const renderCommentItem = (c: CommentItem, isReply = false) => (
    <div key={c.id} className={`${isReply ? "ml-8 sm:ml-11 mt-3 pl-3 border-l-2 border-(--line-color)" : "py-4 border-b border-dashed border-(--line-color) last:border-b-0"}`}>
      <div className="flex items-start gap-3">
        <div className="relative shrink-0 w-9 h-9 rounded-full bg-(--btn-regular-bg) flex items-center justify-center overflow-hidden">
          {renderAvatar(c)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              {c.authorUrl ? (
                <a
                  href={c.authorUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-sm text-90 hover:text-(--primary) transition"
                >
                  {c.authorName}
                </a>
              ) : (
                <span className="font-semibold text-sm text-90">{c.authorName}</span>
              )}
              {c.isAdmin && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[11px] font-semibold bg-(--primary) text-white">
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                  博主
                </span>
              )}
              {c.status === "pending" && (
                <span className="px-1.5 py-0.5 rounded text-[11px] bg-amber-500/15 text-amber-600 dark:text-amber-400">
                  待审核
                </span>
              )}
              <span className="text-xs text-50">{formatFullDateTime(c.createdAt)}</span>
            </div>

            {canComment && (
              <button
                type="button"
                onClick={() => setReplyTo(c)}
                className="text-xs text-50 hover:text-(--primary) inline-flex items-center gap-1 cursor-pointer"
              >
                <CornerDownRight className="w-3 h-3" />
                回复
              </button>
            )}
          </div>
          <p className="mt-1.5 text-sm text-75 whitespace-pre-wrap break-words leading-relaxed">
            {c.content}
          </p>
        </div>
      </div>

      {!isReply &&
        (childrenMap.get(c.id) ?? []).map((child) => renderCommentItem(child, true))}
    </div>
  );

  return (
    <section id="comment" className="card-base px-5 py-5 md:px-7 md:py-6 onload-animation">
      <div className="flex items-center gap-2 mb-4">
        <span className="w-1 h-5 rounded-md bg-(--primary)" />
        <h2 className="text-lg font-bold text-90 flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-(--primary)" />
          <span>评论 ({comments.length})</span>
        </h2>
      </div>

      {canComment ? (
        <form onSubmit={handleSubmit} className="mb-6 space-y-3">
          {replyTo && (
            <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-(--btn-regular-bg) text-xs text-(--btn-content)">
              <span>
                正在回复 <strong>@{replyTo.authorName}</strong>：{replyTo.content.slice(0, 40)}
              </span>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                className="hover:opacity-75 cursor-pointer"
                aria-label="取消回复"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {!site.isAdmin && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                maxLength={40}
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="昵称 *"
                className="h-10 px-3 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] border border-(--line-divider) text-base sm:text-sm text-90 placeholder:text-50 focus:outline-none focus:border-(--primary)"
              />
              <input
                type="email"
                maxLength={120}
                value={authorEmail}
                onChange={(e) => setAuthorEmail(e.target.value)}
                placeholder="邮箱 (可选，用于头像)"
                className="h-10 px-3 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] border border-(--line-divider) text-base sm:text-sm text-90 placeholder:text-50 focus:outline-none focus:border-(--primary)"
              />
              <input
                type="url"
                maxLength={200}
                value={authorUrl}
                onChange={(e) => setAuthorUrl(e.target.value)}
                placeholder="网址 (可选)"
                className="h-10 px-3 rounded-lg bg-black/[0.03] dark:bg-white/[0.05] border border-(--line-divider) text-base sm:text-sm text-90 placeholder:text-50 focus:outline-none focus:border-(--primary)"
              />
            </div>
          )}

          <textarea
            rows={3}
            maxLength={1000}
            required
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={site.isAdmin ? `以博主 (${site.settings.authorName}) 身份回复...` : "说点什么吧..."}
            className="w-full p-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.05] border border-(--line-divider) text-base sm:text-sm text-90 placeholder:text-50 focus:outline-none focus:border-(--primary) resize-y"
          />

          <div className="flex items-center justify-between gap-3">
            <div className="text-xs">
              {feedback ? (
                <span className={feedback.type === "err" ? "text-red-500" : "text-(--primary)"}>
                  {feedback.text}
                </span>
              ) : site.settings.commentsRequireApproval && !site.isAdmin ? (
                <span className="text-50">评论开启了先审后发，提交后需博主审核</span>
              ) : null}
            </div>
            <button
              type="submit"
              disabled={submitting || !content.trim()}
              className="btn-regular h-9 px-4 rounded-lg text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{submitting ? "发送中..." : "发表评论"}</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-black/[0.03] dark:bg-white/[0.04] text-sm text-50">
          {!site.settings.commentsEnabled ? "全站评论已关闭" : "本条动态暂未开启评论"}
        </div>
      )}

      {loading ? (
        <div className="py-6 text-center text-sm text-50">正在加载评论...</div>
      ) : roots.length === 0 ? (
        <div className="py-6 text-center text-sm text-50">还没有评论，来抢个沙发吧~</div>
      ) : (
        <div>{roots.map((c) => renderCommentItem(c, false))}</div>
      )}
    </section>
  );
}
