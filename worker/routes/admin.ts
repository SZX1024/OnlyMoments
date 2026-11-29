import { Hono } from "hono";
import { setCookie } from "hono/cookie";
import { z } from "zod";
import type {
  AdminCommentItem,
  AdminStats,
  ExportBackupV1,
  MediaLibraryItem,
  PaginatedResponse,
} from "../../shared/types";
import {
  generateId,
  hashPasswordPbkdf2,
  resolveSessionSecret,
  signSessionToken,
  verifyAdminPassword,
} from "../lib/crypto";
import {
  hydrateMoments,
  type MomentRow,
  recalcMomentCommentCount,
  syncMomentRelations,
} from "../lib/moments";
import {
  bumpTokenVersion,
  getAdminPasswordHash,
  getSiteSettings,
  setAdminPasswordHash,
  siteSettingsSchema,
  updateSiteSettings,
} from "../lib/settings";
import { requireAdmin, SESSION_COOKIE_NAME } from "../middleware/auth";
import type { AppEnv } from "../types";

export const adminRoutes = new Hono<AppEnv>();

adminRoutes.use("*", requireAdmin);

const mediaItemSchema = z.object({
  id: z.string().optional(),
  type: z.enum(["image", "video", "audio"]),
  url: z
    .string()
    .trim()
    .min(1)
    .max(1000)
    .refine((v) => v.startsWith("/") || /^https?:\/\//i.test(v), "Invalid media URL"),
  storageKey: z.string().max(300).nullable().optional(),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional(),
  alt: z.string().max(200).optional(),
  sortOrder: z.number().int().min(0).optional(),
});

const momentUpsertSchema = z.object({
  content: z.string().trim().min(1, "内容不能为空").max(20_000),
  visibility: z.enum(["public", "private"]).default("public"),
  isPinned: z.boolean().default(false),
  allowComment: z.boolean().default(true),
  tags: z.array(z.string().trim().min(1).max(32)).max(20).default([]),
  media: z.array(mediaItemSchema).max(18).default([]),
  createdAt: z.number().int().positive().optional(),
});

const momentPatchSchema = z.object({
  visibility: z.enum(["public", "private"]).optional(),
  isPinned: z.boolean().optional(),
  allowComment: z.boolean().optional(),
});

adminRoutes.get("/stats", async (c) => {
  const [momentsRow, likesRow, commentsRow, mediaRow] = await Promise.all([
    c.env.DB.prepare(
      `SELECT
        SUM(CASE WHEN visibility = 'public' THEN 1 ELSE 0 END) AS pub,
        SUM(CASE WHEN visibility = 'private' THEN 1 ELSE 0 END) AS priv
       FROM moments`,
    ).first<{ pub: number | null; priv: number | null }>(),
    c.env.DB.prepare("SELECT COALESCE(SUM(like_count), 0) AS likes FROM moments").first<{
      likes: number;
    }>(),
    c.env.DB.prepare(
      `SELECT
        SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending
       FROM comments`,
    ).first<{ approved: number | null; pending: number | null }>(),
    c.env.DB.prepare(
      "SELECT COUNT(*) AS cnt, COALESCE(SUM(size), 0) AS bytes FROM media_library",
    ).first<{ cnt: number; bytes: number }>(),
  ]);

  const stats: AdminStats = {
    publicMoments: momentsRow?.pub ?? 0,
    privateMoments: momentsRow?.priv ?? 0,
    totalLikes: likesRow?.likes ?? 0,
    approvedComments: commentsRow?.approved ?? 0,
    pendingComments: commentsRow?.pending ?? 0,
    mediaCount: mediaRow?.cnt ?? 0,
    mediaBytes: mediaRow?.bytes ?? 0,
    r2Enabled: Boolean(c.env.MEDIA),
  };
  return c.json(stats);
});

adminRoutes.post("/moments", async (c) => {
  const raw = await c.req.json().catch(() => null);
  const parsed = momentUpsertSchema.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || "参数错误" }, 400);
  }

  const data = parsed.data;
  const id = generateId("m_");
  const now = Math.floor(Date.now() / 1000);
  const createdAt = data.createdAt ?? now;

  await c.env.DB.prepare(
    `INSERT INTO moments (id, content, visibility, is_pinned, allow_comment, like_count, comment_count, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?)`,
  )
    .bind(
      id,
      data.content,
      data.visibility,
      data.isPinned ? 1 : 0,
      data.allowComment ? 1 : 0,
      createdAt,
      now,
    )
    .run();

  await syncMomentRelations(c.env.DB, id, data.tags, data.media);

  const row = await c.env.DB.prepare(
    `SELECT id, content, visibility, is_pinned, allow_comment, like_count, comment_count, created_at, updated_at
     FROM moments WHERE id = ?`,
  )
    .bind(id)
    .first<MomentRow>();

  const [moment] = await hydrateMoments(c.env.DB, row ? [row] : []);
  return c.json(moment, 201);
});

