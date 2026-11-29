import { Hono } from "hono";
import { z } from "zod";
import type {
  ArchiveData,
  CommentItem,
  MomentItem,
  PaginatedResponse,
  TagSummary,
} from "../../shared/types";
import { generateId, getVisitorIpHash, sha256Hex } from "../lib/crypto";
import {
  hydrateMoments,
  type MomentRow,
  recalcMomentCommentCount,
} from "../lib/moments";
import { getSiteSettings, isSiteInitialized } from "../lib/settings";
import type { AppEnv } from "../types";

export const publicRoutes = new Hono<AppEnv>();

publicRoutes.get("/site", async (c) => {
  const isAdmin = c.get("isAdmin");
  const [initialized, settings, momentsCountRow, tagsCountRow] = await Promise.all([
    isSiteInitialized(c.env.DB),
    getSiteSettings(c.env.DB),
    c.env.DB.prepare("SELECT COUNT(*) AS cnt FROM moments WHERE visibility = 'public'").first<{
      cnt: number;
    }>(),
    c.env.DB.prepare(
      `SELECT COUNT(DISTINCT mt.tag_id) AS cnt
       FROM moment_tags mt
       INNER JOIN moments m ON m.id = mt.moment_id
       WHERE m.visibility = 'public'`,
    ).first<{ cnt: number }>(),
  ]);

  return c.json({
    initialized,
    settings,
    r2Enabled: Boolean(c.env.MEDIA),
    totalMoments: momentsCountRow?.cnt ?? 0,
    totalTags: tagsCountRow?.cnt ?? 0,
    isAdmin,
  });
});

