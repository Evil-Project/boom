import type { Hono } from "hono";
import type { CreatorNovelAnalyticsResponse } from "../../shared/types";
import {
  authUnavailable,
  getCurrentUser,
  enforceRateLimit,
  rateLimitDefaults,
  novelSummarySelectWith,
  novelFromRow,
  withViewerNovelInteractions,
  dailyCountMap,
  lastUtcDateKeys,
  analyticsNovelItemsFromRows
} from "../index";
import type { CreatorNovelAnalyticsRow, DailyAnalyticsRow } from "../index";

type NovelApp = Hono<{ Bindings: Env }>;

export function registerNovelAnalyticsRoutes(app: NovelApp) {
  app.get("/api/analytics/novels", async (context) => {
    if (!context.env.DB) {
      return authUnavailable(context);
    }

    const user = await getCurrentUser(context.env.DB, context.req.raw);
    if (!user) {
      return context.json({ message: "Sign in to view novel analytics." }, 401);
    }

    const rateLimitError = await enforceRateLimit(context, {
      action: "analytics:novels",
      userId: user.id,
      ...rateLimitDefaults.analytics
    });
    if (rateLimitError) {
      return rateLimitError;
    }

    const [
      summaryRow,
      topRows,
      recentRows,
      likeRows,
      bookmarkRows,
      commentRows
    ] = await Promise.all([
      context.env.DB
        .prepare(
          `SELECT
          creators.follower_count AS followers,
          COUNT(novels.id) AS novels,
          COALESCE(SUM(CASE
            WHEN COALESCE(novels.is_draft, 0) = 0 AND novels.deleted_at IS NULL THEN 1
            ELSE 0
          END), 0) AS published_novels,
          COALESCE(SUM(CASE
            WHEN COALESCE(novels.is_draft, 0) <> 0 AND novels.deleted_at IS NULL THEN 1
            ELSE 0
          END), 0) AS draft_novels,
          COALESCE(SUM(CASE
            WHEN (novels.mature = 1 OR COALESCE(novels.mature_rating, 'general') <> 'general')
              AND novels.deleted_at IS NULL THEN 1
            ELSE 0
          END), 0) AS mature_novels,
          COALESCE(SUM(CASE WHEN novels.deleted_at IS NULL THEN novels.view_count ELSE 0 END), 0) AS total_reads,
          COALESCE(SUM(CASE WHEN novels.deleted_at IS NULL THEN novels.like_count ELSE 0 END), 0) AS likes,
          COALESCE(SUM(CASE WHEN novels.deleted_at IS NULL THEN novels.bookmark_count ELSE 0 END), 0) AS bookmarks,
          COALESCE((
            SELECT COUNT(*)
            FROM novel_comments
            JOIN novels AS comment_novels ON comment_novels.id = novel_comments.novel_id
            WHERE comment_novels.creator_id = creators.id
              AND novel_comments.deleted_at IS NULL
              AND comment_novels.deleted_at IS NULL
          ), 0) AS comments,
          COALESCE(SUM(CASE WHEN novels.deleted_at IS NULL THEN novels.word_count ELSE 0 END), 0) AS words
         FROM creators
         LEFT JOIN novels ON novels.creator_id = creators.id
         WHERE creators.id = ?
         GROUP BY creators.id, creators.follower_count`
        )
        .bind(user.id)
        .first<{
          followers: number | null;
          novels: number;
          published_novels: number | null;
          draft_novels: number | null;
          mature_novels: number | null;
          total_reads: number | null;
          likes: number | null;
          bookmarks: number | null;
          comments: number | null;
          words: number | null;
        }>(),
      context.env.DB
        .prepare(
          `${novelSummarySelectWith(", 0 AS views_7d")}
         WHERE novels.creator_id = ?
           AND novels.deleted_at IS NULL
         ORDER BY views_7d DESC,
           COALESCE(novels.view_count, 0) DESC,
           COALESCE(novels.like_count, 0) DESC,
           datetime(novels.created_at) DESC
         LIMIT 8`
        )
        .bind(user.id)
        .all<CreatorNovelAnalyticsRow>(),
      context.env.DB
        .prepare(
          `${novelSummarySelectWith(", 0 AS views_7d")}
         WHERE novels.creator_id = ?
           AND novels.deleted_at IS NULL
         ORDER BY datetime(novels.created_at) DESC
         LIMIT 8`
        )
        .bind(user.id)
        .all<CreatorNovelAnalyticsRow>(),
      context.env.DB
        .prepare(
          `SELECT substr(novel_likes.created_at, 1, 10) AS day, COUNT(*) AS count
         FROM novel_likes
         JOIN novels ON novels.id = novel_likes.novel_id
         WHERE novels.creator_id = ?
           AND date(novel_likes.created_at) >= date('now', '-29 days')
         GROUP BY substr(novel_likes.created_at, 1, 10)`
        )
        .bind(user.id)
        .all<DailyAnalyticsRow>(),
      context.env.DB
        .prepare(
          `SELECT substr(favorite_novels.created_at, 1, 10) AS day, COUNT(*) AS count
         FROM favorite_novels
         JOIN novels ON novels.id = favorite_novels.novel_id
         WHERE novels.creator_id = ?
           AND date(favorite_novels.created_at) >= date('now', '-29 days')
         GROUP BY substr(favorite_novels.created_at, 1, 10)`
        )
        .bind(user.id)
        .all<DailyAnalyticsRow>(),
      context.env.DB
        .prepare(
          `SELECT substr(novel_comments.created_at, 1, 10) AS day, COUNT(*) AS count
         FROM novel_comments
         JOIN novels ON novels.id = novel_comments.novel_id
         WHERE novels.creator_id = ?
           AND novel_comments.deleted_at IS NULL
           AND date(novel_comments.created_at) >= date('now', '-29 days')
         GROUP BY substr(novel_comments.created_at, 1, 10)`
        )
        .bind(user.id)
        .all<DailyAnalyticsRow>()
    ]);

    const likesByDay = dailyCountMap(likeRows.results);
    const bookmarksByDay = dailyCountMap(bookmarkRows.results);
    const commentsByDay = dailyCountMap(commentRows.results);
    const daily = lastUtcDateKeys(30).map((date) => ({
      date,
      views: 0,
      likes: likesByDay.get(date) ?? 0,
      bookmarks: bookmarksByDay.get(date) ?? 0,
      comments: commentsByDay.get(date) ?? 0
    }));
    const [topNovels, recentNovels] = await Promise.all([
      analyticsNovelItemsFromRows(context.env.DB, user, topRows.results),
      analyticsNovelItemsFromRows(context.env.DB, user, recentRows.results)
    ]);

    return context.json<CreatorNovelAnalyticsResponse>({
      summary: {
        novels: summaryRow?.novels ?? 0,
        publishedNovels: summaryRow?.published_novels ?? 0,
        draftNovels: summaryRow?.draft_novels ?? 0,
        matureNovels: summaryRow?.mature_novels ?? 0,
        followers: summaryRow?.followers ?? 0,
        totalReads: summaryRow?.total_reads ?? 0,
        reads7d: 0,
        reads30d: 0,
        likes: summaryRow?.likes ?? 0,
        bookmarks: summaryRow?.bookmarks ?? 0,
        comments: summaryRow?.comments ?? 0,
        words: summaryRow?.words ?? 0
      },
      daily,
      topNovels,
      recentNovels,
      generatedAt: new Date().toISOString()
    });
  });
}
