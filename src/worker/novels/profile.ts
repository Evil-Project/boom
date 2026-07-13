import type { Hono } from "hono";
import type { NovelProfileResponse, Novel, ReadingList, NovelSeries } from "../../shared/types";
import {
  getCurrentUser,
  matureAccessFor,
  getProfileUser,
  canViewProfileVisibility,
  asProfileVisibility,
  viewerBlocksUser,
  profileFromRow,
  viewerFollowsCreator,
  novelProfileSectionFromQuery,
  decodeNovelProfileCursor,
  getNovelPageByCreator,
  getBookmarkedNovelPage,
  getPublicReadingListPageByUser,
  getPublicNovelSeriesPageByUser,
  getNovelStatsForProfile,
  getBookmarkedNovelCountForProfile,
  getPublicReadingListCountForProfile,
  getPublicNovelSeriesCountForProfile,
  getFollowingCountForProfile
} from "../index";

type NovelApp = Hono<{ Bindings: Env }>;

export function registerNovelProfileRoutes(app: NovelApp) {
  app.get("/api/users/:username/novel-profile", async (context) => {
    if (!context.env.DB) {
      return context.json({ message: "D1 database is required." }, 503);
    }

    const username = decodeURIComponent(context.req.param("username")).replace(/^@/, "");
    const sectionQuery = context.req.query("section");
    const requestedSection = novelProfileSectionFromQuery(sectionQuery);
    const requestedCursor = decodeNovelProfileCursor(context.req.query("cursor"), requestedSection);
    if (requestedCursor === null) {
      return context.json({ message: "Novel profile cursor is invalid." }, 400);
    }
    const viewer = await getCurrentUser(context.env.DB, context.req.raw);
    const matureAccess = matureAccessFor(context, viewer);
    const profileUser = await getProfileUser(context.env.DB, username);
    if (!profileUser || profileUser.suspended_at) {
      return context.json({ message: "User not found." }, 404);
    }

    const ownProfile = viewer?.id === profileUser.id;
    const viewerBlockedProfile = await viewerBlocksUser(context.env.DB, viewer?.id, profileUser.id);
    const profileBlockedViewer =
      viewer && !ownProfile ? await viewerBlocksUser(context.env.DB, profileUser.id, viewer.id) : false;
    if (profileBlockedViewer) {
      return context.json({ message: "User not found." }, 404);
    }
    if (
      !canViewProfileVisibility(
        asProfileVisibility(profileUser.profile_visibility),
        profileUser.id,
        viewer
      )
    ) {
      return context.json(
        {
          message:
            asProfileVisibility(profileUser.profile_visibility) === "members"
              ? "Sign in to view this profile."
              : "This profile is private."
        },
        viewer ? 403 : 401
      );
    }
    if (viewerBlockedProfile) {
      return context.json<NovelProfileResponse>({
        profile: {
          ...profileFromRow(profileUser, ownProfile),
          blocked: true,
          following: false
        },
        novels: [],
        publicBookmarks: [],
        privateBookmarks: [],
        publicReadingLists: [],
        publicSeries: [],
        nextCursors: {
          novels: null,
          publicBookmarks: null,
          privateBookmarks: null,
          publicReadingLists: null,
          publicSeries: null
        },
        statsIncluded: true,
        stats: {
          novels: 0,
          publicBookmarks: 0,
          privateBookmarks: 0,
          publicReadingLists: 0,
          publicSeries: 0,
          following: 0,
          totalLikes: 0,
          totalReads: 0,
          totalWords: 0
        },
        matureAccess
      });
    }

    const emptyNovelPage = { novels: [] as Novel[], nextCursor: null as string | null };
    const emptyReadingListPage = {
      readingLists: [] as ReadingList[],
      nextCursor: null as string | null
    };
    const emptyNovelSeriesPage = {
      series: [] as NovelSeries[],
      nextCursor: null as string | null
    };
    const loadAllSections = !sectionQuery;
    const statsIncluded = requestedCursor === undefined;
    const [
      novelPage,
      publicBookmarkPage,
      privateBookmarkPage,
      publicReadingListPage,
      publicSeriesPage,
      novelStats,
      publicBookmarkCount,
      privateBookmarkCount,
      publicReadingListCount,
      publicSeriesCount,
      followingCount
    ] = await Promise.all([
      loadAllSections || requestedSection === "novels"
        ? getNovelPageByCreator(
            context.env.DB,
            profileUser.id,
            viewer,
            matureAccess,
            requestedSection === "novels" ? requestedCursor : undefined
          )
        : Promise.resolve(emptyNovelPage),
      loadAllSections || requestedSection === "publicBookmarks"
        ? getBookmarkedNovelPage(
            context.env.DB,
            profileUser.id,
            "public",
            viewer,
            matureAccess,
            requestedSection === "publicBookmarks" ? requestedCursor : undefined
          )
        : Promise.resolve(emptyNovelPage),
      ownProfile && (loadAllSections || requestedSection === "privateBookmarks")
        ? getBookmarkedNovelPage(
            context.env.DB,
            profileUser.id,
            "private",
            viewer,
            matureAccess,
            requestedSection === "privateBookmarks" ? requestedCursor : undefined
          )
        : Promise.resolve(emptyNovelPage),
      loadAllSections || requestedSection === "publicReadingLists"
        ? getPublicReadingListPageByUser(
            context.env.DB,
            profileUser.id,
            viewer,
            matureAccess,
            requestedSection === "publicReadingLists" ? requestedCursor : undefined
          )
        : Promise.resolve(emptyReadingListPage),
      loadAllSections || requestedSection === "publicSeries"
        ? getPublicNovelSeriesPageByUser(
            context.env.DB,
            profileUser.id,
            viewer,
            matureAccess,
            requestedSection === "publicSeries" ? requestedCursor : undefined
          )
        : Promise.resolve(emptyNovelSeriesPage),
      statsIncluded
        ? getNovelStatsForProfile(context.env.DB, profileUser.id, viewer, matureAccess)
        : Promise.resolve(undefined),
      statsIncluded
        ? getBookmarkedNovelCountForProfile(
            context.env.DB,
            profileUser.id,
            "public",
            viewer,
            matureAccess
          )
        : Promise.resolve(0),
      statsIncluded && ownProfile
        ? getBookmarkedNovelCountForProfile(context.env.DB, profileUser.id, "private", viewer, matureAccess)
        : Promise.resolve(0),
      statsIncluded
        ? getPublicReadingListCountForProfile(context.env.DB, profileUser.id)
        : Promise.resolve(0),
      statsIncluded
        ? getPublicNovelSeriesCountForProfile(context.env.DB, profileUser.id, viewer, matureAccess)
        : Promise.resolve(0),
      statsIncluded ? getFollowingCountForProfile(context.env.DB, profileUser.id) : Promise.resolve(0)
    ]);
    const following = await viewerFollowsCreator(context.env.DB, viewer?.id, profileUser.id);

    const responseBase = {
      profile: {
        ...profileFromRow(profileUser, ownProfile),
        following,
        blocked: false
      },
      novels: novelPage.novels,
      publicBookmarks: publicBookmarkPage.novels,
      privateBookmarks: privateBookmarkPage.novels,
      publicReadingLists: publicReadingListPage.readingLists,
      publicSeries: publicSeriesPage.series,
      nextCursors: {
        novels: novelPage.nextCursor,
        publicBookmarks: publicBookmarkPage.nextCursor,
        privateBookmarks: privateBookmarkPage.nextCursor,
        publicReadingLists: publicReadingListPage.nextCursor,
        publicSeries: publicSeriesPage.nextCursor
      },
      matureAccess
    };
    if (!statsIncluded) {
      return context.json<NovelProfileResponse>({
        ...responseBase,
        statsIncluded: false
      });
    }
    return context.json<NovelProfileResponse>({
      ...responseBase,
      statsIncluded: true,
      stats: {
        novels: novelStats?.novels ?? 0,
        publicBookmarks: publicBookmarkCount,
        privateBookmarks: privateBookmarkCount,
        publicReadingLists: publicReadingListCount,
        publicSeries: publicSeriesCount,
        following: followingCount,
        totalLikes: novelStats?.total_likes ?? 0,
        totalReads: novelStats?.total_reads ?? 0,
        totalWords: novelStats?.total_words ?? 0
      }
    });
  });
}
