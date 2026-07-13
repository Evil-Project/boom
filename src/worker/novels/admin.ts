import type { Hono } from "hono";
import type { AdminModerationActionResponse } from "../../shared/types";
import { d1IsoNowSql } from "../constants";
import {
  requireStaff,
  enforceRateLimit,
  rateLimitDefaults,
  parseJson,
  novelModerationSchema,
  validateCsrf,
  createAdminAuditLog,
  createNotification
} from "../index";

type NovelApp = Hono<{ Bindings: Env }>;

export function registerNovelAdminRoutes(app: NovelApp) {
  app.post("/api/admin/novels/:id/moderation", async (context) => {
    const admin = await requireStaff(context);
    if (admin.response) {
      return admin.response;
    }
    const rateLimitError = await enforceRateLimit(context, {
      action: "admin:novel-moderation",
      userId: admin.user.id,
      ...rateLimitDefaults.admin
    });
    if (rateLimitError) {
      return rateLimitError;
    }

    const parsed = await parseJson(context, novelModerationSchema);
    if (!parsed.success) {
      return context.json({ message: "Moderation action is invalid." }, 400);
    }
    const csrfError = await validateCsrf(context);
    if (csrfError) {
      return csrfError;
    }

    const id = context.req.param("id");
    const novel = await admin.db
      .prepare(
        `SELECT id, creator_id, title, is_draft, moderation_hidden_at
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
        is_draft: number | null;
        moderation_hidden_at: string | null;
      }>();
    if (!novel) {
      return context.json({ message: "Novel not found." }, 404);
    }

    if (parsed.data.action === "hide") {
      await admin.db.batch([
        admin.db.prepare(
          `UPDATE novels
           SET moderation_hidden_at = COALESCE(moderation_hidden_at, CURRENT_TIMESTAMP),
               is_draft = 1,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = ?`
        ).bind(id),
        admin.db.prepare("DELETE FROM activity_events WHERE novel_id = ? AND type = 'publish'").bind(id)
      ]);
      await createAdminAuditLog(admin.db, admin.user, {
        action: "novel.hide",
        targetType: "novel",
        targetId: id,
        summary: `Unpublished novel "${novel.title}".`,
        metadata: {
          creatorId: novel.creator_id,
          title: novel.title
        }
      });
      await createNotification(admin.db, {
        userId: novel.creator_id,
        actorUserId: admin.user.id,
        type: "moderation",
        novelId: id,
        message: `Your novel "${novel.title}" was unpublished by moderation.`
      });
      return context.json<AdminModerationActionResponse>({
        action: "hide_novel",
        targetId: id,
        message: "Novel unpublished from public feeds."
      });
    }

    await admin.db.batch([
      admin.db.prepare(
        `UPDATE novels
         SET moderation_hidden_at = NULL,
             is_draft = 0,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`
      ).bind(id),
      admin.db.prepare(
        `INSERT INTO activity_events (id, actor_user_id, type, novel_id, message, created_at)
       SELECT ?, ?, 'publish', ?, ?, ${d1IsoNowSql}
       WHERE NOT EXISTS (
         SELECT 1
         FROM activity_events
         WHERE novel_id = ?
           AND type = 'publish'
       )`
      ).bind(
        `act_${crypto.randomUUID().replaceAll("-", "")}`,
        novel.creator_id,
        id,
        `A novel was restored: "${novel.title}".`,
        id
      )
    ]);
    await createAdminAuditLog(admin.db, admin.user, {
      action: "novel.restore",
      targetType: "novel",
      targetId: id,
      summary: `Restored novel "${novel.title}".`,
      metadata: {
        creatorId: novel.creator_id,
        title: novel.title
      }
    });
    await createNotification(admin.db, {
      userId: novel.creator_id,
      actorUserId: admin.user.id,
      type: "moderation",
      novelId: id,
      message: `Your novel "${novel.title}" was restored by moderation.`
    });
    return context.json<AdminModerationActionResponse>({
      action: "restore_novel",
      targetId: id,
      message: "Novel restored to public feeds."
    });
  });
}