adminRoutes.put("/moments/:id", async (c) => {
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare("SELECT id, created_at FROM moments WHERE id = ?")
    .bind(id)
    .first<{ id: string; created_at: number }>();

  if (!existing) {
    return c.json({ error: "动态不存在" }, 404);
  }

  const raw = await c.req.json().catch(() => null);
  const parsed = momentUpsertSchema.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || "参数错误" }, 400);
  }

  const data = parsed.data;
  const now = Math.floor(Date.now() / 1000);
  const createdAt = data.createdAt ?? existing.created_at;

  await c.env.DB.prepare(
    `UPDATE moments
     SET content = ?, visibility = ?, is_pinned = ?, allow_comment = ?, created_at = ?, updated_at = ?
     WHERE id = ?`,
  )
    .bind(
      data.content,
      data.visibility,
      data.isPinned ? 1 : 0,
      data.allowComment ? 1 : 0,
      createdAt,
      now,
      id,
    )
    .run();

  await syncMomentRelations(c.env.DB, id, data.tags, data.media);

  const row = await c.env.DB.prepare(
    `SELECT id, content, visibility, is_pinned, allow_comment, like_count, comment_count, created_at, updated_at
     FROM moments WHERE id = ?`,
  )
    .bind(id)
    .first<MomentRow>();

  const [moment] = await hydrateMoments(c.env.DB, row ? [row] : []);
  return c.json(moment);
});

adminRoutes.patch("/moments/:id", async (c) => {
  const id = c.req.param("id");
  const existing = await c.env.DB.prepare(
    "SELECT id, visibility, is_pinned, allow_comment FROM moments WHERE id = ?",
  )
    .bind(id)
    .first<{ id: string; visibility: string; is_pinned: number; allow_comment: number }>();

  if (!existing) {
    return c.json({ error: "动态不存在" }, 404);
  }

  const raw = await c.req.json().catch(() => null);
  const parsed = momentPatchSchema.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: "参数错误" }, 400);
  }

  const nextVisibility = parsed.data.visibility ?? existing.visibility;
  const nextPinned =
    parsed.data.isPinned !== undefined ? (parsed.data.isPinned ? 1 : 0) : existing.is_pinned;
  const nextAllowComment =
    parsed.data.allowComment !== undefined
      ? parsed.data.allowComment
        ? 1
        : 0
      : existing.allow_comment;
  const now = Math.floor(Date.now() / 1000);

  await c.env.DB.prepare(
    `UPDATE moments SET visibility = ?, is_pinned = ?, allow_comment = ?, updated_at = ? WHERE id = ?`,
  )
    .bind(nextVisibility, nextPinned, nextAllowComment, now, id)
    .run();

  const row = await c.env.DB.prepare(
    `SELECT id, content, visibility, is_pinned, allow_comment, like_count, comment_count, created_at, updated_at
     FROM moments WHERE id = ?`,
  )
    .bind(id)
    .first<MomentRow>();

  const [moment] = await hydrateMoments(c.env.DB, row ? [row] : []);
  return c.json(moment);
});