publicRoutes.get("/moments", async (c) => {
  const isAdmin = c.get("isAdmin");
  const settings = await getSiteSettings(c.env.DB);
  const pageRaw = Number(c.req.query("page") || "1");
  const pageSizeRaw = Number(c.req.query("pageSize") || String(settings.pageSize));
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;
  const pageSize =
    Number.isFinite(pageSizeRaw) && pageSizeRaw >= 1
      ? Math.min(50, Math.floor(pageSizeRaw))
      : settings.pageSize;

  const tag = c.req.query("tag")?.trim() || "";
  const q = c.req.query("q")?.trim() || "";
  const visParam = c.req.query("visibility") || "public";
  const visibilityFilter = isAdmin && (visParam === "all" || visParam === "private") ? visParam : "public";

  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (visibilityFilter === "public") {
    conditions.push("m.visibility = 'public'");
  } else if (visibilityFilter === "private") {
    conditions.push("m.visibility = 'private'");
  }

  if (tag) {
    conditions.push(
      `EXISTS (
        SELECT 1 FROM moment_tags mt
        INNER JOIN tags t ON t.id = mt.tag_id
        WHERE mt.moment_id = m.id AND (t.name = ? OR t.slug = ?)
      )`,
    );
    params.push(tag, tag.toLowerCase());
  }

  if (q) {
    const likePattern = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
    conditions.push(
      `(m.content LIKE ? ESCAPE '\\' OR EXISTS (
        SELECT 1 FROM moment_tags mt
        INNER JOIN tags t ON t.id = mt.tag_id
        WHERE mt.moment_id = m.id AND t.name LIKE ? ESCAPE '\\'
      ))`,
    );
    params.push(likePattern, likePattern);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const countRow = await c.env.DB.prepare(`SELECT COUNT(*) AS cnt FROM moments m ${whereClause}`)
    .bind(...params)
    .first<{ cnt: number }>();

  const total = countRow?.cnt ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const offset = (page - 1) * pageSize;

  const rowsRes = await c.env.DB.prepare(
    `SELECT m.id, m.content, m.visibility, m.is_pinned, m.allow_comment, m.like_count, m.comment_count, m.created_at, m.updated_at
     FROM moments m
     ${whereClause}
     ORDER BY m.is_pinned DESC, m.created_at DESC
     LIMIT ? OFFSET ?`,
  )
    .bind(...params, pageSize, offset)
    .all<MomentRow>();

  const visitorHash = await getVisitorIpHash(c);
  const items = await hydrateMoments(c.env.DB, rowsRes.results, visitorHash);

  const payload: PaginatedResponse<MomentItem> = {
    items,
    page,
    pageSize,
    total,
    totalPages,
  };
  return c.json(payload);
});

publicRoutes.get("/moments/:id", async (c) => {
  const id = c.req.param("id");
  const isAdmin = c.get("isAdmin");

  const row = await c.env.DB.prepare(
    `SELECT id, content, visibility, is_pinned, allow_comment, like_count, comment_count, created_at, updated_at
     FROM moments WHERE id = ?`,
  )
    .bind(id)
    .first<MomentRow>();

  if (!row || (row.visibility === "private" && !isAdmin)) {
    return c.json({ error: "动态不存在" }, 404);
  }

  const visitorHash = await getVisitorIpHash(c);
  const [moment] = await hydrateMoments(c.env.DB, [row], visitorHash);
  return c.json(moment);
});

publicRoutes.post("/moments/:id/like", async (c) => {
  const id = c.req.param("id");
  const isAdmin = c.get("isAdmin");

  const row = await c.env.DB.prepare("SELECT id, visibility FROM moments WHERE id = ?")
    .bind(id)
    .first<{ id: string; visibility: string }>();

  if (!row || (row.visibility === "private" && !isAdmin)) {
    return c.json({ error: "动态不存在" }, 404);
  }

  const visitorHash = await getVisitorIpHash(c);
  const existing = await c.env.DB.prepare(
    "SELECT 1 AS found FROM moment_likes WHERE moment_id = ? AND visitor_hash = ?",
  )
    .bind(id, visitorHash)
    .first<{ found: number }>();

  let liked = false;
  if (existing) {
    await c.env.DB.prepare(
      "DELETE FROM moment_likes WHERE moment_id = ? AND visitor_hash = ?",
    )
      .bind(id, visitorHash)
      .run();
    liked = false;
  } else {
    const now = Math.floor(Date.now() / 1000);
    await c.env.DB.prepare(
      "INSERT OR IGNORE INTO moment_likes (moment_id, visitor_hash, created_at) VALUES (?, ?, ?)",
    )
      .bind(id, visitorHash, now)
      .run();
    liked = true;
  }

  const countRow = await c.env.DB.prepare(
    "SELECT COUNT(*) AS cnt FROM moment_likes WHERE moment_id = ?",
  )
    .bind(id)
    .first<{ cnt: number }>();
  const likeCount = countRow?.cnt ?? 0;

  await c.env.DB.prepare("UPDATE moments SET like_count = ? WHERE id = ?")
    .bind(likeCount, id)
    .run();

  return c.json({ liked, likeCount });
});

publicRoutes.get("/tags", async (c) => {
  const isAdmin = c.get("isAdmin");
  const visClause = isAdmin ? "" : "WHERE m.visibility = 'public'";
  const res = await c.env.DB.prepare(
    `SELECT t.id, t.name, t.slug, COUNT(m.id) AS count
     FROM tags t
     INNER JOIN moment_tags mt ON mt.tag_id = t.id
     INNER JOIN moments m ON m.id = mt.moment_id
     ${visClause}
     GROUP BY t.id
     HAVING count > 0
     ORDER BY count DESC, t.name ASC`,
  ).all<TagSummary>();

  return c.json({ items: res.results });
});

publicRoutes.get("/archive", async (c) => {
  const nowSec = Math.floor(Date.now() / 1000);
  const yearAgo = nowSec - 365 * 86400;

  const [dailyRes, monthlyRes, totalRow] = await Promise.all([
    c.env.DB.prepare(
      `SELECT strftime('%Y-%m-%d', created_at, 'unixepoch', '+8 hours') AS date, COUNT(*) AS count
       FROM moments
       WHERE visibility = 'public' AND created_at >= ?
       GROUP BY date
       ORDER BY date ASC`,
    )
      .bind(yearAgo)
      .all<{ date: string; count: number }>(),
    c.env.DB.prepare(
      `SELECT strftime('%Y-%m', created_at, 'unixepoch', '+8 hours') AS month, COUNT(*) AS count
       FROM moments
       WHERE visibility = 'public'
       GROUP BY month
       ORDER BY month DESC`,
    ).all<{ month: string; count: number }>(),
    c.env.DB.prepare("SELECT COUNT(*) AS cnt FROM moments WHERE visibility = 'public'").first<{
      cnt: number;
    }>(),
  ]);

  const payload: ArchiveData = {
    heatmap: dailyRes.results,
    months: monthlyRes.results,
    totalPublic: totalRow?.cnt ?? 0,
  };
  return c.json(payload);
});

interface CommentRow {
  id: string;
  moment_id: string;
  parent_id: string | null;
  author_name: string;
  author_email_hash: string | null;
  author_url: string | null;
  is_admin: number;
  content: string;
  status: "approved" | "pending";
  created_at: number;
}

function mapCommentRow(r: CommentRow): CommentItem {
  return {
    id: r.id,
    momentId: r.moment_id,
    parentId: r.parent_id,
    authorName: r.author_name,
    authorEmailHash: r.author_email_hash,
    authorUrl: r.author_url,
    isAdmin: r.is_admin === 1,
    content: r.content,
    status: r.status,
    createdAt: r.created_at,
  };
}

publicRoutes.get("/moments/:id/comments", async (c) => {
  const id = c.req.param("id");
  const isAdmin = c.get("isAdmin");

  const moment = await c.env.DB.prepare("SELECT id, visibility FROM moments WHERE id = ?")
    .bind(id)
    .first<{ id: string; visibility: string }>();

  if (!moment || (moment.visibility === "private" && !isAdmin)) {
    return c.json({ error: "动态不存在" }, 404);
  }

  const statusClause = isAdmin ? "" : "AND status = 'approved'";
  const res = await c.env.DB.prepare(
    `SELECT id, moment_id, parent_id, author_name, author_email_hash, author_url, is_admin, content, status, created_at
     FROM comments
     WHERE moment_id = ? ${statusClause}
     ORDER BY created_at ASC`,
  )
    .bind(id)
    .all<CommentRow>();

  return c.json({ items: res.results.map(mapCommentRow) });
});

const createCommentSchema = z.object({
  authorName: z.string().trim().max(40).optional(),
  authorEmail: z
    .string()
    .trim()
    .max(120)
    .optional()
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "邮箱格式不正确"),
  authorUrl: z
    .string()
    .trim()
    .max(200)
    .optional()
    .refine((v) => !v || /^https?:\/\/.+/i.test(v), "网址需以 http:// 或 https:// 开头"),
  content: z.string().trim().min(1, "评论内容不能为空").max(1000, "评论最多 1000 字"),
  parentId: z.string().trim().max(40).nullable().optional(),
});

