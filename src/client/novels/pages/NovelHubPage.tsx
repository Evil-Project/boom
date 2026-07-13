import { useEffect, useMemo, useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import {
  Activity,
  Bell,
  Bookmark,
  Calendar,
  ChevronDown,
  Eye,
  Flame,
  FolderOpen,
  Grid3X3,
  Heart,
  ListOrdered,
  Lock,
  NotebookText,
  Search,
  Shield,
  Sparkles,
  TrendingUp,
  Trophy,
  UserPlus,
  UserRound
} from "lucide-react";
import type {
  ActivityResponse,
  AuthUser,
  CollectionDiscoverySort,
  Creator,
  CreatorDiscoverySort,
  FollowResponse,
  MatureFilter,
  Novel,
  NovelListResponse,
  NovelRankingResponse,
  NovelSortMode,
  RankingPeriod,
  ReadingList,
  ReadingProgressResponse
} from "../../../shared/types";
import type { NovelSection } from "../types";
import { DefaultAvatar } from "../../components/DefaultAvatar";
import {
  apiFetch,
  classNames,
  csrfHeaderName,
  dateFormat,
  formatCount,
  formatDateTime,
  readJsonResponse
} from "../../lib";
import {
  type NovelHubPageProps,
  MatureAccessNotice,
  ReadingShelfPreview,
  collectionDiscoverySortOptions,
  creatorDiscoverySortOptions,
  matureAccessLabel,
  matureAccessShortLabel,
  matureFilterOptions
} from "../../shared";
import { NovelCard } from "../components/NovelCard";
import { NovelRecommendationRail } from "../components/NovelRecommendationRail";
import { novelSortOptions } from "../types";

export function NovelHubPage({
  section,
  data,
  csrfToken,
  activityData,
  featuredNovel,
  novels,
  totalWords,
  creators,
  followedCreators,
  followedNovels,
  rankingNovels,
  rankingItems,
  rankingPeriod,
  continueReadingItems,
  bookmarkedNovels,
  collections,
  currentUser,
  matureFilter,
  sortMode,
  activeTag,
  query,
  onMatureFilterChange,
  onSortModeChange,
  onResetFilters,
  onTagFilterChange,
  onRankingPeriodChange,
  onAuthRequired,
  onOpenNovel,
  onOpenCollection,
  onOpenArtwork,
  onOpenProfile,
  onPrivacySecurity,
  onOpenSection
}: NovelHubPageProps) {
  const [creatorSearchInput, setCreatorSearchInput] = useState("");
  const [creatorSearchQuery, setCreatorSearchQuery] = useState("");
  const [creatorSort, setCreatorSort] = useState<CreatorDiscoverySort>("popular");
  const [localCreators, setLocalCreators] = useState<Creator[]>(creators);
  const [creatorMessage, setCreatorMessage] = useState("");
  const [followingBusy, setFollowingBusy] = useState("");
  const [shelfSearchInput, setShelfSearchInput] = useState("");
  const [shelfSearchQuery, setShelfSearchQuery] = useState("");
  const [shelfSort, setShelfSort] = useState<CollectionDiscoverySort>("updated");

  useEffect(() => {
    setLocalCreators(creators);
  }, [creators]);

  const authorNovelMap = useMemo(() => {
    const map = new Map<string, Novel[]>();
    for (const novel of novels) {
      map.set(novel.creator.id, [...(map.get(novel.creator.id) ?? []), novel]);
    }
    return map;
  }, [novels]);
  const creatorItems = useMemo(
    () =>
      localCreators.map((creator) => {
        const authorNovels = authorNovelMap.get(creator.id) ?? [];
        const latestNovelAt = authorNovels.reduce<string | null>(
          (latest, novel) =>
            !latest || new Date(novel.updatedAt).getTime() > new Date(latest).getTime()
              ? novel.updatedAt
              : latest,
          null
        );
        const newestNovelAt = authorNovels.reduce<string | null>(
          (latest, novel) =>
            !latest || new Date(novel.createdAt).getTime() > new Date(latest).getTime()
              ? novel.createdAt
              : latest,
          null
        );
        return { creator, authorNovels, latestNovelAt, newestNovelAt };
      }),
    [authorNovelMap, localCreators]
  );
  const visibleCreatorItems = useMemo(() => {
    const search = creatorSearchQuery.trim().toLowerCase();
    const filtered = search
      ? creatorItems.filter(({ creator }) =>
          `${creator.displayName} ${creator.handle} ${creator.bio}`.toLowerCase().includes(search)
        )
      : creatorItems;
    return [...filtered].sort((left, right) => {
      if (creatorSort === "active") {
        return (
          new Date(right.latestNovelAt ?? 0).getTime() -
          new Date(left.latestNovelAt ?? 0).getTime()
        );
      }
      if (creatorSort === "newest") {
        return (
          new Date(right.newestNovelAt ?? 0).getTime() -
          new Date(left.newestNovelAt ?? 0).getTime()
        );
      }
      return (
        right.creator.followerCount - left.creator.followerCount ||
        right.authorNovels.length - left.authorNovels.length
      );
    });
  }, [creatorItems, creatorSearchQuery, creatorSort]);
  const visibleCollections = useMemo(() => {
    const search = shelfSearchQuery.trim().toLowerCase();
    const filtered = search
      ? collections.filter((collection) =>
          `${collection.title} ${collection.description} ${collection.visibility}`
            .toLowerCase()
            .includes(search)
        )
      : collections;
    return [...filtered].sort((left, right) => {
      if (shelfSort === "largest") {
        return (
          right.novelCount - left.novelCount ||
          new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime()
        );
      }
      return new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime();
    });
  }, [collections, shelfSearchQuery, shelfSort]);
  const handleCreatorSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreatorSearchQuery(creatorSearchInput.trim());
  };
  const handleCreatorFollow = async (username: string) => {
    if (!currentUser) {
      onAuthRequired();
      return;
    }
    setFollowingBusy(username);
    setCreatorMessage("");
    try {
      const response = await apiFetch(`/api/users/${encodeURIComponent(username)}/follow`, {
        method: "POST",
        credentials: "include",
        headers: csrfToken ? { [csrfHeaderName]: csrfToken } : undefined
      });
      const payload = await readJsonResponse<FollowResponse | { message?: string }>(
        response,
        "Follow action failed."
      );
      if (!response.ok || !("following" in payload)) {
        throw new Error(payload.message ?? "Follow action failed.");
      }
      setLocalCreators((current) =>
        current.map((creator) =>
          creator.handle.toLowerCase() === username.toLowerCase()
            ? {
                ...creator,
                following: payload.following,
                followerCount: payload.followerCount
              }
            : creator
        )
      );
      setCreatorMessage(payload.message);
    } catch (error) {
      setCreatorMessage(error instanceof Error ? error.message : "Follow action failed.");
    } finally {
      setFollowingBusy("");
    }
  };
  const handleShelfSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setShelfSearchQuery(shelfSearchInput.trim());
  };
  const sectionTitleMap: Record<NovelSection, string> = {
    home: "Recommended novels",
    following: "Following",
    creators: "Author discovery",
    tags: "Tags",
    novels: "All works",
    rankings: `${rankingPeriod === "weekly" ? "Weekly" : "Daily"} ranking`,
    bookmarks: "Bookmarks",
    collections: "Collection discovery",
    terms: "Terms",
    privacy: "Privacy"
  };
  const sectionDescriptionMap: Record<NovelSection, string> = {
    home: query.trim()
      ? `${formatCount(novels.length)} novels matching "${query.trim()}".`
      : `${formatCount(section === "home" ? novels.length : data?.totalCount ?? novels.length)} readable novels from NEHub authors.`,
    following: `${formatCount(followedNovels.length)} novels from authors you follow.`,
    creators: creatorSearchQuery
      ? `${formatCount(visibleCreatorItems.length)} authors matching "${creatorSearchQuery}".`
      : `${formatCount(visibleCreatorItems.length)} visible authors publishing readable novels.`,
    tags: `${formatCount(data?.tags.length ?? 0)} followed novel tags.`,
    novels: activeTag
      ? `Every visible work tagged #${activeTag}.`
      : "The complete readable shelf currently loaded from NEHub.",
    rankings: `${formatCount(rankingItems.length)} ranked novels from recent ${rankingPeriod === "weekly" ? "weekly" : "daily"} likes.`,
    bookmarks: `${formatCount(bookmarkedNovels.length)} saved novels from your bookmarks.`,
    collections: shelfSearchQuery
      ? `${formatCount(visibleCollections.length)} public shelves matching "${shelfSearchQuery}".`
      : currentUser
      ? `${formatCount(visibleCollections.length)} public shelves from your library.`
      : "Sign in to browse and manage reading shelves.",
    terms: "Read the terms without leaving this section.",
    privacy: "Read the privacy policy without leaving this section."
  };
  const sectionNovels =
    section === "following"
      ? followedNovels
      : section === "rankings"
        ? rankingNovels
        : section === "bookmarks"
          ? bookmarkedNovels
          : novels;
  const isRankingsSection = section === "rankings";
  const isCreatorSection = section === "creators";
  const isCollectionSection = section === "collections";
  const isTagSection = section === "tags";
  const isDedicatedNovelSection = isCreatorSection || isRankingsSection || isCollectionSection;
  const showMatureFilter = !isCreatorSection && !isTagSection && !isCollectionSection;
  const showSortControl = section === "home" || section === "novels";
  const showNovelRightRail =
    section === "home" || section === "following" || section === "bookmarks" || section === "novels";
  const showContinueReading =
    (section === "home" || section === "following") && continueReadingItems.length > 0;
  const prominentNovelTags = data?.tags.slice(0, 12) ?? [];
  const ownerDisplayName = currentUser?.displayName ?? "You";
  const ownerHandle = currentUser?.username ?? "";
  const visibleCount =
    isCreatorSection
      ? visibleCreatorItems.length
      : isTagSection
        ? data?.tags.length ?? 0
        : isCollectionSection
          ? visibleCollections.length
          : sectionNovels.length;
  const emptyTitle =
    section === "bookmarks"
      ? "No bookmarked novels yet"
      : section === "rankings"
        ? "No ranked novels yet"
        : isCollectionSection
          ? "No reading shelves yet"
          : isTagSection
            ? "No followed novel tags yet"
          : isCreatorSection
              ? "No authors yet"
              : "No novels match this view";
  const headingClassName = classNames(
    "section-heading novel-feed-heading",
    isCreatorSection && "settings-heading creator-discover-heading",
    isRankingsSection && "settings-heading ranking-page-heading",
    isCollectionSection && "settings-heading collection-heading"
  );
  const sectionClassName = classNames(
    "content-main novels-page novel-feed-page",
    `novel-section-${section}`,
    isCreatorSection && "creator-discover-page",
    isRankingsSection && "ranking-page",
    isCollectionSection && "collection-page collection-discover-page",
    isDedicatedNovelSection && "novel-section-page"
  );
  const activeCreatorSortLabel =
    creatorDiscoverySortOptions.find((option) => option.value === creatorSort)?.label ?? "Popular";
  const activeShelfSortLabel =
    collectionDiscoverySortOptions.find((option) => option.value === shelfSort)?.label ?? "Updated";
  const activeNovelAccessLabel = matureAccessShortLabel(data?.matureAccess ?? null);
  const visibleAuthorNovelCount = visibleCreatorItems.reduce(
    (total, item) => total + item.authorNovels.length,
    0
  );
  const visibleAuthorFollowers = visibleCreatorItems.reduce(
    (total, item) => total + item.creator.followerCount,
    0
  );
  const novelTags = data?.tags ?? [];
  const followedNovelTagMentions = novelTags.reduce((total, tag) => total + tag.count, 0);
  const activeNovelTagCount = activeTag
    ? novelTags.find((tag) => tag.name.toLowerCase() === activeTag.toLowerCase())?.count ?? 0
    : novelTags[0]?.count ?? 0;
  const topNovelTagLabel = activeTag
    ? `#${activeTag}`
    : novelTags[0]
      ? `#${novelTags[0].name}`
      : "No tags";
  const visibleRankingCount = rankingItems.length || (isRankingsSection ? sectionNovels.length : 0);
  const topNovelRanking = rankingItems[0] ?? null;
  const topNovelRankingScore =
    topNovelRanking?.score || topNovelRanking?.novel.likeCount || sectionNovels[0]?.likeCount || 0;
  const totalNovelRankingScore =
    rankingItems.length > 0
      ? rankingItems.reduce((total, item) => total + (item.score || item.novel.likeCount), 0)
      : sectionNovels.reduce((total, novel) => total + novel.likeCount, 0);
  const visibleShelfNovelCount = visibleCollections.reduce(
    (total, collection) => total + collection.novelCount,
    0
  );
  const latestShelfUpdatedAt = visibleCollections.reduce<string | null>(
    (latest, collection) =>
      !latest || new Date(collection.updatedAt).getTime() > new Date(latest).getTime()
        ? collection.updatedAt
        : latest,
    null
  );
  const latestShelfLabel = latestShelfUpdatedAt
    ? dateFormat.format(new Date(latestShelfUpdatedAt))
    : "No shelves";
  const novelDiscoverySummaryStrip = (() => {
    if (isCreatorSection) {
      return (
        <div className="discovery-summary-strip novel-summary-strip" aria-label="Novel author summary">
          <span>
            <UserRound size={18} />
            <small>Authors</small>
            <strong>{formatCount(visibleCreatorItems.length)}</strong>
          </span>
          <span>
            <NotebookText size={18} />
            <small>Novels shown</small>
            <strong>{formatCount(visibleAuthorNovelCount)}</strong>
          </span>
          <span>
            <UserPlus size={18} />
            <small>Followers</small>
            <strong>{formatCount(visibleAuthorFollowers)}</strong>
          </span>
          <span>
            <Flame size={18} />
            <small>Sort</small>
            <strong>{activeCreatorSortLabel}</strong>
          </span>
          <span title={creatorSearchQuery || "All authors"}>
            <Search size={18} />
            <small>Search</small>
            <strong>{creatorSearchQuery ? `"${creatorSearchQuery}"` : "All authors"}</strong>
          </span>
        </div>
      );
    }
    if (isTagSection) {
      return (
        <div className="discovery-summary-strip novel-summary-strip" aria-label="Novel tag summary">
          <span>
            <Bell size={18} />
            <small>Followed tags</small>
            <strong>{data ? formatCount(novelTags.length) : "..."}</strong>
          </span>
          <span>
            <NotebookText size={18} />
            <small>Tag mentions</small>
            <strong>{formatCount(followedNovelTagMentions)}</strong>
          </span>
          <span title={topNovelTagLabel}>
            <Sparkles size={18} />
            <small>{activeTag ? "Active tag" : "Top tag"}</small>
            <strong>{topNovelTagLabel}</strong>
          </span>
          <span>
            <Grid3X3 size={18} />
            <small>Tag works</small>
            <strong>{formatCount(activeNovelTagCount)}</strong>
          </span>
          <span title={matureAccessLabel(data?.matureAccess ?? null)}>
            <Shield size={18} />
            <small>Access</small>
            <strong>{activeNovelAccessLabel}</strong>
          </span>
        </div>
      );
    }
    if (isRankingsSection) {
      return (
        <div className="discovery-summary-strip novel-summary-strip" aria-label="Novel ranking summary">
          <span>
            <ListOrdered size={18} />
            <small>Ranked novels</small>
            <strong>{formatCount(visibleRankingCount)}</strong>
          </span>
          <span>
            <Trophy size={18} />
            <small>Top score</small>
            <strong>{formatCount(topNovelRankingScore)}</strong>
          </span>
          <span>
            <Heart size={18} />
            <small>Recent likes</small>
            <strong>{formatCount(totalNovelRankingScore)}</strong>
          </span>
          <span>
            <Calendar size={18} />
            <small>Period</small>
            <strong>{rankingPeriod === "weekly" ? "Weekly" : "Daily"}</strong>
          </span>
          <span title={matureAccessLabel(data?.matureAccess ?? null)}>
            <Shield size={18} />
            <small>Access</small>
            <strong>{activeNovelAccessLabel}</strong>
          </span>
        </div>
      );
    }
    if (isCollectionSection) {
      return (
        <div className="discovery-summary-strip novel-summary-strip" aria-label="Novel shelf summary">
          <span>
            <FolderOpen size={18} />
            <small>Shelves</small>
            <strong>{formatCount(visibleCollections.length)}</strong>
          </span>
          <span>
            <NotebookText size={18} />
            <small>Saved novels</small>
            <strong>{formatCount(visibleShelfNovelCount)}</strong>
          </span>
          <span>
            <Calendar size={18} />
            <small>Latest update</small>
            <strong>{latestShelfLabel}</strong>
          </span>
          <span>
            <Grid3X3 size={18} />
            <small>Sort</small>
            <strong>{activeShelfSortLabel}</strong>
          </span>
          <span title={shelfSearchQuery || "All shelves"}>
            <Search size={18} />
            <small>Search</small>
            <strong>{shelfSearchQuery ? `"${shelfSearchQuery}"` : currentUser ? "All shelves" : "Sign in"}</strong>
          </span>
        </div>
      );
    }
    return null;
  })();
  const novelRightRail = showNovelRightRail ? (
    <NovelRecommendationRail
      activityData={activityData}
      rankingItems={rankingItems}
      rankingPeriod={rankingPeriod}
      onRankingPeriodChange={onRankingPeriodChange}
      onOpenArtwork={onOpenArtwork}
      onOpenNovel={onOpenNovel}
      onOpenProfile={onOpenProfile}
    />
  ) : null;

  return (
    <>
      <section className={classNames(sectionClassName, showNovelRightRail && "novel-feed-main")}>
      {!isCreatorSection && !isRankingsSection && !isCollectionSection ? (
        <MatureAccessNotice matureAccess={data?.matureAccess ?? null} onLogin={onAuthRequired} onPrivacySecurity={onPrivacySecurity} />
      ) : null}
      <div className={headingClassName}>
        <div>
          {isCreatorSection ? <p className="eyebrow">Authors</p> : null}
          <h1>{sectionTitleMap[section]}</h1>
          <p>{sectionDescriptionMap[section]}</p>
        </div>
        <div className="feed-controls novel-feed-controls">
          {showMatureFilter ? (
            <label className="rating-filter novel-rating-filter">
              <Shield size={15} />
              <select
                value={matureFilter}
                onChange={(event) => onMatureFilterChange(event.target.value as MatureFilter)}
              >
                {matureFilterOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {showSortControl ? (
            <label className="filter-chip sort-filter novel-sort-filter">
              <TrendingUp size={15} />
              <select
                value={sortMode}
                onChange={(event) => onSortModeChange(event.target.value as NovelSortMode)}
                aria-label="Novel feed"
              >
                {novelSortOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <ChevronDown size={15} aria-hidden="true" />
            </label>
          ) : null}
          {showMatureFilter || showSortControl ? (
            <button className="filter-reset-button" type="button" onClick={onResetFilters}>
              Reset
            </button>
          ) : null}
          {isRankingsSection ? (
            <div className="mini-segmented" aria-label="Novel ranking period">
              {(["daily", "weekly"] as RankingPeriod[]).map((period) => (
                <button
                  className={classNames(rankingPeriod === period && "is-active")}
                  type="button"
                  key={period}
                  onClick={() => onRankingPeriodChange(period)}
                >
                  <Trophy size={14} />
                  {period === "daily" ? "Daily" : "Weekly"}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      {isTagSection || isRankingsSection ? novelDiscoverySummaryStrip : null}

      {showContinueReading ? (
        <section className="novel-continue-section" aria-label="Continue reading">
          <div className="novels-toolbar">
            <div>
              <h2>Continue reading</h2>
              <p>Resume from your latest saved position.</p>
            </div>
          </div>
          <div className="novel-continue-row">
            {continueReadingItems.slice(0, 4).map((item) => (
              <button
                className="novel-progress-card"
                key={item.novelId}
                type="button"
                onClick={() => onOpenNovel(item.novelId)}
                style={{ "--novel-cover": item.novel.coverColor } as CSSProperties}
              >
                <span className="novel-progress-cover" aria-hidden="true">
                  <NotebookText size={18} />
                </span>
                <span className="novel-progress-copy">
                  <strong>{item.novel.title}</strong>
                  <small>
                    {Math.round(item.scrollPercent)}% · {item.novel.readMinutes} min read
                  </small>
                  <em>{formatDateTime(item.updatedAt)}</em>
                </span>
                <span className="novel-progress-meter" aria-hidden="true">
                  <span style={{ width: `${Math.max(3, Math.min(100, item.scrollPercent))}%` }} />
                </span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {featuredNovel && (section === "home" || section === "novels") ? (
        <button
          className="novel-featured-row"
          type="button"
          onClick={() => onOpenNovel(featuredNovel.id)}
          style={{ "--novel-cover": featuredNovel.coverColor } as CSSProperties}
        >
          <span className="novel-featured-cover">
            <NotebookText size={22} />
          </span>
          <span>
            <small>Featured read</small>
            <strong>{featuredNovel.title}</strong>
            <em>{featuredNovel.excerpt}</em>
          </span>
          <ChevronDown size={16} />
        </button>
      ) : null}

      {prominentNovelTags.length && (section === "home" || section === "following" || section === "novels") ? (
        <div className="tag-row novel-tag-row" aria-label="Popular novel tags">
          {prominentNovelTags.map((tag) => (
            <button
              className={classNames("tag-pill novel-tag-pill", activeTag === tag.name && "is-active")}
              key={tag.name}
              type="button"
              onClick={() => {
                onTagFilterChange(activeTag === tag.name ? "" : tag.name);
                onOpenSection("novels");
              }}
            >
              #{tag.name}
              <span>{tag.count}</span>
            </button>
          ))}
        </div>
      ) : null}

      {isCreatorSection ? (
        <>
          <div className="creator-discovery-toolbar">
            <form className="collection-discovery-search" onSubmit={handleCreatorSearchSubmit}>
              <Search size={18} />
              <input
                value={creatorSearchInput}
                onChange={(event) => setCreatorSearchInput(event.target.value)}
                placeholder="Search authors"
                type="search"
              />
              <button className="secondary-button" type="submit">
                Search
              </button>
            </form>
            <div className="mini-segmented" aria-label="Author discovery sort">
              {creatorDiscoverySortOptions.map((option) => {
                const Icon = option.icon;
                return (
                  <button
                    className={classNames(creatorSort === option.value && "is-active")}
                    type="button"
                    key={option.value}
                    onClick={() => setCreatorSort(option.value)}
                  >
                    <Icon size={15} />
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
          {novelDiscoverySummaryStrip}
          <MatureAccessNotice
            matureAccess={data?.matureAccess ?? null}
            onLogin={onAuthRequired}
            onPrivacySecurity={onPrivacySecurity}
          />
          {creatorMessage ? <p className="empty-feed">{creatorMessage}</p> : null}
          <div className="creator-discovery-grid novel-creator-grid" aria-live="polite">
            {visibleCreatorItems.map(({ creator, authorNovels, latestNovelAt }) => {
              const ownProfile = currentUser?.username.toLowerCase() === creator.handle.toLowerCase();
              return (
                <article className="creator-discovery-card novel-creator-card" key={creator.id}>
                  <button className="creator-discovery-main" type="button" onClick={() => onOpenProfile(creator.handle)}>
                    {creator.avatarUrl ? (
                      <img className="creator-discovery-avatar" src={creator.avatarUrl} alt="" />
                    ) : (
                      <DefaultAvatar className="creator-discovery-avatar creator-discovery-avatar-fallback" name={creator.displayName} />
                    )}
                    <span className="creator-discovery-copy">
                      <strong>{creator.displayName}</strong>
                      <small>@{creator.handle}</small>
                      <span>{creator.bio || "Author publishing novels on NEHub."}</span>
                    </span>
                  </button>
                  <div className="creator-discovery-previews novel-creator-previews">
                    {authorNovels.slice(0, 4).length > 0 ? (
                      authorNovels.slice(0, 4).map((novel) => (
                        <button
                          className="creator-preview-tile novel-preview-tile"
                          type="button"
                          key={novel.id}
                          onClick={() => onOpenNovel(novel.id)}
                          title={novel.title}
                          style={{ "--novel-cover": novel.coverColor } as CSSProperties}
                        >
                          <NotebookText size={18} />
                        </button>
                      ))
                    ) : (
                      <span className="creator-preview-empty">
                        <NotebookText size={20} />
                      </span>
                    )}
                  </div>
                  <div className="creator-discovery-meta">
                    <span>{formatCount(creator.followerCount)} followers</span>
                    <span>{formatCount(authorNovels.length)} novels</span>
                    {latestNovelAt ? <span>Active {dateFormat.format(new Date(latestNovelAt))}</span> : null}
                  </div>
                  <div className="creator-discovery-actions">
                    <button
                      className="secondary-button"
                      type="button"
                      onClick={() => onOpenProfile(creator.handle)}
                    >
                      <UserRound size={16} />
                      Profile
                    </button>
                    <button
                      className={classNames("secondary-button", creator.following && "is-active")}
                      type="button"
                      onClick={() =>
                        ownProfile ? onOpenProfile(creator.handle) : void handleCreatorFollow(creator.handle)
                      }
                      disabled={followingBusy === creator.handle}
                    >
                      <UserPlus size={16} />
                      {ownProfile
                        ? "You"
                        : followingBusy === creator.handle
                          ? "Saving"
                          : creator.following
                            ? "Following"
                            : "Follow"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      ) : isTagSection ? (
        <div className="tag-row novel-tag-browser" aria-live="polite" aria-label="Novel tags">
          {(data?.tags ?? []).map((tag) => (
            <span className="tag-control novel-tag-control" key={tag.name}>
              <button
                className={classNames("tag-pill novel-tag-pill", activeTag === tag.name && "is-active")}
                type="button"
                onClick={() => {
                  onTagFilterChange(activeTag === tag.name ? "" : tag.name);
                  onOpenSection("novels");
                }}
              >
                #{tag.name}
                <span>{formatCount(tag.count)}</span>
              </button>
              <span className="tag-follow-button is-active" aria-label={`Following #${tag.name}`}>
                <Bell size={13} />
              </span>
            </span>
          ))}
        </div>
      ) : isCollectionSection ? (
        <>
          <div className="collection-discovery-toolbar">
            <form className="collection-discovery-search novel-collection-search" onSubmit={handleShelfSearchSubmit}>
              <Search size={18} />
              <input
                value={shelfSearchInput}
                onChange={(event) => setShelfSearchInput(event.target.value)}
                placeholder="Search shelves"
                type="search"
                disabled={!currentUser}
              />
              <button className="secondary-button" type={currentUser ? "submit" : "button"} onClick={currentUser ? undefined : onAuthRequired}>
                {currentUser ? "Search" : "Sign in"}
              </button>
            </form>
            <div className="mini-segmented" aria-label="Reading shelf view">
              {collectionDiscoverySortOptions.map((option) => {
                const Icon = option.icon;
                return (
                  <button
                    className={classNames(shelfSort === option.value && "is-active")}
                    type="button"
                    key={option.value}
                    onClick={() => setShelfSort(option.value)}
                    disabled={!currentUser}
                  >
                    <Icon size={15} />
                    {option.value === "largest" ? "Largest" : "Updated"}
                  </button>
                );
              })}
            </div>
          </div>
          {novelDiscoverySummaryStrip}
          <MatureAccessNotice
            matureAccess={data?.matureAccess ?? null}
            onLogin={onAuthRequired}
            onPrivacySecurity={onPrivacySecurity}
          />
          <div className="collection-folder-grid collection-discovery-grid novel-collection-grid" aria-live="polite">
            {visibleCollections.map((collection) => (
              <article className="collection-discovery-item novel-collection-item" key={collection.id}>
                <button
                  className="collection-folder-card novel-shelf-card"
                  type="button"
                  onClick={() => onOpenCollection(collection.id)}
                >
                  <ReadingShelfPreview readingList={collection} />
                  <span>
                    <strong>{collection.title}</strong>
                    <small>
                      {formatCount(collection.novelCount)} novels · Updated{" "}
                      {dateFormat.format(new Date(collection.updatedAt))}
                    </small>
                  </span>
                  {collection.visibility === "public" ? <Eye size={16} /> : <Lock size={16} />}
                </button>
                <button
                  className="collection-owner-link"
                  type="button"
                  onClick={() => ownerHandle && onOpenProfile(ownerHandle)}
                  disabled={!ownerHandle}
                >
                  <span>{ownerDisplayName.slice(0, 1).toUpperCase()}</span>
                  <strong>{ownerDisplayName}</strong>
                  <small>{ownerHandle ? `@${ownerHandle}` : "Private library"}</small>
                </button>
              </article>
            ))}
          </div>
        </>
      ) : isRankingsSection ? (
        <>
          <MatureAccessNotice
            matureAccess={data?.matureAccess ?? null}
            onLogin={onAuthRequired}
            onPrivacySecurity={onPrivacySecurity}
          />
          <div className="ranking-grid novel-ranking-grid" aria-live="polite">
            {rankingItems.map(({ novel, score }, index) => (
              <article className="ranking-card novel-ranking-card" key={novel.id}>
                <div className="ranking-card-rank">
                  <Trophy size={18} />
                  #{index + 1}
                  <span>{formatCount(score || novel.likeCount)} reads</span>
                </div>
                <NovelCard
                  novel={novel}
                  index={index}
                  rankingPosition={index + 1}
                  onOpenNovel={onOpenNovel}
                  onOpenProfile={onOpenProfile}
                />
              </article>
            ))}
          </div>
          {rankingItems.length === 0 && sectionNovels.length > 0 ? (
            <div className="ranking-grid novel-ranking-grid" aria-live="polite">
              {sectionNovels.map((novel, index) => (
                <article className="ranking-card novel-ranking-card" key={novel.id}>
                  <div className="ranking-card-rank">
                    <Trophy size={18} />
                    #{index + 1}
                    <span>{formatCount(novel.likeCount)} likes</span>
                  </div>
                  <NovelCard
                    novel={novel}
                    index={index}
                    rankingPosition={index + 1}
                    onOpenNovel={onOpenNovel}
                    onOpenProfile={onOpenProfile}
                  />
                </article>
              ))}
            </div>
          ) : null}
        </>
      ) : (
        <div className="novel-grid" aria-live="polite">
          {sectionNovels.map((novel, index) => (
            <NovelCard
              key={novel.id}
              novel={novel}
              index={index}
              onOpenNovel={onOpenNovel}
              onOpenProfile={onOpenProfile}
            />
          ))}
        </div>
      )}

      {!data ? <p className="empty-feed">Loading novels.</p> : null}
      {data && visibleCount === 0 ? (
        <p className="empty-feed">{emptyTitle}</p>
      ) : null}
      </section>
      {novelRightRail}
    </>
  );
}
