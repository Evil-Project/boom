import { useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  Bookmark,
  Calendar,
  Heart,
  LogIn,
  MessageCircle,
  NotebookText,
  Sparkles,
  TrendingUp
} from "lucide-react";
import type {
  AuthUser,
  CreatorNovelAnalyticsResponse
} from "../../../shared/types";
import { MetricTile } from "../../components/MetricTile";
import {
  apiFetch,
  classNames,
  dateFormat,
  formatCount,
  fullDateFormat,
  readJsonResponse
} from "../../lib";
import {
  type CreatorAnalyticsPageProps,
  type RouteContext
} from "../../shared";

type AnalyticsAuthCardProps = {
  context: RouteContext;
  onAuthRequired: () => void;
};

function AnalyticsAuthCard({ context, onAuthRequired }: AnalyticsAuthCardProps) {
  const novelContext = context === "novels";
  return (
    <div className={classNames("analytics-auth-card", novelContext && "novel-analytics-auth-card")}>
      <span className="analytics-auth-icon" aria-hidden="true">
        {novelContext ? <NotebookText size={24} /> : <BarChart3 size={24} />}
      </span>
      <div>
        <p className="eyebrow">{novelContext ? "Novel studio" : "Creator studio"}</p>
        <h1>{novelContext ? "Track your reader signals" : "Track your artwork signals"}</h1>
        <p>
          {novelContext
            ? "Sign in to see reads, bookmarks, comments, and top-performing stories in one compact studio."
            : "Sign in to see views, reactions, followers, and top-performing artwork in one compact studio."}
        </p>
      </div>
      <div className="analytics-auth-strip" aria-label="Creator studio preview">
        <span>
          <TrendingUp size={15} />
          <small>Trend</small>
          <strong>30 days</strong>
        </span>
        <span>
          <Heart size={15} />
          <small>Signals</small>
          <strong>Live</strong>
        </span>
        <span>
          <Sparkles size={15} />
          <small>Ranking</small>
          <strong>Top work</strong>
        </span>
      </div>
      <button className="primary-button" type="button" onClick={onAuthRequired}>
        <LogIn size={17} />
        Sign in
      </button>
    </div>
  );
}

type AnalyticsNovelRowProps = {
  item: CreatorNovelAnalyticsResponse["topNovels"][number];
};

function AnalyticsNovelRow({ item }: AnalyticsNovelRowProps) {
  const novel = item.novel;
  return (
    <a className="analytics-artwork-row analytics-novel-row" href={`/novels/${encodeURIComponent(novel.id)}`}>
      <span className="recent-novel-mark" style={{ background: novel.coverColor }}>
        {novel.title.slice(0, 1).toUpperCase()}
      </span>
      <span>
        <strong>{novel.title}</strong>
        <small>
          {formatCount(novel.viewCount)} reads · {formatCount(novel.wordCount)} words
        </small>
      </span>
      <span className="analytics-artwork-score">
        <strong>{item.engagementRate}%</strong>
        <small>engaged</small>
      </span>
    </a>
  );
}

