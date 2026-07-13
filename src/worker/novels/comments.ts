import type { Hono } from "hono";
import type { DeleteNovelCommentResponse, NovelCommentResponse } from "../../shared/types";
import {
  getCurrentUser,
  matureAccessFor,
  getNovelFromD1,
  enforceRateLimit,
  rateLimitDefaults,
  validateCsrf,
  parseJson,
  protectedCommentSchema,
  verifyTurnstile,
  createNotification,
  createActivityEvent,
  createCrossUserStaffAuditIntent
} from "../index";

type NovelApp = Hono<{ Bindings: Env }>;

export function registerNovelCommentRoutes(app: NovelApp) {
  app.post("/api/novels/:id/comments", async (context) => {
    if (!context.env.DB) {
      return context.json({ message: "D1 database is required." }, 503);
    }
    const user = await getCurrentUser(context.env.DB, context.req.raw);
    if (!user) {
      return context.json({ message: "Sign in to comment on novels." }, 401);
    }
    if (!user.emailVerified) {
      return context.json({ message: "Verify your email before commenting." }, 403);
    }
    const rateLimitError = await enforceRateLimit(context, {
      action: "novels:comment",
      userId: user.id,
      ...rateLimitDefaults.comments
    });
    if (rateLimitError) {
      return rateLimitError;
    }
    const csrfError = await validateCsrf(context);
    if (csrfError) {
      return csrfError;
    }
    const parsed = await parseJson(context, protectedCommentSchema);
    if (!parsed.success) {
      return context.json({ message: "Comment is invalid." }, 400);
    }
    const turnstile = await verifyTurnstile(context, parsed.data.turnstileToken, "comment");
    if (!turnstile.ok) {
      return context.json({ message: turnstile.message }, 403);
    }

    const novelId = context.req.param("id");
    const detail = await getNovelFromD1(context.env.DB, novelId, user, matureAccessFor(context, user), false);
    if (!detail) {
      return context.json({ message: "Novel not found." }, 404);
    }
    let parentComment: { id: string; user_id: string | null } | null = null;
    if (parsed.data.parentId) {
      parentComment = await context.env.DB.prepare(
        `SELECT id, user_id
       FROM novel_comments
       WHERE id = ?
         AND novel_id = ?
         AND deleted_at IS NULL
       LIMIT 1`
      )
        .bind(parsed.data.parentId, novelId)
        .first<{ id: string; user_id: string | null }>();
      if (!parentComment) {
        return context.json({ message: "Parent comment not found." }, 404);
      }
    }

    const commentId = `nvc_${crypto.randomUUID().replaceAll("-", "")}`;
    await context.env.DB.prepare(
      `INSERT INTO novel_comments (id, novel_id, user_id, content, parent_comment_id)
     VALUES (?, ?, ?, ?, ?)`
    )
      .bind(commentId, novelId, user.id, parsed.data.body, parsed.data.parentId ?? null)
      .run();
    await createNotification(context.env.DB, {
      userId: detail.novel.creator.id,
      actorUserId: user.id,
      type: "comment",
      novelId: detail.novel.id,
      commentId,
      message: `${user.displayName} commented on "${detail.novel.title}".`
    });
    if (parentComment?.user_id && parentComment.user_id !== detail.novel.creator.id) {
      await createNotification(context.env.DB, {
        userId: parentComment.user_id,
        actorUserId: user.id,
        type: "comment",
        novelId: detail.novel.id,
        commentId,
        message: `${user.displayName} replied to your comment on "${detail.novel.title}".`
      });
    }
    await createActivityEvent(context.env.DB, {
      actorUserId: user.id,
      type: "comment",
      novelId: detail.novel.id,
      commentId,
      message: parsed.data.parentId
        ? `${user.displayName} replied on "${detail.novel.title}".`
        : `${user.displayName} commented on "${detail.novel.title}".`
    });
    const updated = await getNovelFromD1(context.env.DB, novelId, user, matureAccessFor(context, user), false);
    const comment = updated?.comments.find((item) => item.id === commentId);
    if (!updated || !comment) {
      return context.json({ message: "Comment could not be loaded." }, 500);
    }
    return context.json<NovelCommentResponse>(
      {
        comment,
        novel: updated.novel,
        message: parentComment ? "Reply posted." : "Comment posted."
      },
      201
    );
  });

  app.put("/api/novel-comments/:id", async (context) => {
    if (!context.env.DB) {
      return context.json({ message: "D1 database is required." }, 503);
    }
    const user = await getCurrentUser(context.env.DB, context.req.raw);
    if (!user) {
      return context.json({ message: "Sign in to edit comments." }, 401);
    }
    const rateLimitError = await enforceRateLimit(context, {
      action: "novel-comments:update",
      userId: user.id,
      ...rateLimitDefaults.comments
    });
    if (rateLimitError) {
      return rateLimitError;
    }
    const csrfError = await validateCsrf(context);
    if (csrfError) {
      return csrfError;
    }
    const parsed = await parseJson(context, protectedCommentSchema);
    if (!parsed.success) {
      return context.json({ message: "Comment is invalid." }, 400);
    }
    const commentId = context.req.param("id");
    const existing = await context.env.DB.prepare(
      `SELECT novel_comments.id, novel_comments.novel_id, novel_comments.user_id
       FROM novel_comments
       WHERE novel_comments.id = ?
         AND novel_comments.deleted_at IS NULL
       LIMIT 1`
    )
      .bind(commentId)
      .first<{ id: string; novel_id: string; user_id: string }>();
    if (!existing) {
      return context.json({ message: "Comment not found." }, 404);
    }
    if (existing.user_id !== user.id && user.role !== "admin") {
      return context.json({ message: "You can only edit your own comments." }, 403);
    }
    await createCrossUserStaffAuditIntent(context.env.DB, user, existing.user_id, {
      action: "novel_comment.update",
      targetType: "novel_comment",
      targetId: commentId,
      summary: `Update novel comment ${commentId}.`,
      metadata: {
        novelId: existing.novel_id
      }
    });
    await context.env.DB.prepare(
      "UPDATE novel_comments SET content = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    )
      .bind(parsed.data.body, commentId)
      .run();
    const updated = await getNovelFromD1(
      context.env.DB,
      existing.novel_id,
      user,
      matureAccessFor(context, user),
      false
    );
    const comment = updated?.comments.find((item) => item.id === commentId);
    if (!updated || !comment) {
      return context.json({ message: "Comment updated, but could not be loaded." }, 500);
    }
    return context.json<NovelCommentResponse>({
      comment,
      novel: updated.novel,
      message: "Comment updated."
    });
  });

  app.delete("/api/novel-comments/:id", async (context) => {
    if (!context.env.DB) {
      return context.json({ message: "D1 database is required." }, 503);
    }
    const user = await getCurrentUser(context.env.DB, context.req.raw);
    if (!user) {
      return context.json({ message: "Sign in to delete comments." }, 401);
    }
    const rateLimitError = await enforceRateLimit(context, {
      action: "novel-comments:delete",
      userId: user.id,
      ...rateLimitDefaults.comments
    });
    if (rateLimitError) {
      return rateLimitError;
    }
    const csrfError = await validateCsrf(context);
    if (csrfError) {
      return csrfError;
    }
    const commentId = context.req.param("id");
    const existing = await context.env.DB.prepare(
      `SELECT novel_comments.id, novel_comments.novel_id, novel_comments.user_id
       FROM novel_comments
       WHERE novel_comments.id = ?
         AND novel_comments.deleted_at IS NULL
       LIMIT 1`
    )
      .bind(commentId)
      .first<{ id: string; novel_id: string; user_id: string }>();
    if (!existing) {
      return context.json({ message: "Comment not found." }, 404);
    }
    if (existing.user_id !== user.id && user.role !== "admin") {
      return context.json({ message: "You can only delete your own comments." }, 403);
    }
    await createCrossUserStaffAuditIntent(context.env.DB, user, existing.user_id, {
      action: "novel_comment.delete",
      targetType: "novel_comment",
      targetId: commentId,
      summary: `Delete novel comment ${commentId}.`,
      metadata: {
        novelId: existing.novel_id
      }
    });
    await context.env.DB.prepare(
      "UPDATE novel_comments SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    )
      .bind(commentId)
      .run();
    const updated = await getNovelFromD1(
      context.env.DB,
      existing.novel_id,
      user,
      matureAccessFor(context, user),
      false
    );
    if (!updated) {
      return context.json({ message: "Novel not found." }, 404);
    }
    return context.json<DeleteNovelCommentResponse>({
      deleted: true,
      commentId,
      novel: updated.novel,
      message: "Comment deleted."
    });
  });
}
