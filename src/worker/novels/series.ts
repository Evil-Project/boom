import type { Hono } from "hono";
import type {
  NovelSeriesListResponse,
  NovelSeriesResponse,
  NovelSeriesDetailResponse,
  NovelSeriesItemResponse,
  DeleteNovelSeriesResponse
} from "../../shared/types";
import {
  authUnavailable,
  getCurrentUser,
  matureAccessFor,
  enforceRateLimit,
  rateLimitDefaults,
  validateCsrf,
  parseJson,
  novelSeriesSchema,
  novelSeriesChapterSchema,
  novelSeriesOrderSchema,
  ensureCreatorIdentity,
  getUserNovelSeries,
  getNovelSeriesSummaryById,
  novelSeriesFromRow,
  novelSeriesOwnerFromRow,
  getNovelsForSeries,
  viewerFollowsCreator,
  canViewProfileVisibility,
  asProfileVisibility,
  userBlockedPair,
  getNovelFromD1,
  createCrossUserStaffAuditIntent
} from "../index";

type NovelApp = Hono<{ Bindings: Env }>;

export function registerNovelSeriesRoutes(app: NovelApp) {
  app.get("/api/novel-series", async (context) => {
    if (!context.env.DB) {
      return authUnavailable(context);
    }
    const user = await getCurrentUser(context.env.DB, context.req.raw);
    if (!user) {
      return context.json({ message: "Sign in to view novel series." }, 401);
    }
    return context.json<NovelSeriesListResponse>({
      series: await getUserNovelSeries(context.env.DB, user.id)
    });
  });

  app.post("/api/novel-series", async (context) => {
    if (!context.env.DB) {
      return authUnavailable(context);
    }
    const user = await getCurrentUser(context.env.DB, context.req.raw);
    if (!user) {
      return context.json({ message: "Sign in to create novel series." }, 401);
    }
    const rateLimitError = await enforceRateLimit(context, {
      action: "novel-series:create",
      userId: user.id,
      ...rateLimitDefaults.collections
    });
    if (rateLimitError) {
      return rateLimitError;
    }
    const csrfError = await validateCsrf(context);
    if (csrfError) {
      return csrfError;
    }
    const parsed = await parseJson(context, novelSeriesSchema);
    if (!parsed.success) {
      return context.json({ message: "Series details are invalid." }, 400);
    }
    await ensureCreatorIdentity(context.env.DB, user);
    const id = `nvs_${crypto.randomUUID().replaceAll("-", "")}`;
    await context.env.DB.prepare(
      `INSERT INTO novel_series (id, user_id, title, description, updated_at)
     VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)`
    )
      .bind(id, user.id, parsed.data.title, parsed.data.description)
      .run();
    const series = (await getUserNovelSeries(context.env.DB, user.id)).find((item) => item.id === id);
    if (!series) {
      return context.json({ message: "Series could not be loaded." }, 500);
    }
    return context.json<NovelSeriesResponse>({ series, message: "Novel series created." }, 201);
  });

  app.get("/api/novel-series/:id", async (context) => {
    if (!context.env.DB) {
      return authUnavailable(context);
    }
    const seriesId = context.req.param("id");
    const viewer = await getCurrentUser(context.env.DB, context.req.raw);
    const row = await getNovelSeriesSummaryById(context.env.DB, seriesId);
    if (!row) {
      return context.json({ message: "Series not found." }, 404);
    }
    const canManage = viewer?.id === row.user_id || viewer?.role === "admin";
    if (!canManage) {
      if (row.user_suspended_at) {
        return context.json({ message: "Series not found." }, 404);
      }
      if (
        !canViewProfileVisibility(
          asProfileVisibility(row.user_profile_visibility),
          row.user_id,
          viewer
        )
      ) {
        return context.json({ message: viewer ? "Series not found." : "Sign in to view this series." }, viewer ? 404 : 401);
      }
      if (viewer && (await userBlockedPair(context.env.DB, viewer.id, row.user_id))) {
        return context.json({ message: "Series not found." }, 404);
      }
    }
    const matureAccess = matureAccessFor(context, viewer);
    const [novels, following] = await Promise.all([
      getNovelsForSeries(context.env.DB, seriesId, row.user_id, viewer, matureAccess),
      viewerFollowsCreator(context.env.DB, viewer?.id, row.user_id)
    ]);
    const series = novelSeriesFromRow(row);
    return context.json<NovelSeriesDetailResponse>({
      series: canManage
        ? series
        : { ...series, novelCount: novels.length, novelIds: novels.map((novel) => novel.id) },
      owner: { ...novelSeriesOwnerFromRow(row), following },
      novels,
      canManage,
      matureAccess
    });
  });

  app.put("/api/novel-series/:id", async (context) => {
    if (!context.env.DB) {
      return authUnavailable(context);
    }
    const user = await getCurrentUser(context.env.DB, context.req.raw);
    if (!user) {
      return context.json({ message: "Sign in to update novel series." }, 401);
    }
    const rateLimitError = await enforceRateLimit(context, {
      action: "novel-series:update",
      userId: user.id,
      ...rateLimitDefaults.collections
    });
    if (rateLimitError) {
      return rateLimitError;
    }
    const csrfError = await validateCsrf(context);
    if (csrfError) {
      return csrfError;
    }
    const parsed = await parseJson(context, novelSeriesSchema);
    if (!parsed.success) {
      return context.json({ message: "Series details are invalid." }, 400);
    }
    const seriesId = context.req.param("id");
    const row = await getNovelSeriesSummaryById(context.env.DB, seriesId);
    if (!row) {
      return context.json({ message: "Series not found." }, 404);
    }
    if (row.user_id !== user.id && user.role !== "admin") {
      return context.json({ message: "You can only update your own novel series." }, 403);
    }
    await createCrossUserStaffAuditIntent(context.env.DB, user, row.user_id, {
      action: "novel_series.update",
      targetType: "novel_series",
      targetId: seriesId,
      summary: `Update novel series "${parsed.data.title}".`,
      metadata: {
        title: parsed.data.title,
        previousTitle: row.title,
        changedFields: [
          ...(row.title !== parsed.data.title ? ["title"] : []),
          ...(row.description !== parsed.data.description ? ["description"] : [])
        ]
      }
    });
    await context.env.DB.prepare(
      `UPDATE novel_series
     SET title = ?,
         description = ?,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`
    )
      .bind(parsed.data.title, parsed.data.description, seriesId)
      .run();
    const updated = await getNovelSeriesSummaryById(context.env.DB, seriesId);
    if (!updated) {
      return context.json({ message: "Series could not be loaded." }, 500);
    }
    return context.json<NovelSeriesResponse>({
      series: novelSeriesFromRow(updated),
      message: "Novel series updated."
    });
  });

  app.delete("/api/novel-series/:id", async (context) => {
    if (!context.env.DB) {
      return authUnavailable(context);
    }
    const user = await getCurrentUser(context.env.DB, context.req.raw);
    if (!user) {
      return context.json({ message: "Sign in to delete novel series." }, 401);
    }
    const rateLimitError = await enforceRateLimit(context, {
      action: "novel-series:delete",
      userId: user.id,
      ...rateLimitDefaults.collections
    });
    if (rateLimitError) {
      return rateLimitError;
    }
    const csrfError = await validateCsrf(context);
    if (csrfError) {
      return csrfError;
    }
    const seriesId = context.req.param("id");
    const row = await getNovelSeriesSummaryById(context.env.DB, seriesId);
    if (!row) {
      return context.json({ message: "Series not found." }, 404);
    }
    if (row.user_id !== user.id && user.role !== "admin") {
      return context.json({ message: "You can only delete your own novel series." }, 403);
    }
    await createCrossUserStaffAuditIntent(context.env.DB, user, row.user_id, {
      action: "novel_series.delete",
      targetType: "novel_series",
      targetId: seriesId,
      summary: `Delete novel series "${row.title}".`,
      metadata: {
        title: row.title,
        novelCount: row.novel_count
      }
    });
    await context.env.DB.batch([
      context.env.DB.prepare(
        "UPDATE novel_series SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
      ).bind(seriesId),
      context.env.DB.prepare(
        "UPDATE novels SET series_id = NULL, chapter_number = NULL, updated_at = CURRENT_TIMESTAMP WHERE series_id = ?"
      ).bind(seriesId)
    ]);
    return context.json<DeleteNovelSeriesResponse>({
      deleted: true,
      seriesId,
      message: "Novel series deleted."
    });
  });

  app.post("/api/novel-series/:id/novels", async (context) => {
    if (!context.env.DB) {
      return authUnavailable(context);
    }
    const user = await getCurrentUser(context.env.DB, context.req.raw);
    if (!user) {
      return context.json({ message: "Sign in to update novel series." }, 401);
    }
    const rateLimitError = await enforceRateLimit(context, {
      action: "novel-series:chapters",
      userId: user.id,
      ...rateLimitDefaults.collections
    });
    if (rateLimitError) {
      return rateLimitError;
    }
    const csrfError = await validateCsrf(context);
    if (csrfError) {
      return csrfError;
    }
    const parsed = await parseJson(context, novelSeriesChapterSchema);
    if (!parsed.success) {
      return context.json({ message: "Chapter details are invalid." }, 400);
    }
    const seriesId = context.req.param("id");
    const row = await getNovelSeriesSummaryById(context.env.DB, seriesId);
    if (!row) {
      return context.json({ message: "Series not found." }, 404);
    }
    if (row.user_id !== user.id && user.role !== "admin") {
      return context.json({ message: "You can only update your own novel series." }, 403);
    }
    const novel = await context.env.DB.prepare(
      "SELECT id, creator_id, series_id, chapter_number FROM novels WHERE id = ? AND deleted_at IS NULL LIMIT 1"
    )
      .bind(parsed.data.novelId)
      .first<{
        id: string;
        creator_id: string;
        series_id: string | null;
        chapter_number: number | null;
      }>();
    if (!novel || novel.creator_id !== row.user_id) {
      return context.json({ message: "Choose a novel owned by this series author." }, 404);
    }
    const added = novel.series_id !== seriesId;
    let chapterNumber: number | null = null;
    if (added) {
      chapterNumber =
        parsed.data.chapterNumber ??
        ((await context.env.DB.prepare(
          "SELECT COALESCE(MAX(chapter_number), 0) + 1 AS next_chapter FROM novels WHERE series_id = ? AND deleted_at IS NULL"
        )
          .bind(seriesId)
          .first<{ next_chapter: number }>())?.next_chapter ?? 1);
    }
    await createCrossUserStaffAuditIntent(context.env.DB, user, row.user_id, {
      action: added ? "novel_series.novel_add" : "novel_series.novel_remove",
      targetType: "novel_series",
      targetId: seriesId,
      summary: `${added ? "Add a novel to" : "Remove a novel from"} series "${row.title}".`,
      metadata: {
        title: row.title,
        novelId: novel.id,
        added,
        previousSeriesId: novel.series_id,
        previousChapterNumber: novel.chapter_number,
        chapterNumber
      }
    });
    if (added) {
      await context.env.DB.prepare(
        "UPDATE novels SET series_id = ?, chapter_number = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
      )
        .bind(seriesId, chapterNumber, novel.id)
        .run();
    } else {
      await context.env.DB.prepare(
        "UPDATE novels SET series_id = NULL, chapter_number = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
      )
        .bind(novel.id)
        .run();
    }
    await context.env.DB.prepare("UPDATE novel_series SET updated_at = CURRENT_TIMESTAMP WHERE id = ?")
      .bind(seriesId)
      .run();
    const [updatedSeriesRow, updatedNovel] = await Promise.all([
      getNovelSeriesSummaryById(context.env.DB, seriesId),
      getNovelFromD1(context.env.DB, novel.id, user, matureAccessFor(context, user), false)
    ]);
    if (!updatedSeriesRow || !updatedNovel) {
      return context.json({ message: "Series could not be loaded." }, 500);
    }
    return context.json<NovelSeriesItemResponse>({
      series: novelSeriesFromRow(updatedSeriesRow),
      novel: updatedNovel.novel,
      added,
      message: added ? "Novel added as a chapter." : "Novel removed from series."
    });
  });

  app.put("/api/novel-series/:id/novels/order", async (context) => {
    const db = context.env.DB;
    if (!db) {
      return authUnavailable(context);
    }
    const user = await getCurrentUser(db, context.req.raw);
    if (!user) {
      return context.json({ message: "Sign in to reorder chapters." }, 401);
    }
    const rateLimitError = await enforceRateLimit(context, {
      action: "novel-series:chapter-order",
      userId: user.id,
      ...rateLimitDefaults.collections
    });
    if (rateLimitError) {
      return rateLimitError;
    }
    const csrfError = await validateCsrf(context);
    if (csrfError) {
      return csrfError;
    }
    const parsed = await parseJson(context, novelSeriesOrderSchema);
    if (!parsed.success || new Set(parsed.data.novelIds).size !== parsed.data.novelIds.length) {
      return context.json({ message: "Chapter order is invalid." }, 400);
    }
    const seriesId = context.req.param("id");
    const row = await getNovelSeriesSummaryById(db, seriesId);
    if (!row) {
      return context.json({ message: "Series not found." }, 404);
    }
    if (row.user_id !== user.id && user.role !== "admin") {
      return context.json({ message: "You can only reorder your own novel series." }, 403);
    }
    const currentRows = await db.prepare(
      "SELECT id FROM novels WHERE series_id = ? AND creator_id = ? AND deleted_at IS NULL"
    )
      .bind(seriesId, row.user_id)
      .all<{ id: string }>();
    const currentIds = new Set(currentRows.results.map((item) => item.id));
    if (
      currentIds.size !== parsed.data.novelIds.length ||
      !parsed.data.novelIds.every((novelId) => currentIds.has(novelId))
    ) {
      return context.json({ message: "Include every chapter exactly once." }, 400);
    }
    await createCrossUserStaffAuditIntent(db, user, row.user_id, {
      action: "novel_series.reorder",
      targetType: "novel_series",
      targetId: seriesId,
      summary: `Reorder novel series "${row.title}".`,
      metadata: {
        title: row.title,
        novelCount: parsed.data.novelIds.length,
        firstNovelId: parsed.data.novelIds[0] ?? null
      }
    });
    await db.batch([
      ...parsed.data.novelIds.map((novelId, index) =>
        db.prepare(
          "UPDATE novels SET chapter_number = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND series_id = ?"
        ).bind(index + 1, novelId, seriesId)
      ),
      db.prepare("UPDATE novel_series SET updated_at = CURRENT_TIMESTAMP WHERE id = ?").bind(seriesId)
    ]);
    const updated = await getNovelSeriesSummaryById(db, seriesId);
    if (!updated) {
      return context.json({ message: "Series could not be loaded." }, 500);
    }
    return context.json<NovelSeriesResponse>({
      series: novelSeriesFromRow(updated),
      message: "Chapter order updated."
    });
  });
}
