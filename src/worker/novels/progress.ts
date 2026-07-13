import { Hono } from "hono";
import { z } from "zod";
import type { ReadingProgressResponse, ReadingProgressUpdateResponse } from "../../shared/types";
import {
  authUnavailable,
  enforceRateLimit,
  getCurrentUser,
  matureAccessFor,
  getReadingProgressList,
  validateCsrf,
  parseJson,
  getNovelFromD1,
  readingProgressFromRow
} from "../index";
import type { ReadingProgressRow } from "../index";

type NovelApp = Hono<{ Bindings: Env }>;
const readingProgressRateLimit = { limit: 1_200, windowSeconds: 60 * 60 } as const;

export function registerNovelProgressRoutes(app: NovelApp) {
  app.get("/api/novels/reading-progress", async (context) => {
    if (!context.env.DB) {
      return authUnavailable(context);
    }
    const user = await getCurrentUser(context.env.DB, context.req.raw);
    if (!user) {
      return context.json({ message: "Sign in to resume reading." }, 401);
    }
    const limit = Math.min(
      20,
      Math.max(3, Number.parseInt(context.req.query("limit") ?? "6", 10) || 6)
    );
    const matureAccess = matureAccessFor(context, user);
    return context.json<ReadingProgressResponse>({
      progress: await getReadingProgressList(context.env.DB, user, matureAccess, limit),
      matureAccess
    });
  });

  app.put("/api/novels/:id/progress", async (context) => {
    if (!context.env.DB) {
      return authUnavailable(context);
    }
    const user = await getCurrentUser(context.env.DB, context.req.raw);
    if (!user) {
      return context.json({ message: "Sign in to save reading progress." }, 401);
    }
    const rateLimitError = await enforceRateLimit(context, {
      action: "novels:progress",
      userId: user.id,
      ...readingProgressRateLimit
    });
    if (rateLimitError) {
      return rateLimitError;
    }
    const csrfError = await validateCsrf(context);
    if (csrfError) {
      return csrfError;
    }
    const parsed = await parseJson(
      context,
      z.object({
        lastPosition: z.number().int().min(0).max(500000).optional(),
        scrollPercent: z.number().min(0).max(100).optional()
      })
    );
    if (!parsed.success) {
      return context.json({ message: "Reading progress is invalid." }, 400);
    }
    const id = context.req.param("id");
    const matureAccess = matureAccessFor(context, user);
    const detail = await getNovelFromD1(context.env.DB, id, user, matureAccess, false);
    if (!detail) {
      return context.json({ message: "Novel not found." }, 404);
    }
    const lastPosition = Math.max(0, Math.floor(parsed.data.lastPosition ?? 0));
    const scrollPercent = Math.max(0, Math.min(100, parsed.data.scrollPercent ?? 0));
    await context.env.DB.prepare(
      `INSERT INTO reading_progress (user_id, novel_id, last_position, scroll_percent, updated_at)
     VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(user_id, novel_id) DO UPDATE SET
       last_position = excluded.last_position,
       scroll_percent = excluded.scroll_percent,
       updated_at = CURRENT_TIMESTAMP`
    )
      .bind(user.id, id, lastPosition, scrollPercent)
      .run();
    const row = await context.env.DB.prepare(
      `SELECT novel_id, last_position, scroll_percent, updated_at
     FROM reading_progress
     WHERE user_id = ? AND novel_id = ?
     LIMIT 1`
    )
      .bind(user.id, id)
      .first<ReadingProgressRow>();
    if (!row) {
      return context.json({ message: "Reading progress could not be saved." }, 500);
    }
    return context.json<ReadingProgressUpdateResponse>({
      progress: readingProgressFromRow(row, detail.novel),
      message: "Reading progress saved."
    });
  });
}
