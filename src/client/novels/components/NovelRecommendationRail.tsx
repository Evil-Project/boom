import type { CSSProperties } from "react";
import {
  Activity,
  Heart,
  ImageUp,
  MessageCircle,
  NotebookText,
  Sparkles,
  Trophy,
  UserPlus,
  UserRound
} from "lucide-react";
import type {
  ActivityItem,
  ActivityResponse,
  Artwork,
  NovelRankingResponse,
  RankingPeriod
} from "../../../shared/types";
import { classNames, dateFormat, formatCount } from "../../lib";

type ActivityRowProps = {
  item: ActivityItem;
  onOpenArtwork: (artwork: Artwork) => void;
  onOpenNovel?: (novelId: string) => void;
  onOpenProfile: (username: string) => void;
};

function ActivityRow({ item, onOpenArtwork, onOpenNovel, onOpenProfile }: ActivityRowProps) {
  const Icon =
    item.type === "publish"
      ? ImageUp
      : item.type === "like"
        ? Heart
        : item.type === "comment"
          ? MessageCircle
          : UserPlus;
  const actorLabel = item.actor.username || item.actor.displayName;
  const targetTitle =
    item.artwork?.title ?? item.novel?.title ?? item.targetUser?.displayName ?? "NEHub";
  const typeLabel =
    item.type === "publish"
      ? "posted"
      : item.type === "like"
        ? "liked"
        : item.type === "comment"
          ? "commented"
          : "followed";

  return (
    <article className="activity-row">
      <button
        className="activity-avatar"
        type="button"
        onClick={() => onOpenProfile(actorLabel)}
        aria-label={`Open ${item.actor.displayName}`}
      >
        {item.actor.avatarUrl ? <img src={item.actor.avatarUrl} alt="" /> : <span><UserRound size={16} /></span>}
      </button>
      <div className="activity-copy">
        <button className="activity-line" type="button" onClick={() => onOpenProfile(actorLabel)}>
          <Icon size={14} />
          <strong>{item.actor.displayName}</strong>
          <span>{typeLabel}</span>
        </button>
        {item.artwork ? (
          <button
            className="activity-artwork"
            type="button"
            onClick={() => onOpenArtwork(item.artwork as Artwork)}
          >
            <span>{item.message}</span>
            <img
              src={item.artwork.thumbnailUrl}
              alt=""
              loading="lazy"
              decoding="async"
            />
          </button>
        ) : item.novel ? (
          <button
            className="activity-artwork activity-novel"
            type="button"
            onClick={() => onOpenNovel?.(item.novel?.id ?? "")}
          >
            <span>{item.message}</span>
            <span className="activity-novel-mark" style={{ background: item.novel.coverColor }}>
              {item.novel.title.slice(0, 1).toUpperCase()}
            </span>
          </button>
        ) : (
          <p>{item.message}</p>
        )}
        {item.targetUser ? (
          <button
            className="activity-target"
            type="button"
            onClick={() => onOpenProfile(item.targetUser?.username ?? "")}
          >
            @{item.targetUser.username}
          </button>
        ) : null}
        <div className="activity-meta-line">
          <small>{dateFormat.format(new Date(item.createdAt))}</small>
          <span title={targetTitle}>{targetTitle}</span>
        </div>
      </div>
    </article>
  );
}

type ActivityPanelProps = {
  data: ActivityResponse | null;
  onOpenArtwork: (artwork: Artwork) => void;
  onOpenNovel?: (novelId: string) => void;
  onOpenProfile: (username: string) => void;
};