export function NovelAnalyticsPage({
  currentUser,
  onAuthRequired
}: Omit<CreatorAnalyticsPageProps, "context" | "onOpenArtwork">) {
  const [data, setData] = useState<CreatorNovelAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!currentUser) {
      setData(null);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setMessage("");
    apiFetch("/api/analytics/novels", {
      credentials: "include",
      signal: controller.signal
    })
      .then(async (response) => {
        const payload = await readJsonResponse<CreatorNovelAnalyticsResponse | { message?: string }>(
          response,
          "Novel analytics could not be loaded."
        );
        if (!response.ok || !("summary" in payload)) {
          throw new Error(
            ("message" in payload ? payload.message : undefined) ?? "Novel analytics could not be loaded."
          );
        }
        return payload;
      })
      .then((payload) => {
        if (!controller.signal.aborted) {
          setData(payload);
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setMessage(error instanceof Error ? error.message : "Novel analytics could not be loaded.");
        setData(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
    return () => {
      controller.abort();
    };
  }, [currentUser?.id]);

  if (!currentUser) {
    return (
      <section className="content-main analytics-page novel-dedicated-page novel-analytics-page">
        <AnalyticsAuthCard context="novels" onAuthRequired={onAuthRequired} />
      </section>
    );
  }

  const summary = data?.summary;
  const showInitialLoading = loading && !data;
  const showContent = Boolean(data && !message);
  const maxDailyInteractions = Math.max(
    1,
    ...(data?.daily ?? []).map((day) => day.likes + day.bookmarks + day.comments)
  );
  const totalInteractions =
    (summary?.likes ?? 0) + (summary?.bookmarks ?? 0) + (summary?.comments ?? 0);
  const overallEngagement =
    Math.round((totalInteractions / Math.max(1, summary?.totalReads ?? 0)) * 1000) / 10;
  const topNovel = data?.topNovels[0]?.novel ?? data?.recentNovels[0]?.novel ?? null;

  return (
    <section className="content-main analytics-page novel-dedicated-page novel-analytics-page">
      <div className="settings-heading analytics-heading">
        <div>
          <p className="eyebrow">Novel studio</p>
          <h1>Novel performance</h1>
          <p>
            {data
              ? `${formatCount(summary?.totalReads ?? 0)} lifetime reads across ${formatCount(summary?.publishedNovels ?? 0)} published works.`
              : "Loading performance signals for your novels."}
          </p>
        </div>
        <button className="secondary-button" type="button" onClick={() => window.location.reload()}>
          <Activity size={16} />
          Refresh
        </button>
      </div>

      {showInitialLoading ? <p className="empty-feed">Loading novel analytics.</p> : null}
      {message ? <p className="empty-feed">{message}</p> : null}

      {showContent ? (
        <>
          <div className="analytics-studio-strip" aria-label="Novel studio summary">
            <span>
              <TrendingUp size={17} />
              <strong>{formatCount(summary?.reads30d ?? 0)}</strong>
              <small>30-day reads</small>
            </span>
            <span>
              <Heart size={17} />
              <strong>{formatCount(totalInteractions)}</strong>
              <small>total reactions</small>
            </span>
            <span>
              <NotebookText size={17} />
              <strong>{topNovel?.title ?? "No top novel yet"}</strong>
              <small>{topNovel ? "top signal" : "publish to rank"}</small>
            </span>
            <span>
              <Calendar size={17} />
              <strong>{data ? dateFormat.format(new Date(data.generatedAt)) : "Pending"}</strong>
              <small>last generated</small>
            </span>
          </div>

          <div className="analytics-summary-grid">
            <MetricTile label="Total reads" value={formatCount(summary?.totalReads ?? 0)} />
            <MetricTile label="Words" value={formatCount(summary?.words ?? 0)} />
            <MetricTile label="Followers" value={formatCount(summary?.followers ?? 0)} />
            <MetricTile label="Engagement" value={`${overallEngagement}%`} />
            <MetricTile label="Published novels" value={formatCount(summary?.publishedNovels ?? 0)} />
            <MetricTile label="Drafts" value={formatCount(summary?.draftNovels ?? 0)} />
          </div>

          <div className="analytics-grid">
            <section className="dashboard-panel analytics-trend-panel">
              <div className="panel-title">
                <BarChart3 size={18} />
                30-day interactions
              </div>
              <div className="analytics-bars" aria-label="Novel interactions by day">
                {(data?.daily ?? []).map((day) => {
                  const interactions = day.likes + day.bookmarks + day.comments;
                  const height = Math.max(4, Math.round((interactions / maxDailyInteractions) * 100));
                  return (
                    <span className="analytics-bar-wrap" key={day.date}>
                      <span
                        className="analytics-bar"
                        style={{ height: `${height}%` }}
                        title={`${day.date}: ${formatCount(interactions)} interactions`}
                      />
                      <small>{new Date(`${day.date}T00:00:00.000Z`).getUTCDate()}</small>
                    </span>
                  );
                })}
              </div>
              <div className="analytics-day-totals">
                <span>
                  <Heart size={14} />
                  {formatCount((data?.daily ?? []).reduce((total, day) => total + day.likes, 0))} likes
                </span>
                <span>
                  <Bookmark size={14} />
                  {formatCount((data?.daily ?? []).reduce((total, day) => total + day.bookmarks, 0))} bookmarks
                </span>
                <span>
                  <MessageCircle size={14} />
                  {formatCount((data?.daily ?? []).reduce((total, day) => total + day.comments, 0))} comments
                </span>
              </div>
            </section>

            <section className="dashboard-panel analytics-list-panel">
              <div className="panel-title">
                <TrendingUp size={18} />
                Top novels
              </div>
              {(data?.topNovels ?? []).map((item) => (
                <AnalyticsNovelRow item={item} key={item.novel.id} />
              ))}
              {data && data.topNovels.length === 0 ? (
                <p className="muted">Post a novel to start collecting analytics.</p>
              ) : null}
            </section>

            <section className="dashboard-panel analytics-list-panel">
              <div className="panel-title">
                <Calendar size={18} />
                Recent novels
              </div>
              {(data?.recentNovels ?? []).map((item) => (
                <AnalyticsNovelRow item={item} key={item.novel.id} />
              ))}
              {data && data.recentNovels.length === 0 ? (
                <p className="muted">No recent novels yet.</p>
              ) : null}
            </section>
          </div>
        </>
      ) : null}

      {data ? (
        <p className="analytics-footnote">
          Updated {fullDateFormat.format(new Date(data.generatedAt))}. Daily trend tracks likes,
          bookmarks, and comments; read totals are lifetime aggregate counts.
        </p>
      ) : null}
    </section>
  );
}
