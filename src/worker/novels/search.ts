import type { Hono } from "hono";
import type { NovelSearchSuggestionsResponse } from "../../shared/types";
import {
  getCurrentUser,
  matureAccessFor,
  escapeSqlLike,
  normalizeTagName,
  novelVisibleWhereSql,
  addNovelMatureAccessWhere,
  profileVisibilitySql,
  profileVisibilityBindValues,
  withViewerCreatorFollowing,
  withViewerNovelInteractions,
  novelFromRow
} from "../index";
import { novelSummarySelect } from "../constants";
import type { NovelRow } from "../index";

type NovelApp = Hono<{ Bindings: Env }>;

export function registerNovelSearchRoutes(app: NovelApp) {
  app.get("/api/novels/search/suggestions", async (context) => {
    const query = (context.req.query("q") ?? "").trim().slice(0, 80);
    const limit = Math.min(
      10,
      Math.max(3, Number.parseInt(context.req.query("limit") ?? "6", 10) || 6)
    );
    const viewer = context.env.DB ? await getCurrentUser(context.env.DB, context.req.raw) : undefined;
    const matureAccess = matureAccessFor(context, viewer);
    if (!context.env.DB || query.length < 2) {
      return context.json<NovelSearchSuggestionsResponse>({
        query,
        tags: [],
        creators: [],
        novels: []
      });
    }

    const db = context.env.DB;
    const loweredQuery = query.toLowerCase();
    const pattern = `%${escapeSqlLike(loweredQuery)}%`;
    const prefixPattern = `${escapeSqlLike(loweredQuery)}%`;
    const normalizedTag = normalizeTagName(query);
    const novelWhere = novelVisibleWhereSql(viewer);
    addNovelMatureAccessWhere(novelWhere.clauses, novelWhere.bindings, matureAccess);
    const novelWhereSql = novelWhere.clauses.join("\n         AND ");
    const tagWhere = novelVisibleWhereSql(viewer);
    addNovelMatureAccessWhere(tagWhere.clauses, tagWhere.bindings, matureAccess);
    const tagWhereSql = tagWhere.clauses.join("\n         AND ");
    const creatorNovelClauses = [
      "creator_novels.creator_id = creators.id",
      "creator_novels.deleted_at IS NULL",
      "COALESCE(creator_novels.is_draft, 0) = 0",
      "COALESCE(creator_novels.visibility, 'public') = 'public'"
    ];
    if (!matureAccess.allowed) {
      creatorNovelClauses.push(
        "creator_novels.mature = 0",
        "COALESCE(creator_novels.mature_rating, 'general') = 'general'"
      );
    }
    const creatorClauses = [
      "creator_user.suspended_at IS NULL",
      profileVisibilitySql("creator_user"),
      `(lower(creators.handle) LIKE ? ESCAPE '\\'
      OR lower(creators.display_name) LIKE ? ESCAPE '\\')`,
      `EXISTS (
      SELECT 1
      FROM novels AS creator_novels
      WHERE ${creatorNovelClauses.join("\n        AND ")}
    )`
    ];
    const creatorBindings: Array<string | number | null> = [
      ...profileVisibilityBindValues(viewer),
      pattern,
      pattern
    ];
    if (viewer) {
      creatorClauses.push(
        `NOT EXISTS (
        SELECT 1
        FROM user_blocks
        WHERE (blocker_user_id = ? AND blocked_user_id = creators.id)
           OR (blocker_user_id = creators.id AND blocked_user_id = ?)
      )`
      );
      creatorBindings.push(viewer.id, viewer.id);
    }

    const [tagRows, creatorRows, novelRows] = await Promise.all([
      db
        .prepare(
          `SELECT novel_tags.tag AS name, COUNT(DISTINCT novels.id) AS count
         FROM novel_tags
         JOIN novels ON novels.id = novel_tags.novel_id
         JOIN creators ON creators.id = novels.creator_id
         JOIN users AS creator_user ON creator_user.id = novels.creator_id
         WHERE ${tagWhereSql}
           AND lower(novel_tags.tag) LIKE ? ESCAPE '\\'
         GROUP BY novel_tags.tag
         ORDER BY
           CASE
             WHEN lower(novel_tags.tag) = ? THEN 0
             WHEN lower(novel_tags.tag) LIKE ? ESCAPE '\\' THEN 1
             ELSE 2
           END,
           count DESC,
           novel_tags.tag
         LIMIT ?`
        )
        .bind(...tagWhere.bindings, pattern, normalizedTag, prefixPattern, limit)
        .all<{ name: string; count: number }>(),
      db
        .prepare(
          `SELECT
          creators.id,
          creators.handle,
          creators.display_name,
          creators.avatar_url,
          creators.bio,
          creators.follower_count,
          creators.following
         FROM creators
         JOIN users AS creator_user ON creator_user.id = creators.id
         WHERE ${creatorClauses.join("\n           AND ")}
         ORDER BY
           CASE
             WHEN lower(creators.handle) = ? THEN 0
             WHEN lower(creators.handle) LIKE ? ESCAPE '\\' THEN 1
             WHEN lower(creators.display_name) LIKE ? ESCAPE '\\' THEN 2
             ELSE 3
           END,
           creators.follower_count DESC,
           creators.handle
         LIMIT ?`
        )
        .bind(...creatorBindings, loweredQuery, prefixPattern, prefixPattern, limit)
        .all<{
          id: string;
          handle: string;
          display_name: string;
          avatar_url: string;
          bio: string;
          follower_count: number;
          following: number;
        }>(),
      db
        .prepare(
          `${novelSummarySelect}
         WHERE ${novelWhereSql}
           AND (
             lower(novels.title) LIKE ? ESCAPE '\\'
             OR lower(novels.description) LIKE ? ESCAPE '\\'
             OR lower(novels.excerpt) LIKE ? ESCAPE '\\'
           )
         ORDER BY
           CASE
             WHEN lower(novels.title) = ? THEN 0
             WHEN lower(novels.title) LIKE ? ESCAPE '\\' THEN 1
             ELSE 2
           END,
           datetime(novels.created_at) DESC,
           novels.id DESC
         LIMIT ?`
        )
        .bind(
          ...novelWhere.bindings,
          pattern,
          pattern,
          pattern,
          loweredQuery,
          prefixPattern,
          limit
        )
        .all<NovelRow>()
    ]);

    const creators = await withViewerCreatorFollowing(
      db,
      viewer?.id,
      creatorRows.results.map((row) => ({
        id: row.id,
        handle: row.handle,
        displayName: row.display_name,
        avatarUrl: row.avatar_url,
        bio: row.bio,
        followerCount: row.follower_count,
        following: Boolean(row.following)
      }))
    );
    const novels = await withViewerNovelInteractions(
      db,
      viewer?.id,
      novelRows.results.map((row) => novelFromRow(row, viewer))
    );

    return context.json<NovelSearchSuggestionsResponse>({
      query,
      tags: tagRows.results.map((row) => ({ name: row.name, count: row.count })),
      creators,
      novels: novels.map((novel) => ({
        id: novel.id,
        title: novel.title,
        coverImageUrl: novel.coverImageUrl,
        coverColor: novel.coverColor,
        creator: {
          username: novel.creator.handle,
          displayName: novel.creator.displayName
        },
        matureRating: novel.matureRating
      }))
    });
  });
}
