import type { Hono } from "hono";
import type { NovelResponse, NovelMutationResponse, DeleteNovelResponse } from "../../shared/types";
import {
  getCurrentUser,
  matureAccessFor,
  getNovelFromD1,
  getD1Novels,
  isMissingTableError,
  filterNovels,
  fallbackNovels,
  enforceRateLimit,
  rateLimitDefaults,
  validateCsrf,
  parseJson,
  novelUpdateSchema,
  asMatureRating,
  estimateWordCount,
  excerptFromBody,
  canonicalizeArtworkTags,
  parseTagInput,
  parseTags,
  asNovelVisibility,
  extractNovelToc,
  replaceNovelTags,
  syncNovelPublishActivity,
  createCrossUserStaffAuditIntent
} from "../index";

type NovelApp = Hono<{ Bindings: Env }>;

export function registerNovelDetailRoutes(app: NovelApp) {
  app.get("/api/novels/:id", async (context) => {
    const id = context.req.param("id");
    const viewer = context.env.DB ? await getCurrentUser(context.env.DB, context.req.raw) : undefined;
    const matureAccess = matureAccessFor(context, viewer);

    if (context.env.DB) {
      try {
        const detail = await getNovelFromD1(context.env.DB, id, viewer, matureAccess);
        if (detail) {
          const novel = detail.novel;
          const relatedNovels = (await getD1Novels(
            context.env.DB,
            viewer,
            matureAccess,
            "",
            novel.tags[0] ?? "",
            matureAccess.allowed ? "all" : "general",
            6
          )).filter((item) => item.id !== novel.id);
          return context.json<NovelResponse>({
            novel,
            comments: detail.comments,
            relatedNovels,
            source: "d1",
            matureAccess
          });
        }
      } catch (error) {
        if (!isMissingTableError(error, ["novels"])) {
          console.warn("Unable to read novel from D1", error);
        }
      }
    }

    const novel = fallbackNovels.find((item) => item.id === id);
    if (!novel || (novel.mature && !matureAccess.allowed)) {
      return context.json({ message: "Work not found" }, 404);
    }
    const relatedNovels = filterNovels(
      fallbackNovels.filter((item) => item.id !== novel.id),
      matureAccess,
      "",
      novel.tags[0] ?? "",
      matureAccess.allowed ? "all" : "general"
    ).slice(0, 6);
    return context.json<NovelResponse>({
      novel,
      comments: [],
      relatedNovels,
      source: "fallback",
      matureAccess
    });
  });

  app.put("/api/novels/:id", async (context) => {
    if (!context.env.DB) {
      return context.json({ message: "D1 database is required." }, 503);
    }
    const user = await getCurrentUser(context.env.DB, context.req.raw);
    if (!user) {
      return context.json({ message: "Sign in to update novels." }, 401);
    }
    if (!user.emailVerified && user.role !== "admin") {
      return context.json({ message: "Verify your email before updating novels." }, 403);
    }
    const rateLimitError = await enforceRateLimit(context, {
      action: "novels:update",
      userId: user.id,
      ...rateLimitDefaults.uploads
    });
    if (rateLimitError) {
      return rateLimitError;
    }
    const csrfError = await validateCsrf(context);
    if (csrfError) {
      return csrfError;
    }
    const parsed = await parseJson(context, novelUpdateSchema);
    if (!parsed.success) {
      return context.json({ message: "Novel details are invalid." }, 400);
    }
    const id = context.req.param("id");
    const existing = await context.env.DB.prepare(
      `SELECT id, creator_id, title, description, excerpt, body, cover_image_url, cover_color,
            tags_json, mature_rating, visibility, is_draft, series_id, chapter_number, content_format
     FROM novels
     WHERE id = ?
       AND deleted_at IS NULL
     LIMIT 1`
    )
      .bind(id)
      .first<{
        id: string;
        creator_id: string;
        title: string;
        description: string | null;
        excerpt: string | null;
        body: string;
        cover_image_url: string | null;
        cover_color: string | null;
        tags_json: string;
        mature_rating: string | null;
        visibility: string | null;
        is_draft: number | null;
        series_id: string | null;
        chapter_number: number | null;
        content_format: string | null;
      }>();
    if (!existing) {
      return context.json({ message: "Novel not found." }, 404);
    }
    if (existing.creator_id !== user.id && user.role !== "admin") {
      return context.json({ message: "You can only update your own novels." }, 403);
    }

    const matureRating = parsed.data.matureRating ?? asMatureRating(existing.mature_rating);
    if (matureRating !== "general" && !matureAccessFor(context, user).allowed) {
      return context.json({ message: "Verify your age before publishing mature novels." }, 403);
    }
    const body = parsed.data.content?.trim() ?? existing.body;
    const contentFormat = parsed.data.contentFormat ?? (existing.content_format === "plain" ? "plain" : "markdown");
    const wordCount = estimateWordCount(body);
    const readMinutes = Math.max(1, Math.ceil(wordCount / 220));
    const description =
      parsed.data.description !== undefined
        ? parsed.data.description
        : existing.description ?? existing.excerpt ?? excerptFromBody(body);
    const excerpt = excerptFromBody(description || body);
    const tags =
      parsed.data.tags !== undefined
        ? await canonicalizeArtworkTags(context.env.DB, parseTagInput(parsed.data.tags))
        : parseTags(existing.tags_json);
    const visibility = parsed.data.visibility ?? asNovelVisibility(existing.visibility);
    const isDraft =
      parsed.data.isDraft !== undefined
        ? parsed.data.isDraft
        : Boolean(existing.is_draft);
    const seriesId = parsed.data.seriesId !== undefined ? parsed.data.seriesId : existing.series_id;
    const chapterNumber =
      parsed.data.chapterNumber !== undefined ? parsed.data.chapterNumber : existing.chapter_number;
    const toc = extractNovelToc(body, contentFormat);
    if (seriesId) {
      const series = await context.env.DB.prepare(
        "SELECT id FROM novel_series WHERE id = ? AND user_id = ? AND deleted_at IS NULL LIMIT 1"
      )
        .bind(seriesId, existing.creator_id)
        .first<{ id: string }>();
      if (!series) {
        return context.json({ message: "Choose a series owned by this novel author." }, 400);
      }
    }

    await createCrossUserStaffAuditIntent(context.env.DB, user, existing.creator_id, {
      action: "novel.update",
      targetType: "novel",
      targetId: id,
      summary: `Update novel "${parsed.data.title ?? existing.title}".`,
      metadata: {
        title: parsed.data.title ?? existing.title,
        changedFields: [
          ...(parsed.data.title !== undefined && parsed.data.title !== existing.title ? ["title"] : []),
          ...(parsed.data.description !== undefined && parsed.data.description !== existing.description
            ? ["description"]
            : []),
          ...(parsed.data.content !== undefined && body !== existing.body ? ["content"] : []),
          ...(parsed.data.coverImageUrl !== undefined &&
          (parsed.data.coverImageUrl || null) !== existing.cover_image_url
            ? ["coverImageUrl"]
            : []),
          ...(parsed.data.coverColor !== undefined && parsed.data.coverColor !== existing.cover_color
            ? ["coverColor"]
            : []),
          ...(parsed.data.tags !== undefined ? ["tags"] : []),
          ...(parsed.data.matureRating !== undefined &&
          parsed.data.matureRating !== asMatureRating(existing.mature_rating)
            ? ["matureRating"]
            : []),
          ...(parsed.data.visibility !== undefined &&
          parsed.data.visibility !== asNovelVisibility(existing.visibility)
            ? ["visibility"]
            : []),
          ...(parsed.data.isDraft !== undefined && parsed.data.isDraft !== Boolean(existing.is_draft)
            ? ["isDraft"]
            : []),
          ...(parsed.data.seriesId !== undefined &&
          parsed.data.seriesId !== existing.series_id
            ? ["seriesId"]
            : []),
          ...(parsed.data.chapterNumber !== undefined &&
          parsed.data.chapterNumber !== existing.chapter_number
            ? ["chapterNumber"]
            : []),
          ...(parsed.data.contentFormat !== undefined &&
          parsed.data.contentFormat !== existing.content_format
            ? ["contentFormat"]
            : [])
        ],
        previousVisibility: asNovelVisibility(existing.visibility),
        visibility,
        previousIsDraft: Boolean(existing.is_draft),
        isDraft: isDraft || visibility === "private",
        previousMatureRating: asMatureRating(existing.mature_rating),
        matureRating,
        previousSeriesId: existing.series_id,
        seriesId: seriesId ?? null,
        previousChapterNumber: existing.chapter_number,
        chapterNumber: chapterNumber ?? null
      }
    });
    await context.env.DB.prepare(
      `UPDATE novels
     SET title = ?,
         description = ?,
         excerpt = ?,
         body = ?,
         cover_image_url = ?,
         cover_color = ?,
         tags_json = ?,
         word_count = ?,
         read_minutes = ?,
         mature = ?,
         mature_rating = ?,
         visibility = ?,
         is_draft = ?,
         series_id = ?,
         chapter_number = ?,
         content_format = ?,
         toc_json = ?,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`
    )
      .bind(
        parsed.data.title ?? existing.title,
        description,
        excerpt,
        body,
        parsed.data.coverImageUrl !== undefined ? parsed.data.coverImageUrl || null : existing.cover_image_url,
        parsed.data.coverColor ?? existing.cover_color ?? "#fa9ebc",
        JSON.stringify(tags),
        wordCount,
        readMinutes,
        matureRating === "general" ? 0 : 1,
        matureRating,
        visibility,
        isDraft || visibility === "private" ? 1 : 0,
        seriesId ?? null,
        chapterNumber ?? null,
        contentFormat,
        JSON.stringify(toc),
        id
      )
      .run();
    if (parsed.data.tags !== undefined) {
      await replaceNovelTags(context.env.DB, id, tags);
    }
    await syncNovelPublishActivity(context.env.DB, {
      id,
      creatorId: existing.creator_id,
      creatorDisplayName: user.displayName,
      title: parsed.data.title ?? existing.title,
      isDraft: isDraft || visibility === "private",
      visibility
    });

    const detail = await getNovelFromD1(context.env.DB, id, user, matureAccessFor(context, user), false);
    if (!detail) {
      return context.json({ message: "Novel updated, but could not be loaded." }, 500);
    }
    return context.json<NovelMutationResponse>({
      novel: detail.novel,
      message: detail.novel.isDraft ? "Draft updated." : "Novel updated."
    });
  });

  app.delete("/api/novels/:id", async (context) => {
    if (!context.env.DB) {
      return context.json({ message: "D1 database is required." }, 503);
    }
    const user = await getCurrentUser(context.env.DB, context.req.raw);
    if (!user) {
      return context.json({ message: "Sign in to delete novels." }, 401);
    }
    const rateLimitError = await enforceRateLimit(context, {
      action: "novels:delete",
      userId: user.id,
      ...rateLimitDefaults.social
    });
    if (rateLimitError) {
      return rateLimitError;
    }
    const csrfError = await validateCsrf(context);
    if (csrfError) {
      return csrfError;
    }
    const id = context.req.param("id");
    const novel = await context.env.DB.prepare(
      "SELECT id, creator_id FROM novels WHERE id = ? AND deleted_at IS NULL LIMIT 1"
    )
      .bind(id)
      .first<{ id: string; creator_id: string }>();
    if (!novel) {
      return context.json({ message: "Novel not found." }, 404);
    }
    if (novel.creator_id !== user.id && user.role !== "admin") {
      return context.json({ message: "You can only delete your own novels." }, 403);
    }
    await createCrossUserStaffAuditIntent(context.env.DB, user, novel.creator_id, {
      action: "novel.delete",
      targetType: "novel",
      targetId: id,
      summary: `Delete novel ${id}.`
    });
    await context.env.DB.batch([
      context.env.DB.prepare(
        "UPDATE novels SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
      ).bind(id),
      context.env.DB.prepare("DELETE FROM activity_events WHERE novel_id = ?").bind(id)
    ]);
    return context.json<DeleteNovelResponse>({
      deleted: true,
      novelId: id,
      message: "Novel deleted."
    });
  });
}