adminRoutes.delete("/moments/:id", async (c) => {
  const id = c.req.param("id");
  const deleteMedia = c.req.query("deleteMedia") === "1";

  const mediaKeysRes = deleteMedia
    ? await c.env.DB.prepare(
        "SELECT DISTINCT storage_key FROM moment_media WHERE moment_id = ? AND storage_key IS NOT NULL",
      )
        .bind(id)
        .all<{ storage_key: string }>()
    : { results: [] as { storage_key: string }[] };

  const delRes = await c.env.DB.prepare("DELETE FROM moments WHERE id = ?").bind(id).run();
  if (!delRes.meta.changes) {
    return c.json({ error: "动态不存在" }, 404);
  }

  if (deleteMedia && c.env.MEDIA && mediaKeysRes.results.length > 0) {
    for (const item of mediaKeysRes.results) {
      const refRow = await c.env.DB.prepare(
        "SELECT COUNT(*) AS cnt FROM moment_media WHERE storage_key = ?",
      )
        .bind(item.storage_key)
        .first<{ cnt: number }>();
      if ((refRow?.cnt ?? 0) === 0) {
        await c.env.MEDIA.delete(item.storage_key);
        await c.env.DB.prepare("DELETE FROM media_library WHERE key = ?")
          .bind(item.storage_key)
          .run();
      }
    }
  }

  return c.json({ ok: true });
});

