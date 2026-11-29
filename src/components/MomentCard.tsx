import {
  ArrowLeft,
  Check,
  ExternalLink,
  Lock,
  MessageSquare,
  MoreHorizontal,
  Pin,
  Share2,
  ThumbsUp,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { MomentItem } from "../../shared/types";
import { api } from "../lib/api";
import { renderMarkdown } from "../lib/markdown";
import { useSite } from "../lib/site";
import { formatFullDateTime, formatMomentDate } from "../lib/time";
import { MediaGrid } from "./MediaGrid";

interface MomentCardProps {
  moment: MomentItem;
  isDetail?: boolean;
  onUpdated?: (next: MomentItem) => void;
}

export function MomentCard({ moment, isDetail = false, onUpdated }: MomentCardProps) {
  const { site } = useSite();
  const [liking, setLiking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [localLiked, setLocalLiked] = useState(moment.likedByMe);
  const [localLikeCount, setLocalLikeCount] = useState(moment.likeCount);

  const html = useMemo(() => renderMarkdown(moment.content), [moment.content]);

  const avatarSrc = site.settings.authorAvatar;
  const initial = (site.settings.authorName || "M").slice(0, 1).toUpperCase();

  const handleToggleLike = async () => {
    if (liking) return;
    setLiking(true);
    const prevLiked = localLiked;
    const prevCount = localLikeCount;
    setLocalLiked(!prevLiked);
    setLocalLikeCount(prevCount + (prevLiked ? -1 : 1));
    try {
      const res = await api.toggleLike(moment.id);
      setLocalLiked(res.liked);
      setLocalLikeCount(res.likeCount);
      onUpdated?.({ ...moment, likedByMe: res.liked, likeCount: res.likeCount });
    } catch {
      setLocalLiked(prevLiked);
      setLocalLikeCount(prevCount);
    } finally {
      setLiking(false);
    }
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/m/${moment.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <article className={`relative ${isDetail ? "" : "py-4 sm:py-5"}`}>
      <div className="flex items-start gap-3 sm:gap-4">
        {/* Avatar + Primary Checkmark Badge */}
        <div className="relative shrink-0">
          <div className="h-10 w-10 sm:h-13 sm:w-13 rounded-full overflow-hidden ring-2 ring-(--btn-card-bg-hover) bg-(--btn-regular-bg) flex items-center justify-center">
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt={site.settings.authorName}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-base sm:text-lg font-bold text-(--primary)">{initial}</span>
            )}
          </div>
          <span
            className="absolute -right-0.5 -bottom-0.5 h-4 w-4 sm:h-5 sm:w-5 rounded-full bg-(--primary) text-white flex items-center justify-center ring-2 ring-(--card-bg)"
            aria-hidden="true"
          >
            <Check className="w-2.5 h-2.5 sm:w-3 sm:h-3 stroke-[3]" />
          </span>
        </div>

        {/* Right Body */}
        <div className="min-w-0 flex-1">
          {/* Header Row */}
          <div className="flex items-start justify-between gap-2 mb-1.5">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-(--primary) text-[0.98rem] leading-snug">
                  {site.settings.authorName}
                </span>
                {moment.isPinned && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-(--btn-regular-bg) text-(--btn-content)">
                    <Pin className="w-3 h-3" />
                    置顶
                  </span>
                )}
                {moment.visibility === "private" && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-400">
                    <Lock className="w-3 h-3" />
                    私密
                  </span>
                )}
              </div>
              <time
                dateTime={new Date(moment.createdAt * 1000).toISOString()}
                title={formatFullDateTime(moment.createdAt)}
                className="block text-xs sm:text-sm text-50 mt-0.5"
              >
                {isDetail ? formatFullDateTime(moment.createdAt) : formatMomentDate(moment.createdAt)}
              </time>
            </div>

            {isDetail ? (
              <Link
                to="/"
                className="btn-plain h-8 px-2.5 rounded-lg flex items-center gap-1 text-xs font-medium text-50 shrink-0"
                title="返回动态列表"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>返回</span>
              </Link>
            ) : (
              <Link
                to={`/m/${moment.id}`}
                aria-label="查看动态详情"
                className="btn-plain h-8 w-8 rounded-lg flex items-center justify-center text-50 shrink-0"
              >
                <MoreHorizontal className="w-4 h-4" />
              </Link>
            )}
          </div>

          {/* Markdown Content */}
          <div
            className="custom-md"
            dangerouslySetInnerHTML={{ __html: html }}
          />

          {/* Media Grid */}
          <MediaGrid media={moment.media} />

          {/* Tags */}
          {moment.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-3">
              {moment.tags.map((tag) => (
                <Link
                  key={tag}
                  to={`/tag/${encodeURIComponent(tag)}`}
                  className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium bg-(--btn-regular-bg) text-(--btn-content) hover:bg-(--btn-regular-bg-hover) transition"
                >
                  #{tag}
                </Link>
              ))}
            </div>
          )}

          {/* Footer Action Row */}
          {isDetail ? (
            <div className="grid grid-cols-3 border-t border-(--line-color) pt-3 mt-4 text-sm text-50">
              <button
                type="button"
                onClick={handleToggleLike}
                className={`flex items-center gap-1.5 hover:text-(--primary) transition cursor-pointer ${
                  localLiked ? "text-(--primary) font-semibold" : ""
                }`}
              >
                <ThumbsUp className={`w-4 h-4 ${localLiked ? "fill-current" : ""}`} />
                <span>{localLikeCount} 赞</span>
              </button>

              <button
                type="button"
                onClick={handleShare}
                className="flex items-center justify-center gap-1.5 hover:text-(--primary) transition cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>{copied ? "已复制链接" : "分享"}</span>
              </button>

              <a
                href="#comment"
                className="flex items-center justify-end gap-1.5 hover:text-(--primary) transition"
              >
                <MessageSquare className="w-4 h-4" />
                <span>{moment.commentCount} 评论</span>
              </a>
            </div>
          ) : (
            <div className="flex items-center gap-5 text-sm text-50 mt-3.5">
              <button
                type="button"
                onClick={handleToggleLike}
                className={`inline-flex items-center gap-1.5 hover:text-(--primary) transition cursor-pointer ${
                  localLiked ? "text-(--primary) font-semibold" : ""
                }`}
                aria-label="点赞"
              >
                <ThumbsUp className={`w-4 h-4 ${localLiked ? "fill-current" : ""}`} />
                <span>{localLikeCount}</span>
              </button>

              <Link
                to={`/m/${moment.id}`}
                className="inline-flex items-center gap-1 hover:text-(--primary) transition"
              >
                <ExternalLink className="w-4 h-4" />
                <span>更多</span>
              </Link>

              <Link
                to={`/m/${moment.id}#comment`}
                className="inline-flex items-center gap-1.5 hover:text-(--primary) transition"
              >
                <MessageSquare className="w-4 h-4" />
                <span>{moment.commentCount}</span>
              </Link>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