publicRoutes.post("/moments/:id/comments", async (c) => {
  const id = c.req.param("id");
  const isAdmin = c.get("isAdmin");
  const settings = await getSiteSettings(c.env.DB);

  if (!settings.commentsEnabled) {
    return c.json({ error: "全站评论已关闭" }, 403);
  }

  const moment = await c.env.DB.prepare(
    "SELECT id, visibility, allow_comment FROM moments WHERE id = ?",
  )
    .bind(id)
    .first<{ id: string; visibility: string; allow_comment: number }>();

  if (!moment || (moment.visibility === "private" && !isAdmin)) {
    return c.json({ error: "动态不存在" }, 404);
  }

  if (moment.allow_comment !== 1) {
    return c.json({ error: "该动态已关闭评论" }, 403);
  }

  const rawBody = await c.req.json().catch(() => null);
  const parsed = createCommentSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstErr = parsed.error.issues[0]?.message || "参数格式错误";
    return c.json({ error: firstErr }, 400);
  }

  const data = parsed.data;
  const authorName = isAdmin
    ? data.authorName || settings.authorName
    : (data.authorName || "").trim();

  if (!authorName) {
    return c.json({ error: "请填写昵称" }, 400);
  }

  // Normalize two-level threading: if replying to a reply, attach to top-level parent
  let parentId: string | null = data.parentId || null;
  if (parentId) {
    const parentRow = await c.env.DB.prepare(
      "SELECT id, parent_id FROM comments WHERE id = ? AND moment_id = ?",
    )
      .bind(parentId, id)
      .first<{ id: string; parent_id: string | null }>();
    if (!parentRow) {
      return c.json({ error: "回复的目标评论不存在" }, 400);
    }
    if (parentRow.parent_id) {
      parentId = parentRow.parent_id;
    }
  }

  const ipHash = await getVisitorIpHash(c);
  const now = Math.floor(Date.now() / 1000);

  if (!isAdmin) {
    const rateRow = await c.env.DB.prepare(
      "SELECT COUNT(*) AS cnt FROM comments WHERE ip_hash = ? AND created_at > ?",
    )
      .bind(ipHash, now - 60)
      .first<{ cnt: number }>();
    if ((rateRow?.cnt ?? 0) >= 5) {
      return c.json({ error: "评论过于频繁，请稍后再试" }, 429);
    }
  }

  const emailHash = data.authorEmail
    ? await sha256Hex(data.authorEmail.trim().toLowerCase())
    : null;
  const status: "approved" | "pending" =
    isAdmin || !settings.commentsRequireApproval ? "approved" : "pending";
  const commentId = generateId("cmt_");

  await c.env.DB.prepare(
    `INSERT INTO comments (id, moment_id, parent_id, author_name, author_email_hash, author_url, is_admin, content, status, ip_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      commentId,
      id,
      parentId,
      authorName,
      emailHash,
      data.authorUrl || null,
      isAdmin ? 1 : 0,
      data.content,
      status,
      ipHash,
      now,
    )
    .run();

  if (status === "approved") {
    await recalcMomentCommentCount(c.env.DB, id);
  }

  const created: CommentItem = {
    id: commentId,
    momentId: id,
    parentId,
    authorName,
    authorEmailHash: emailHash,
    authorUrl: data.authorUrl || null,
    isAdmin,
    content: data.content,
    status,
    createdAt: now,
  };

  return c.json(created, 201);
});
