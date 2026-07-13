import type { Hono } from "hono";
import type { NovelListResponse, NovelRankingResponse } from "../../shared/types";
import {
  asMatureFilter,
  asNovelSortMode,
  getCurrentUser,
  matureAccessFor,
  getD1Novels,
  getD1NovelCreators,
  novelTagCounts,
  isMissingTableError,
  filterNovels,
  fallbackNovels,
  getNovelFeedFromD1,
  asRankingPeriod,
  getNovelRankingItems,
  getUserNovelsFromD1
} from "../index";

type NovelApp = Hono<{ Bindings: Env }>;

export function registerNovelListRoutes(app: NovelApp) {
  app.get("/api/novels", async (context) => {
    const search = context.req.query("q") ?? "";
    const tag = context.req.query("tag") ?? "";
    const rating = asMatureFilter(context.req.query("rating") ?? null);
    const sort = asNovelSortMode(context.req.query("sort"));
    const limit = Math.min(
      60,
      Math.max(6, Number.parseInt(context.req.query("limit") ?? "24", 10) || 24)
    );
    const viewer = context.env.DB ? await getCurrentUser(context.env.DB, context.req.raw) : undefined;
    const matureAccess = matureAccessFor(context, viewer);

    if (context.env.DB) {
      try {
        const [novels, creators] = await Promise.all([
          getD1Novels(
            context.env.DB,
            viewer,
            matureAccess,
            search,
            tag,
            rating,
            limit,
            sort
          ),
          getD1NovelCreators(context.env.DB, viewer, matureAccess)
        ]);
        return context.json<NovelListResponse>({
          novels,
          featuredNovel: novels[0] ?? null,
          tags: novelTagCounts(novels),
          creators,
          totalCount: novels.length,
          source: "d1",
          matureAccess
        });
      } catch (error) {
        if (!isMissingTableError(error, ["novels"])) {
          console.warn("Unable to read novels from D1", error);
        }
      }
    }

    const novels = filterNovels(fallbackNovels, matureAccess, search, tag, rating, sort).slice(0, limit);
    return context.json<NovelListResponse>({
      novels,
      featuredNovel: novels[0] ?? null,
      tags: novelTagCounts(novels),
      creators: [
        ...new Map(novels.map((novel) => [novel.creator.id, novel.creator])).values()
      ],
      totalCount: novels.length,
      source: "fallback",
      matureAccess
    });
  });

  app.get("/api/novels/feed", async (context) => {
    if (!context.env.DB) {
      return context.json<NovelListResponse>({
        novels: [],
        featuredNovel: null,
        tags: [],
        creators: [],
        totalCount: 0,
        source: "d1",
        matureAccess: matureAccessFor(context, undefined)
      });
    }
    const user = await getCurrentUser(context.env.DB, context.req.raw);
    if (!user) {
      return context.json({ message: "Sign in to view followed novels." }, 401);
    }
    const matureAccess = matureAccessFor(context, user);
    const limit = Math.min(
      60,
      Math.max(6, Number.parseInt(context.req.query("limit") ?? "24", 10) || 24)
    );
    const novels = await getNovelFeedFromD1(context.env.DB, user, matureAccess, limit);
    return context.json<NovelListResponse>({
      novels,
      featuredNovel: novels[0] ?? null,
      tags: novelTagCounts(novels),
      creators: [
        ...new Map(novels.map((novel) => [novel.creator.id, novel.creator])).values()
      ],
      totalCount: novels.length,
      source: "d1",
      matureAccess
    });
  });

  app.get("/api/novels/user/:user_id", async (context) => {
    if (!context.env.DB) {
      return context.json<NovelListResponse>({
        novels: [],
        featuredNovel: null,
        tags: [],
        creators: [],
        totalCount: 0,
        source: "d1",
        matureAccess: matureAccessFor(context, undefined)
      });
    }
    const userId = context.req.param("user_id");
    const viewer = await getCurrentUser(context.env.DB, context.req.raw);
    const matureAccess = matureAccessFor(context, viewer);
    const limit = Math.min(
      60,
      Math.max(6, Number.parseInt(context.req.query("limit") ?? "24", 10) || 24)
    );
    const novels = await getUserNovelsFromD1(context.env.DB, userId, viewer, matureAccess, limit);
    return context.json<NovelListResponse>({
      novels,
      featuredNovel: novels[0] ?? null,
      tags: novelTagCounts(novels),
      creators: [
        ...new Map(novels.map((novel) => [novel.creator.id, novel.creator])).values()
      ],
      totalCount: novels.length,
      source: "d1",
      matureAccess
    });
  });

  app.get("/api/novels/rankings", async (context) => {
    if (!context.env.DB) {
      return context.json<NovelRankingResponse>({
        period: asRankingPeriod(context.req.query("period")),
        rankings: [],
        matureAccess: matureAccessFor(context, undefined)
      });
    }
    const period = asRankingPeriod(context.req.query("period"));
    const limit = Math.min(
      50,
      Math.max(5, Number.parseInt(context.req.query("limit") ?? "10", 10) || 10)
    );
    const viewer = await getCurrentUser(context.env.DB, context.req.raw);
    const matureAccess = matureAccessFor(context, viewer);
    return context.json<NovelRankingResponse>({
      period,
      rankings: await getNovelRankingItems(context.env.DB, viewer, matureAccess, period, limit),
      matureAccess
    });
  });
}