// Comments management
adminRoutes.get("/comments", async (c) => {
  const status = c.req.query("status") || "all";
  const pageRaw = Number(c.req.query("page") || "1");
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;
  const pageSize = 20;
  const offset = (page - 1) * pageSize;

  const whereClause =
    status === "approved" || status === "pending" ? "WHERE c.status = ?" : "";
  const params = status === "approved" || status === "pending" ? [status] : [];

  const countRow = await c.env.DB.prepare(`SELECT COUNT(*) AS cnt FROM comments c ${whereClause}`)
    .bind(...params)
    .first<{ cnt: number }>();
  const total = countRow?.cnt ?? 0;

  const rowsRes = await c.env.DB.prepare(
    `SELECT c.id, c.moment_id, c.parent_id, c.author_name, c.author_email_hash, c.author_url,
            c.is_admin, c.content, c.status, c.created_at,
            substr(m.content, 1, 80) AS moment_excerpt
     FROM comments c
     INNER JOIN moments m ON m.id = c.moment_id
     ${whereClause}
     ORDER BY c.created_at DESC
     LIMIT ? OFFSET ?`,
  )
    .bind(...params, pageSize, offset)
    .all<{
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
      moment_excerpt: string;
    }>();

  const items: AdminCommentItem[] = rowsRes.results.map((r) => ({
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
    momentExcerpt: r.moment_excerpt,
  }));

  const payload: PaginatedResponse<AdminCommentItem> = {
    items,
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
  return c.json(payload);
});

adminRoutes.patch("/comments/:id", async (c) => {
  const id = c.req.param("id");
  const body = (await c.req.json().catch(() => null)) as { status?: string } | null;
  if (!body || (body.status !== "approved" && body.status !== "pending")) {
    return c.json({ error: "无效状态" }, 400);
  }

  const row = await c.env.DB.prepare("SELECT id, moment_id FROM comments WHERE id = ?")
    .bind(id)
    .first<{ id: string; moment_id: string }>();
  if (!row) {
    return c.json({ error: "评论不存在" }, 404);
  }

  await c.env.DB.prepare("UPDATE comments SET status = ? WHERE id = ?")
    .bind(body.status, id)
    .run();
  await recalcMomentCommentCount(c.env.DB, row.moment_id);
  return c.json({ ok: true, status: body.status });
});

adminRoutes.delete("/comments/:id", async (c) => {
  const id = c.req.param("id");
  const row = await c.env.DB.prepare("SELECT id, moment_id FROM comments WHERE id = ?")
    .bind(id)
    .first<{ id: string; moment_id: string }>();
  if (!row) {
    return c.json({ error: "评论不存在" }, 404);
  }

  await c.env.DB.prepare("DELETE FROM comments WHERE id = ?").bind(id).run();
  await recalcMomentCommentCount(c.env.DB, row.moment_id);
  return c.json({ ok: true });
});

// Media Library & R2 Uploads
const ALLOWED_MIME_EXT: Record<string, { ext: string; type: "image" | "video" | "audio" }> = {
  "image/jpeg": { ext: "jpg", type: "image" },
  "image/png": { ext: "png", type: "image" },
  "image/gif": { ext: "gif", type: "image" },
  "image/webp": { ext: "webp", type: "image" },
  "image/avif": { ext: "avif", type: "image" },
  "video/mp4": { ext: "mp4", type: "video" },
  "video/webm": { ext: "webm", type: "video" },
  "audio/mpeg": { ext: "mp3", type: "audio" },
  "audio/ogg": { ext: "ogg", type: "audio" },
  "audio/wav": { ext: "wav", type: "audio" },
  "audio/mp4": { ext: "m4a", type: "audio" },
};

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

adminRoutes.get("/media", async (c) => {
  const res = await c.env.DB.prepare(
    `SELECT ml.key, ml.url, ml.content_type, ml.size, ml.width, ml.height, ml.created_at,
            COUNT(mm.id) AS ref_count
     FROM media_library ml
     LEFT JOIN moment_media mm ON mm.storage_key = ml.key
     GROUP BY ml.key
     ORDER BY ml.created_at DESC
     LIMIT 200`,
  ).all<{
    key: string;
    url: string;
    content_type: string;
    size: number;
    width: number | null;
    height: number | null;
    created_at: number;
    ref_count: number;
  }>();

  const items: MediaLibraryItem[] = res.results.map((r) => ({
    key: r.key,
    url: r.url,
    contentType: r.content_type,
    size: r.size,
    width: r.width,
    height: r.height,
    createdAt: r.created_at,
    refCount: r.ref_count,
  }));

  return c.json({ items, r2Enabled: Boolean(c.env.MEDIA) });
});

adminRoutes.post("/media/upload", async (c) => {
  if (!c.env.MEDIA) {
    return c.json(
      {
        error: "未配置 Cloudflare R2 存储桶，请使用外链模式或绑定 R2 后重试",
        code: "R2_NOT_CONFIGURED",
      },
      501,
    );
  }

  const formData = await c.req.formData().catch(() => null);
  if (!formData) {
    return c.json({ error: "请求体需为 multipart/form-data" }, 400);
  }

  const file = formData.get("file");
  if (!file || !(file instanceof File)) {
    return c.json({ error: "缺少上传文件" }, 400);
  }

  const meta = ALLOWED_MIME_EXT[file.type];
  if (!meta) {
    return c.json({ error: `不支持的文件类型: ${file.type || "unknown"}` }, 400);
  }

  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    return c.json({ error: "文件大小需在 1B 到 20MB 之间" }, 400);
  }

  const widthRaw = Number(formData.get("width") || "");
  const heightRaw = Number(formData.get("height") || "");
  const width = Number.isInteger(widthRaw) && widthRaw > 0 ? widthRaw : null;
  const height = Number.isInteger(heightRaw) && heightRaw > 0 ? heightRaw : null;

  const nowDate = new Date();
  const yyyy = String(nowDate.getUTCFullYear());
  const mm = String(nowDate.getUTCMonth() + 1).padStart(2, "0");
  const key = `${yyyy}/${mm}/${crypto.randomUUID()}.${meta.ext}`;

  await c.env.MEDIA.put(key, file.stream(), {
    httpMetadata: {
      contentType: file.type,
    },
  });

  const basePublicUrl = (c.env.R2_PUBLIC_URL || "").replace(/\/+$/, "");
  const url = basePublicUrl ? `${basePublicUrl}/${key}` : `/media/${key}`;
  const now = Math.floor(Date.now() / 1000);

  await c.env.DB.prepare(
    `INSERT INTO media_library (key, url, content_type, size, width, height, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(key, url, file.type, file.size, width, height, now)
    .run();

  return c.json({
    key,
    url,
    type: meta.type,
    contentType: file.type,
    size: file.size,
    width,
    height,
  });
});

adminRoutes.delete("/media/:key{.*}", async (c) => {
  const key = c.req.param("key");
  if (!key || key.includes("..")) {
    return c.json({ error: "非法路径" }, 400);
  }

  if (c.env.MEDIA) {
    await c.env.MEDIA.delete(key);
  }
  await c.env.DB.prepare("DELETE FROM media_library WHERE key = ?").bind(key).run();
  return c.json({ ok: true });
});

// Settings
adminRoutes.get("/settings", async (c) => {
  const settings = await getSiteSettings(c.env.DB);
  return c.json(settings);
});

adminRoutes.put("/settings", async (c) => {
  const raw = await c.req.json().catch(() => null);
  const parsed = siteSettingsSchema.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || "设置格式有误" }, 400);
  }
  const saved = await updateSiteSettings(c.env.DB, parsed.data);
  return c.json(saved);
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "请输入当前密码").max(200),
  newPassword: z.string().min(6, "新密码至少 6 位").max(128),
});

adminRoutes.put("/password", async (c) => {
  const raw = await c.req.json().catch(() => null);
  const parsed = changePasswordSchema.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || "参数有误" }, 400);
  }

  const storedHash = await getAdminPasswordHash(c.env.DB);
  const configured = storedHash || c.env.ADMIN_PASSWORD || "";
  const ok = await verifyAdminPassword(parsed.data.currentPassword, configured);
  if (!ok) {
    return c.json({ error: "当前密码不正确" }, 400);
  }

  const nextHash = await hashPasswordPbkdf2(parsed.data.newPassword);
  await setAdminPasswordHash(c.env.DB, nextHash);
  const nextVersion = await bumpTokenVersion(c.env.DB);

  const secret = await resolveSessionSecret(c.env.DB, c.env);
  const exp = Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60;
  const token = await signSessionToken({ v: nextVersion, exp }, secret);
  const isHttps = new URL(c.req.url).protocol === "https:";
  setCookie(c, SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    path: "/",
    sameSite: "Lax",
    maxAge: 7 * 24 * 60 * 60,
    secure: isHttps,
  });

  return c.json({ ok: true });
});

// Export & Import JSON backup
adminRoutes.get("/export", async (c) => {
  const [settings, momentsRes, commentsRes] = await Promise.all([
    getSiteSettings(c.env.DB),
    c.env.DB.prepare(
      `SELECT id, content, visibility, is_pinned, allow_comment, like_count, comment_count, created_at, updated_at
       FROM moments ORDER BY created_at DESC`,
    ).all<MomentRow>(),
    c.env.DB.prepare(
      `SELECT id, moment_id, parent_id, author_name, author_email_hash, author_url, is_admin, content, status, created_at
       FROM comments ORDER BY created_at ASC`,
    ).all<{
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
    }>(),
  ]);

  const hydrated = await hydrateMoments(c.env.DB, momentsRes.results);
  const backup: ExportBackupV1 = {
    version: 1,
    exportedAt: Math.floor(Date.now() / 1000),
    settings,
    moments: hydrated.map((m) => ({
      id: m.id,
      content: m.content,
      visibility: m.visibility,
      isPinned: m.isPinned,
      allowComment: m.allowComment,
      likeCount: m.likeCount,
      commentCount: m.commentCount,
      createdAt: m.createdAt,
      updatedAt: m.updatedAt,
      tags: m.tags,
      media: m.media,
    })),
    comments: commentsRes.results.map((r) => ({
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
    })),
  };

  return new Response(JSON.stringify(backup, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="only-moments-backup.json"',
    },
  });
});

const backupImportSchema = z.object({
  version: z.literal(1),
  settings: siteSettingsSchema.optional(),
  importSettings: z.boolean().optional(),
  overwrite: z.boolean().optional(),
  moments: z
    .array(
      z.object({
        id: z.string().min(1).max(60),
        content: z.string().min(1),
        visibility: z.enum(["public", "private"]).default("public"),
        isPinned: z.boolean().default(false),
        allowComment: z.boolean().default(true),
        likeCount: z.number().int().min(0).default(0),
        commentCount: z.number().int().min(0).default(0),
        createdAt: z.number().int().positive(),
        updatedAt: z.number().int().positive(),
        tags: z.array(z.string()).default([]),
        media: z.array(mediaItemSchema).default([]),
      }),
    )
    .default([]),
  comments: z
    .array(
      z.object({
        id: z.string().min(1).max(60),
        momentId: z.string().min(1).max(60),
        parentId: z.string().nullable().default(null),
        authorName: z.string().min(1).max(60),
        authorEmailHash: z.string().nullable().default(null),
        authorUrl: z.string().nullable().default(null),
        isAdmin: z.boolean().default(false),
        content: z.string().min(1),
        status: z.enum(["approved", "pending"]).default("approved"),
        createdAt: z.number().int().positive(),
      }),
    )
    .default([]),
});

adminRoutes.post("/import", async (c) => {
  const raw = await c.req.json().catch(() => null);
  const parsed = backupImportSchema.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: "备份文件格式无效：" + (parsed.error.issues[0]?.message || "") }, 400);
  }

  const data = parsed.data;
  const overwrite = Boolean(data.overwrite);
  let importedMoments = 0;
  let skippedMoments = 0;
  let importedComments = 0;

  if (data.importSettings && data.settings) {
    await updateSiteSettings(c.env.DB, data.settings);
  }

  for (const m of data.moments) {
    const existing = await c.env.DB.prepare("SELECT id FROM moments WHERE id = ?")
      .bind(m.id)
      .first<{ id: string }>();

    if (existing && !overwrite) {
      skippedMoments++;
      continue;
    }

    if (existing && overwrite) {
      await c.env.DB.prepare(
        `UPDATE moments
         SET content = ?, visibility = ?, is_pinned = ?, allow_comment = ?, like_count = ?, comment_count = ?, created_at = ?, updated_at = ?
         WHERE id = ?`,
      )
        .bind(
          m.content,
          m.visibility,
          m.isPinned ? 1 : 0,
          m.allowComment ? 1 : 0,
          m.likeCount,
          m.commentCount,
          m.createdAt,
          m.updatedAt,
          m.id,
        )
        .run();
    } else {
      await c.env.DB.prepare(
        `INSERT INTO moments (id, content, visibility, is_pinned, allow_comment, like_count, comment_count, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          m.id,
          m.content,
          m.visibility,
          m.isPinned ? 1 : 0,
          m.allowComment ? 1 : 0,
          m.likeCount,
          m.commentCount,
          m.createdAt,
          m.updatedAt,
        )
        .run();
    }

    await syncMomentRelations(c.env.DB, m.id, m.tags, m.media);
    importedMoments++;
  }

  // Insert top-level comments before replies so foreign key parent_id resolves cleanly
  const sortedComments = [...data.comments].sort((a, b) => {
    if (!a.parentId && b.parentId) return -1;
    if (a.parentId && !b.parentId) return 1;
    return a.createdAt - b.createdAt;
  });

  const affectedMomentIds = new Set<string>();
  for (const cm of sortedComments) {
    const momentExists = await c.env.DB.prepare("SELECT id FROM moments WHERE id = ?")
      .bind(cm.momentId)
      .first<{ id: string }>();
    if (!momentExists) continue;

    await c.env.DB.prepare(
      `INSERT OR IGNORE INTO comments (id, moment_id, parent_id, author_name, author_email_hash, author_url, is_admin, content, status, ip_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
    )
      .bind(
        cm.id,
        cm.momentId,
        cm.parentId,
        cm.authorName,
        cm.authorEmailHash,
        cm.authorUrl,
        cm.isAdmin ? 1 : 0,
        cm.content,
        cm.status,
        cm.createdAt,
      )
      .run();
    importedComments++;
    affectedMomentIds.add(cm.momentId);
  }

  for (const mid of affectedMomentIds) {
    await recalcMomentCommentCount(c.env.DB, mid);
  }

  return c.json({
    ok: true,
    importedMoments,
    skippedMoments,
    importedComments,
  });
});
