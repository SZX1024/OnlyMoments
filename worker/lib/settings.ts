import { z } from "zod";
import type { SiteSettings } from "../../shared/types";

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  siteTitle: "OnlyMoments",
  siteSubtitle: "瞬间",
  siteDescription: "记录生活里的每一个闪光瞬间",
  defaultHue: 345,
  defaultTheme: "system",
  pageSize: 10,
  bannerEnabled: false,
  bannerUrl: "",
  authorName: "SZX10246",
  authorBio: "记录日常、想法与闪光瞬间",
  authorAvatar: "",
  socialLinks: [
    { label: "GitHub", icon: "github", url: "https://github.com" },
  ],
  navLinks: [
    { label: "瞬间", url: "/", external: false },
    { label: "归档", url: "/archive", external: false },
  ],
  footerText: "Powered by OnlyMoments & Cloudflare",
  icpText: "",
  icpUrl: "",
  commentsEnabled: true,
  commentsRequireApproval: false,
};

const safeUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (v) => v === "" || v.startsWith("/") || /^https?:\/\//i.test(v),
    "URL must start with http(s):// or /",
  );

export const siteSettingsSchema = z.object({
  siteTitle: z.string().trim().min(1).max(80),
  siteSubtitle: z.string().trim().min(1).max(80),
  siteDescription: z.string().trim().max(240),
  defaultHue: z.number().int().min(0).max(360),
  defaultTheme: z.enum(["light", "dark", "system"]),
  pageSize: z.number().int().min(1).max(50),
  bannerEnabled: z.boolean(),
  bannerUrl: safeUrlSchema,
  authorName: z.string().trim().min(1).max(50),
  authorBio: z.string().trim().max(240),
  authorAvatar: safeUrlSchema,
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
            "Social link must use http(s):// or mailto:",
          ),
      }),
    )
    .max(12),
  navLinks: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(30),
        url: z
          .string()
          .trim()
          .min(1)
          .max(500)
          .refine((v) => v.startsWith("/") || /^https?:\/\//i.test(v), "Invalid nav URL"),
        external: z.boolean(),
      }),
    )
    .max(10),
  footerText: z.string().trim().max(200),
  icpText: z.string().trim().max(80),
  icpUrl: safeUrlSchema,
  commentsEnabled: z.boolean(),
  commentsRequireApproval: z.boolean(),
});

const SITE_SETTINGS_KEY = "site_settings";
const TOKEN_VERSION_KEY = "token_version";
const SETUP_COMPLETED_KEY = "setup_completed";
const ADMIN_PASSWORD_HASH_KEY = "admin_password_hash";
const SESSION_SECRET_KEY = "session_secret";
const IP_HASH_SALT_KEY = "ip_hash_salt";

export async function getInternalSetting(db: D1Database, key: string): Promise<string | null> {
  const row = await db
    .prepare("SELECT value FROM settings WHERE key = ?")
    .bind(key)
    .first<{ value: string }>();
  return row?.value ?? null;
}

export async function isSiteInitialized(db: D1Database): Promise<boolean> {
  const val = await getInternalSetting(db, SETUP_COMPLETED_KEY);
  return val === "true";
}

export async function getAdminPasswordHash(db: D1Database): Promise<string | null> {
  return getInternalSetting(db, ADMIN_PASSWORD_HASH_KEY);
}

export async function setAdminPasswordHash(db: D1Database, hash: string): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  await db
    .prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    )
    .bind(ADMIN_PASSWORD_HASH_KEY, hash, now)
    .run();
}

export async function completeInitialSetup(
  db: D1Database,
  params: {
    settings: SiteSettings;
    passwordHash: string;
    sessionSecret: string;
    ipHashSalt: string;
  },
): Promise<SiteSettings> {
  const validated = siteSettingsSchema.parse(params.settings);
  const now = Math.floor(Date.now() / 1000);
  const upsert = (key: string, value: string) =>
    db
      .prepare(
        `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      )
      .bind(key, value, now);

  await db.batch([
    upsert(SITE_SETTINGS_KEY, JSON.stringify(validated)),
    upsert(ADMIN_PASSWORD_HASH_KEY, params.passwordHash),
    upsert(SESSION_SECRET_KEY, params.sessionSecret),
    upsert(IP_HASH_SALT_KEY, params.ipHashSalt),
    upsert(TOKEN_VERSION_KEY, "1"),
    upsert(SETUP_COMPLETED_KEY, "true"),
  ]);

  return validated;
}

export async function getSiteSettings(db: D1Database): Promise<SiteSettings> {
  const row = await db
    .prepare("SELECT value FROM settings WHERE key = ?")
    .bind(SITE_SETTINGS_KEY)
    .first<{ value: string }>();

  if (!row) {
    return DEFAULT_SITE_SETTINGS;
  }

  try {
    const parsed = JSON.parse(row.value) as Partial<SiteSettings>;
    return {
      ...DEFAULT_SITE_SETTINGS,
      ...parsed,
      socialLinks: Array.isArray(parsed.socialLinks)
        ? parsed.socialLinks
        : DEFAULT_SITE_SETTINGS.socialLinks,
      navLinks: Array.isArray(parsed.navLinks)
        ? parsed.navLinks
        : DEFAULT_SITE_SETTINGS.navLinks,
    };
  } catch {
    return DEFAULT_SITE_SETTINGS;
  }
}

export async function updateSiteSettings(db: D1Database, next: SiteSettings): Promise<SiteSettings> {
  const validated = siteSettingsSchema.parse(next);
  const now = Math.floor(Date.now() / 1000);
  await db
    .prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    )
    .bind(SITE_SETTINGS_KEY, JSON.stringify(validated), now)
    .run();
  return validated;
}

export async function getTokenVersion(db: D1Database): Promise<number> {
  const row = await db
    .prepare("SELECT value FROM settings WHERE key = ?")
    .bind(TOKEN_VERSION_KEY)
    .first<{ value: string }>();
  if (!row) return 1;
  const num = Number(row.value);
  return Number.isInteger(num) && num >= 1 ? num : 1;
}

export async function bumpTokenVersion(db: D1Database): Promise<number> {
  const current = await getTokenVersion(db);
  const next = current + 1;
  const now = Math.floor(Date.now() / 1000);
  await db
    .prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    )
    .bind(TOKEN_VERSION_KEY, String(next), now)
    .run();
  return next;
}