function ActivityPanel({ data, onOpenArtwork, onOpenNovel, onOpenProfile }: ActivityPanelProps) {
  const activities = data?.activities ?? [];
  const label = data?.scope === "following" ? "Following pulse" : "Community pulse";
  const latestActivity = activities[0]?.createdAt ?? null;

  return (
    <section className="side-panel activity-panel">
      <div className="panel-title activity-panel-title">
        <span>
          <Activity size={18} />
          {label}
        </span>
        <small>{formatCount(activities.length)} live</small>
      </div>
      <div className="activity-transmission-card" aria-label="Activity summary">
        <span className="activity-transmission-icon">
          <Sparkles size={17} />
        </span>
        <span>
          <small>Latest transmissions</small>
          <strong>{latestActivity ? dateFormat.format(new Date(latestActivity)) : "Waiting"}</strong>
        </span>
      </div>
      {!data ? <p className="muted">Loading activity.</p> : null}
      {activities.length > 0 ? (
        <div className="activity-list">
          {activities.map((item) => (
            <ActivityRow
              item={item}
              key={item.id}
              onOpenArtwork={onOpenArtwork}
              onOpenNovel={onOpenNovel}
              onOpenProfile={onOpenProfile}
            />
          ))}
        </div>
      ) : null}
      {data && activities.length === 0 ? (
        <div className="activity-empty-card">
          <span className="activity-empty-icon" aria-hidden="true">
            <UserPlus size={18} strokeWidth={2.6} />
          </span>
          <span>
            {data.scope === "following"
              ? "Follow creators to build your activity feed."
              : "No public activity yet."}
          </span>
        </div>
      ) : null}
    </section>
  );
}

export type NovelRecommendationRailProps = {
  activityData: ActivityResponse | null;
  className?: string;
  rankingItems: NovelRankingResponse["rankings"];
  rankingPeriod: RankingPeriod;
  onRankingPeriodChange: (period: RankingPeriod) => void;
  onOpenArtwork: (artwork: Artwork) => void;
  onOpenNovel: (novelId: string) => void;
  onOpenProfile: (username: string) => void;
};

export function NovelRecommendationRail({
  activityData,
  className,
  rankingItems,
  rankingPeriod,
  onRankingPeriodChange,
  onOpenArtwork,
  onOpenNovel,
  onOpenProfile
}: NovelRecommendationRailProps) {
  const topNovelRanking = rankingItems[0] ?? null;
  const topNovelRankingScore = topNovelRanking?.score || topNovelRanking?.novel.likeCount || 0;

  return (
    <aside className={classNames("right-rail novel-right-rail", className)} aria-label="Novel recommendations">
      <section className="side-panel ranking-panel">
        <div className="panel-title ranking-title">
          <span>
            <Trophy size={18} />
            Ranking
          </span>
          <div className="mini-segmented" aria-label="Novel rail ranking period">
            {(["daily", "weekly"] as RankingPeriod[]).map((period) => (
              <button
                className={classNames(rankingPeriod === period && "is-active")}
                key={period}
                type="button"
                onClick={() => onRankingPeriodChange(period)}
              >
                {period === "daily" ? "Day" : "Week"}
              </button>
            ))}
          </div>
        </div>
        <div className="rail-summary-card ranking-summary-card" aria-label="Novel ranking summary">
          <span className="rail-summary-icon">
            <Trophy size={17} />
          </span>
          <span>
            <small>{rankingPeriod === "weekly" ? "Weekly top read" : "Daily top read"}</small>
            <strong>{topNovelRanking ? topNovelRanking.novel.title : "Awaiting scores"}</strong>
          </span>
          <em>{formatCount(topNovelRankingScore)} pts</em>
        </div>
        {rankingItems.slice(0, 5).map(({ novel, score }, index) => (
          <button
            className="ranking-row novel-ranking-row"
            key={novel.id}
            type="button"
            onClick={() => onOpenNovel(novel.id)}
          >
            <span className="rank-number">{index + 1}</span>
            <span className="novel-ranking-row-cover" style={{ "--novel-cover": novel.coverColor } as CSSProperties}>
              <NotebookText size={15} />
            </span>
            <span>
              <strong>{novel.title}</strong>
              <small>{formatCount(score || novel.likeCount)} pts · {formatCount(novel.readMinutes)} min</small>
            </span>
          </button>
        ))}
        {rankingItems.length === 0 ? (
          <div className="rail-empty-card">
            <Sparkles size={16} />
            <span>No ranked novels yet.</span>
          </div>
        ) : null}
      </section>

      <ActivityPanel
        data={activityData}
        onOpenArtwork={onOpenArtwork}
        onOpenNovel={onOpenNovel}
        onOpenProfile={onOpenProfile}
      />
    </aside>
  );
}
