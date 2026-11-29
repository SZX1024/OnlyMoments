import type { MediaType, MomentItem, MomentMedia, Visibility } from "../../shared/types";
import { generateId } from "./crypto";

export interface MomentRow {
  id: string;
  content: string;
  visibility: Visibility;
  is_pinned: number;
  allow_comment: number;
  like_count: number;
  comment_count: number;
  created_at: number;
  updated_at: number;
}

interface MediaRow {
  id: string;
  moment_id: string;
  type: MediaType;
  url: string;
  storage_key: string | null;
  width: number | null;
  height: number | null;
  alt: string;
  sort_order: number;
}

interface TagJoinRow {
  moment_id: string;
  name: string;
}

interface LikeRow {
  moment_id: string;
}

export interface MediaInput {
  id?: string;
  type: MediaType;
  url: string;
  storageKey?: string | null;
  width?: number | null;
  height?: number | null;
  alt?: string;
  sortOrder?: number;
}

export function slugifyTag(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[/?#%&+]+/g, "");
  return cleaned || "tag";
}

/**
 * Batch-hydrates media, tags, and visitor like status in at most 3 queries
 * to stay well within D1's free-tier per-invocation query ceiling.
 */
export async function hydrateMoments(
  db: D1Database,
  rows: MomentRow[],
  visitorHash?: string,
): Promise<MomentItem[]> {
  if (rows.length === 0) return [];

  const ids = rows.map((r) => r.id);
  const placeholders = ids.map(() => "?").join(", ");

  const mediaStmt = db
    .prepare(
      `SELECT id, moment_id, type, url, storage_key, width, height, alt, sort_order
       FROM moment_media
       WHERE moment_id IN (${placeholders})
       ORDER BY sort_order ASC`,
    )
    .bind(...ids);

  const tagStmt = db
    .prepare(
      `SELECT mt.moment_id, t.name
       FROM moment_tags mt
       INNER JOIN tags t ON t.id = mt.tag_id
       WHERE mt.moment_id IN (${placeholders})
       ORDER BY t.name ASC`,
    )
    .bind(...ids);

  const likeStmt = visitorHash
    ? db
        .prepare(
          `SELECT moment_id FROM moment_likes
           WHERE visitor_hash = ? AND moment_id IN (${placeholders})`,
        )
        .bind(visitorHash, ...ids)
    : null;

  const [mediaRes, tagRes, likeRes] = await Promise.all([
    mediaStmt.all<MediaRow>(),
    tagStmt.all<TagJoinRow>(),
    likeStmt ? likeStmt.all<LikeRow>() : Promise.resolve({ results: [] as LikeRow[] }),
  ]);

  const mediaByMoment = new Map<string, MomentMedia[]>();
  for (const m of mediaRes.results) {
    const list = mediaByMoment.get(m.moment_id) ?? [];
    list.push({
      id: m.id,
      type: m.type,
      url: m.url,
      storageKey: m.storage_key,
      width: m.width,
      height: m.height,
      alt: m.alt,
      sortOrder: m.sort_order,
    });
    mediaByMoment.set(m.moment_id, list);
  }

  const tagsByMoment = new Map<string, string[]>();
  for (const t of tagRes.results) {
    const list = tagsByMoment.get(t.moment_id) ?? [];
    list.push(t.name);
    tagsByMoment.set(t.moment_id, list);
  }

  const likedSet = new Set<string>(likeRes.results.map((l) => l.moment_id));

  return rows.map((r) => ({
    id: r.id,
    content: r.content,
    visibility: r.visibility,
    isPinned: r.is_pinned === 1,
    allowComment: r.allow_comment === 1,
    likeCount: r.like_count,
    commentCount: r.comment_count,
    likedByMe: likedSet.has(r.id),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    tags: tagsByMoment.get(r.id) ?? [],
    media: mediaByMoment.get(r.id) ?? [],
  }));
}

export async function syncMomentRelations(
  db: D1Database,
  momentId: string,
  rawTags: string[],
  media: MediaInput[],
): Promise<void> {
  const uniqueTags = Array.from(
    new Set(rawTags.map((t) => t.trim()).filter((t) => t.length > 0)),
  ).slice(0, 20);

  await db.batch([
    db.prepare("DELETE FROM moment_tags WHERE moment_id = ?").bind(momentId),
    db.prepare("DELETE FROM moment_media WHERE moment_id = ?").bind(momentId),
  ]);

  if (uniqueTags.length > 0) {
    for (const name of uniqueTags) {
      const slug = slugifyTag(name);
      await db
        .prepare("INSERT OR IGNORE INTO tags (name, slug) VALUES (?, ?)")
        .bind(name, slug)
        .run();
    }

    const placeholders = uniqueTags.map(() => "?").join(", ");
    const tagRows = await db
      .prepare(`SELECT id, name FROM tags WHERE name IN (${placeholders})`)
      .bind(...uniqueTags)
      .all<{ id: number; name: string }>();

    if (tagRows.results.length > 0) {
      await db.batch(
        tagRows.results.map((tr) =>
          db
            .prepare("INSERT OR IGNORE INTO moment_tags (moment_id, tag_id) VALUES (?, ?)")
            .bind(momentId, tr.id),
        ),
      );
    }
  }

  if (media.length > 0) {
    await db.batch(
      media.map((m, idx) =>
        db
          .prepare(
            `INSERT INTO moment_media (id, moment_id, type, url, storage_key, width, height, alt, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            m.id || generateId("med_"),
            momentId,
            m.type,
            m.url,
            m.storageKey ?? null,
            m.width ?? null,
            m.height ?? null,
            m.alt ?? "",
            m.sortOrder ?? idx,
          ),
      ),
    );
  }
}

export async function recalcMomentCommentCount(db: D1Database, momentId: string): Promise<number> {
  const row = await db
    .prepare("SELECT COUNT(*) AS cnt FROM comments WHERE moment_id = ? AND status = 'approved'")
    .bind(momentId)
    .first<{ cnt: number }>();
  const cnt = row?.cnt ?? 0;
  await db.prepare("UPDATE moments SET comment_count = ? WHERE id = ?").bind(cnt, momentId).run();
  return cnt;
}
