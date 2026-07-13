import type { Hono } from "hono";
import type { NovelInteractionResponse } from "../../shared/types";
import {
  getCurrentUser,
  matureAccessFor,
  getNovelFromD1,
  enforceRateLimit,
  rateLimitDefaults,
  validateCsrf,
  createNotification,
  createActivityEvent
} from "../index";

type NovelApp = Hono<{ Bindings: Env }>;

export function registerNovelInteractionRoutes(app: NovelApp) {
  app.post("/api/novels/:id/like", async (context) => {
    if (!context.env.DB) {
      return context.json({ message: "D1 database is required." }, 503);
    }
    const user = await getCurrentUser(context.env.DB, context.req.raw);
    if (!user) {
      return context.json({ message: "Sign in to like novels." }, 401);
    }
    if (!user.emailVerified) {
      return context.json({ message: "Verify your email before liking novels." }, 403);
    }
    const rateLimitError = await enforceRateLimit(context, {
      action: "novels:like",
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
    const existing = await context.env.DB.prepare(
      "SELECT novel_id FROM novel_likes WHERE user_id = ? AND novel_id = ? LIMIT 1"
    )
      .bind(user.id, id)
      .first<{ novel_id: string }>();
    const detail = existing
      ? undefined
      : await getNovelFromD1(context.env.DB, id, user, matureAccessFor(context, user), false);
    if (!existing && !detail) {
      return context.json({ message: "Novel not found." }, 404);
    }

    let likeAdded = false;
    if (existing) {
      await context.env.DB.batch([
        context.env.DB.prepare("DELETE FROM novel_likes WHERE user_id = ? AND novel_id = ?").bind(user.id, id),
        context.env.DB
          .prepare(
            `UPDATE novels
             SET like_count = (
               SELECT COUNT(*)
               FROM novel_likes
               WHERE novel_id = ?
             )
             WHERE id = ?`
          )
          .bind(id, id)
      ]);
    } else {
      const [likeResult] = await context.env.DB.batch([
        context.env.DB
          .prepare("INSERT OR IGNORE INTO novel_likes (user_id, novel_id) VALUES (?, ?)")
          .bind(user.id, id),
        context.env.DB
          .prepare(
            `UPDATE novels
             SET like_count = (
               SELECT COUNT(*)
               FROM novel_likes
               WHERE novel_id = ?
             )
             WHERE id = ?`
          )
          .bind(id, id)
      ]);
      likeAdded = (likeResult.meta.changes ?? 0) > 0;
    }
    const updated = await getNovelFromD1(context.env.DB, id, user, matureAccessFor(context, user), false);
    if (!updated) {
      if (existing) {
        return context.json<NovelInteractionResponse>({
          novelAvailable: false,
          novelId: id,
          message: "Like removed."
        });
      }
      if (likeAdded) {
        await context.env.DB.batch([
          context.env.DB.prepare("DELETE FROM novel_likes WHERE user_id = ? AND novel_id = ?").bind(user.id, id),
          context.env.DB
            .prepare(
              `UPDATE novels
               SET like_count = (
                 SELECT COUNT(*)
                 FROM novel_likes
                 WHERE novel_id = ?
               )
               WHERE id = ?`
            )
            .bind(id, id)
        ]);
      }
      return context.json({ message: "Novel not found." }, 404);
    }
    if (likeAdded && detail) {
      await createNotification(context.env.DB, {
        userId: detail.novel.creator.id,
        actorUserId: user.id,
        type: "like",
        novelId: detail.novel.id,
        message: `${user.displayName} liked "${detail.novel.title}".`
      });
      await createActivityEvent(context.env.DB, {
        actorUserId: user.id,
        type: "like",
        novelId: detail.novel.id,
        message: `${user.displayName} liked "${detail.novel.title}".`
      });
    }

    return context.json<NovelInteractionResponse>({
      novelAvailable: true,
      novel: updated.novel,
      message: existing ? "Like removed." : "Novel liked."
    });
  });

  app.post("/api/novels/:id/bookmark", async (context) => {
    if (!context.env.DB) {
      return context.json({ message: "D1 database is required." }, 503);
    }
    const user = await getCurrentUser(context.env.DB, context.req.raw);
    if (!user) {
      return context.json({ message: "Sign in to bookmark novels." }, 401);
    }
    const rateLimitError = await enforceRateLimit(context, {
      action: "novels:bookmark",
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
    const existing = await context.env.DB.prepare(
      "SELECT novel_id FROM favorite_novels WHERE user_id = ? AND novel_id = ? LIMIT 1"
    )
      .bind(user.id, id)
      .first<{ novel_id: string }>();
    const detail = existing
      ? undefined
      : await getNovelFromD1(context.env.DB, id, user, matureAccessFor(context, user), false);
    if (!existing && !detail) {
      return context.json({ message: "Novel not found." }, 404);
    }

    let bookmarkAdded = false;
    if (existing) {
      await context.env.DB.batch([
        context.env.DB.prepare("DELETE FROM favorite_novels WHERE user_id = ? AND novel_id = ?").bind(user.id, id),
        context.env.DB
          .prepare(
            `UPDATE novels
             SET bookmark_count = (
               SELECT COUNT(*)
               FROM favorite_novels
               WHERE novel_id = ?
             )
             WHERE id = ?`
          )
          .bind(id, id)
      ]);
    } else {
      const [bookmarkResult] = await context.env.DB.batch([
        context.env.DB
          .prepare(
            "INSERT OR IGNORE INTO favorite_novels (user_id, novel_id, visibility) VALUES (?, ?, ?)"
          )
          .bind(user.id, id, user.bookmarkDefaultVisibility),
        context.env.DB
          .prepare(
            `UPDATE novels
             SET bookmark_count = (
               SELECT COUNT(*)
               FROM favorite_novels
               WHERE novel_id = ?
             )
             WHERE id = ?`
          )
          .bind(id, id)
      ]);
      bookmarkAdded = (bookmarkResult.meta.changes ?? 0) > 0;
    }

    const updated = await getNovelFromD1(context.env.DB, id, user, matureAccessFor(context, user), false);
    if (!updated) {
      if (existing) {
        return context.json<NovelInteractionResponse>({
          novelAvailable: false,
          novelId: id,
          message: "Bookmark removed."
        });
      }
      if (bookmarkAdded) {
        await context.env.DB.batch([
          context.env.DB.prepare("DELETE FROM favorite_novels WHERE user_id = ? AND novel_id = ?").bind(user.id, id),
          context.env.DB
            .prepare(
              `UPDATE novels
               SET bookmark_count = (
                 SELECT COUNT(*)
                 FROM favorite_novels
                 WHERE novel_id = ?
               )
               WHERE id = ?`
            )
            .bind(id, id)
        ]);
      }
      return context.json({ message: "Novel not found." }, 404);
    }
    return context.json<NovelInteractionResponse>({
      novelAvailable: true,
      novel: updated.novel,
      message: existing ? "Bookmark removed." : "Novel bookmarked."
    });
  });
}
