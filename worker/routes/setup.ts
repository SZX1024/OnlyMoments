import { Hono } from "hono";
import { setCookie } from "hono/cookie";
import { z } from "zod";
import {
  hashPasswordPbkdf2,
  randomHex,
  signSessionToken,
} from "../lib/crypto";
import {
  completeInitialSetup,
  DEFAULT_SITE_SETTINGS,
  isSiteInitialized,
} from "../lib/settings";
import { SESSION_COOKIE_NAME } from "../middleware/auth";
import type { AppEnv } from "../types";

export const setupRoutes = new Hono<AppEnv>();

const safeUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (v) => v === "" || v.startsWith("/") || /^https?:\/\//i.test(v),
    "URL 需以 http(s):// 或 / 开头",
  );

const setupPayloadSchema = z.object({
  password: z.string().min(6, "管理员密码至少 6 位").max(128),
  siteTitle: z.string().trim().min(1, "请填写站点名称").max(80),
  siteSubtitle: z.string().trim().min(1, "请填写页面主标题").max(80),
  siteDescription: z.string().trim().max(240).default(""),
  defaultHue: z.number().int().min(0).max(360).default(345),
  defaultTheme: z.enum(["light", "dark", "system"]).default("system"),
  authorName: z.string().trim().min(1, "请填写博主昵称").max(50),
  authorBio: z.string().trim().max(240).default(""),
  authorAvatar: safeUrlSchema.default(""),
  socialLinks: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(40),
        icon: z.enum(["github", "bilibili", "steam", "mail", "twitter", "globe", "rss"]),
        url: z
          .string()
          .trim()
          .min(1)
          .max(500)
          .refine(
            (v) => /^(https?:\/\/|mailto:)/i.test(v),
            "社交链接需以 http(s):// 或 mailto: 开头",
          ),
      }),
    )
    .max(12)
    .default([]),
  commentsEnabled: z.boolean().default(true),
  commentsRequireApproval: z.boolean().default(false),
});

const AVATAR_MIME_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/avif": "avif",
};

setupRoutes.get("/status", async (c) => {
  const initialized = await isSiteInitialized(c.env.DB);
  return c.json({
    initialized,
    r2Enabled: Boolean(c.env.MEDIA),
  });
});

setupRoutes.post("/upload-avatar", async (c) => {
  if (await isSiteInitialized(c.env.DB)) {
    return c.json({ error: "站点已完成初始化" }, 403);
  }
  if (!c.env.MEDIA) {
    return c.json({ error: "未配置 Cloudflare R2 存储桶" }, 501);
  }

  const formData = await c.req.formData().catch(() => null);
  if (!formData) {
    return c.json({ error: "请求体需为 multipart/form-data" }, 400);
  }
  const file = formData.get("file");
  if (!file || !(file instanceof File)) {
    return c.json({ error: "缺少头像文件" }, 400);
  }
  const ext = AVATAR_MIME_EXT[file.type];
  if (!ext) {
    return c.json({ error: "头像仅支持 jpg/png/gif/webp/avif 图片" }, 400);
  }
  if (file.size <= 0 || file.size > 5 * 1024 * 1024) {
    return c.json({ error: "头像文件需小于 5MB" }, 400);
  }

  const key = `avatars/${crypto.randomUUID()}.${ext}`;
  await c.env.MEDIA.put(key, file.stream(), {
    httpMetadata: { contentType: file.type },
  });

  const basePublicUrl = (c.env.R2_PUBLIC_URL || "").replace(/\/+$/, "");
  const url = basePublicUrl ? `${basePublicUrl}/${key}` : `/media/${key}`;
  const now = Math.floor(Date.now() / 1000);

  await c.env.DB.prepare(
    `INSERT INTO media_library (key, url, content_type, size, width, height, created_at)
     VALUES (?, ?, ?, ?, NULL, NULL, ?)`,
  )
    .bind(key, url, file.type, file.size, now)
    .run();

  return c.json({ key, url });
});

setupRoutes.post("/", async (c) => {
  if (await isSiteInitialized(c.env.DB)) {
    return c.json({ error: "站点已完成初始化，无法重复配置" }, 403);
  }

  const raw = await c.req.json().catch(() => null);
  const parsed = setupPayloadSchema.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || "配置参数有误" }, 400);
  }

  const d = parsed.data;
  const [passwordHash] = await Promise.all([hashPasswordPbkdf2(d.password)]);
  const sessionSecret = c.env.SESSION_SECRET || randomHex(32);
  const ipHashSalt = c.env.IP_HASH_SALT || randomHex(16);

  await completeInitialSetup(c.env.DB, {
    settings: {
      ...DEFAULT_SITE_SETTINGS,
      siteTitle: d.siteTitle,
      siteSubtitle: d.siteSubtitle,
      siteDescription: d.siteDescription,
      defaultHue: d.defaultHue,
      defaultTheme: d.defaultTheme,
      authorName: d.authorName,
      authorBio: d.authorBio,
      authorAvatar: d.authorAvatar,
      socialLinks: d.socialLinks,
      commentsEnabled: d.commentsEnabled,
      commentsRequireApproval: d.commentsRequireApproval,
    },
    passwordHash,
    sessionSecret,
    ipHashSalt,
  });

  const exp = Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60;
  const token = await signSessionToken({ v: 1, exp }, sessionSecret);
  const isHttps = new URL(c.req.url).protocol === "https:";
  setCookie(c, SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    path: "/",
    sameSite: "Lax",
    maxAge: 7 * 24 * 60 * 60,
    secure: isHttps,
  });

  return c.json({ ok: true, initialized: true, isAdmin: true }, 201);
});
