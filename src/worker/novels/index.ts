import type { Hono } from "hono";
import { registerNovelSearchRoutes } from "./search";
import { registerNovelListRoutes } from "./list";
import { registerNovelProgressRoutes } from "./progress";
import { registerNovelCreateRoutes } from "./create";
import { registerNovelExportReportRoutes } from "./export-report";
import { registerNovelDetailRoutes } from "./detail";
import { registerNovelInteractionRoutes } from "./interactions";
import { registerNovelCommentRoutes } from "./comments";
import { registerNovelSeriesRoutes } from "./series";
import { registerNovelAnalyticsRoutes } from "./analytics";
import { registerNovelAdminRoutes } from "./admin";
import { registerNovelProfileRoutes } from "./profile";

type NovelApp = Hono<{ Bindings: Env }>;

export function registerNovelRoutes(app: NovelApp) {
  registerNovelSearchRoutes(app);
  registerNovelListRoutes(app);
  registerNovelProgressRoutes(app);
  registerNovelCreateRoutes(app);
  registerNovelExportReportRoutes(app);
  registerNovelDetailRoutes(app);
  registerNovelInteractionRoutes(app);
  registerNovelCommentRoutes(app);
  registerNovelSeriesRoutes(app);
  registerNovelAnalyticsRoutes(app);
  registerNovelAdminRoutes(app);
  registerNovelProfileRoutes(app);
}
