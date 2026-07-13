import type { Hono } from "hono";
import type { NovelExportFormat, ReportResponse } from "../../shared/types";
import {
  novelExportFormatSchema,
  getCurrentUser,
  matureAccessFor,
  getNovelFromD1,
  novelExportBody,
  sanitizeExportFilename,
  escapeHeader,
  enforceRateLimit,
  rateLimitDefaults,
  validateCsrf,
  parseJson,
  protectedReportSchema,
  verifyTurnstile
} from "../index";

type NovelApp = Hono<{ Bindings: Env }>;

export function registerNovelExportReportRoutes(app: NovelApp) {
  app.get("/api/novels/:id/export", async (context) => {
    if (!context.env.DB) {
      return context.json({ message: "D1 database is required." }, 503);
    }
    const format = novelExportFormatSchema.catch("markdown").parse(context.req.query("format"));
    const viewer = await getCurrentUser(context.env.DB, context.req.raw);
    const matureAccess = matureAccessFor(context, viewer);
    const detail = await getNovelFromD1(
      context.env.DB,
      context.req.param("id"),
      viewer,
      matureAccess,
      false
    );
    if (!detail) {
      return context.json({ message: "Novel not found." }, 404);
    }
    const exported = novelExportBody(detail.novel, format);
    const filename = `${sanitizeExportFilename(detail.novel.title)}.${exported.extension}`;
    return new Response(exported.body, {
      headers: {
        "content-type": exported.contentType,
        "content-disposition": `attachment; filename="${escapeHeader(filename)}"`
      }
    });
  });

  app.post("/api/novels/:id/report", async (context) => {
    if (!context.env.DB) {
      return context.json({ message: "D1 database is required." }, 503);
    }
    const user = await getCurrentUser(context.env.DB, context.req.raw);
    if (!user) {
      return context.json({ message: "Sign in to report novels." }, 401);
    }
    const rateLimitError = await enforceRateLimit(context, {
      action: "reports:novel",
      userId: user.id,
      ...rateLimitDefaults.reports
    });
    if (rateLimitError) {
      return rateLimitError;
    }
    const csrfError = await validateCsrf(context);
    if (csrfError) {
      return csrfError;
    }
    const parsed = await parseJson(context, protectedReportSchema);
    if (!parsed.success) {
      return context.json({ message: "Report details are invalid." }, 400);
    }
    const turnstile = await verifyTurnstile(context, parsed.data.turnstileToken, "report");
    if (!turnstile.ok) {
      return context.json({ message: turnstile.message }, 403);
    }

    const detail = await getNovelFromD1(
      context.env.DB,
      context.req.param("id"),
      user,
      matureAccessFor(context, user),
      false
    );
    if (!detail) {
      return context.json({ message: "Novel not found." }, 404);
    }
    if (detail.novel.creator.id === user.id) {
      return context.json({ message: "You cannot report your own novel." }, 400);
    }

    const reportId = `rpt_${crypto.randomUUID().replaceAll("-", "")}`;
    await context.env.DB.prepare(
      `INSERT INTO moderation_reports
      (id, reporter_user_id, target_type, target_id, reason, details)
     VALUES (?, ?, 'novel', ?, ?, ?)`
    )
      .bind(reportId, user.id, detail.novel.id, parsed.data.reason, parsed.data.details)
      .run();

    return context.json<ReportResponse>(
      {
        report: {
          id: reportId,
          targetType: "novel",
          targetId: detail.novel.id,
          targetLabel: detail.novel.title,
          reporter: user.displayName,
          reason: parsed.data.reason,
          details: parsed.data.details,
          status: "open",
          createdAt: new Date().toISOString(),
          resolvedAt: null
        },
        message: "Novel report submitted."
      },
      201
    );
  });
}
