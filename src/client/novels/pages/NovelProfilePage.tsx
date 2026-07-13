import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  AtSign,
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  Flag,
  FolderOpen,
  Heart,
  KeyRound,
  ListOrdered,
  Lock,
  LogIn,
  NotebookText,
  Shield,
  UserCog,
  UserPlus,
  UserRound
} from "lucide-react";
import type {
  AuthUser,
  BlockResponse,
  Creator,
  FollowListMode,
  FollowResponse,
  NovelProfileResponse,
  NovelProfileSection,
  ProfileFollowListResponse,
  ReportReason,
  ReportResponse
} from "../../../shared/types";
import { DefaultAvatar } from "../../components/DefaultAvatar";
import {
  apiFetch,
  classNames,
  csrfHeaderName,
  dateFormat,
  formatCount,
  fullDateFormat,
  readJsonResponse
} from "../../lib";
import {
  type ProfilePageProps,
  ProfileFeedbackNotice,
  MatureAccessNotice,
  TurnstileWidget,
  reportReasonOptions
} from "../../shared";
import { NovelCard } from "../components/NovelCard";
import type { NovelProfileTab } from "../types";

export function NovelProfilePage({
  username,
  csrfToken,
  siteKey,
  currentUser,
  onAuthRequired,
  onOpenCollection,
  onOpenNovel,
  onOpenProfile,
  onOpenPrivacySecurity,
  onOpenProfileSettings,
  onOpenSeries
}: Omit<ProfilePageProps, "context" | "onBookmark" | "onSelectArtwork">) {
  const [profileData, setProfileData] = useState<NovelProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [activeTab, setActiveTab] = useState<NovelProfileTab>("novels");
  const [followingBusy, setFollowingBusy] = useState(false);
  const [blockingBusy, setBlockingBusy] = useState(false);
  const [profilePageLoading, setProfilePageLoading] = useState(false);
  const [profileRevision, setProfileRevision] = useState(0);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<ReportReason>("spam");
  const [reportDetails, setReportDetails] = useState("");
  const [reportTurnstileToken, setReportTurnstileToken] = useState("");
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [followListMode, setFollowListMode] = useState<FollowListMode | null>(null);
  const [followListData, setFollowListData] = useState<ProfileFollowListResponse | null>(null);
  const [followListLoading, setFollowListLoading] = useState(false);
  const [followListLoadingMore, setFollowListLoadingMore] = useState(false);
  const [followListMessage, setFollowListMessage] = useState("");
  const [followListBusyUser, setFollowListBusyUser] = useState("");
  const [copiedUsername, setCopiedUsername] = useState(false);
  const copiedUsernameTimer = useRef<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setMessage("");
    setProfileData(null);
    setActiveTab("novels");
    setFollowListMode(null);
    setFollowListData(null);
    setFollowListMessage("");
    if (copiedUsernameTimer.current !== null) {
      window.clearTimeout(copiedUsernameTimer.current);
      copiedUsernameTimer.current = null;
    }
    setCopiedUsername(false);

    if (!username) {
      setLoading(false);
      setMessage("User not found.");
      return () => {
        controller.abort();
      };
    }

    apiFetch(`/api/users/${encodeURIComponent(username)}/novel-profile`, {
      credentials: "include",
      signal: controller.signal
    })
      .then(async (response) => {
        const payload = await readJsonResponse<NovelProfileResponse | { message?: string }>(
          response,
          "Novel profile could not be loaded."
        );
        if (!response.ok || !("profile" in payload)) {
          throw new Error(
            ("message" in payload ? payload.message : undefined) ?? "Novel profile could not be loaded."
          );
        }
        return payload;
      })
      .then((payload) => {
        if (!controller.signal.aborted) {
          setProfileData(payload);
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setMessage(error instanceof Error ? error.message : "Novel profile could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [currentUser?.id, profileRevision, username]);

  useEffect(
    () => () => {
      if (copiedUsernameTimer.current !== null) {
        window.clearTimeout(copiedUsernameTimer.current);
      }
    },
    []
  );

  useEffect(() => {
    if (!followListMode || !username) {
      setFollowListData(null);
      return;
    }

    const controller = new AbortController();
    setFollowListLoading(true);
    setFollowListMessage("");
    setFollowListData(null);
    const params = new URLSearchParams({ mode: followListMode, limit: "24" });
    apiFetch(`/api/users/${encodeURIComponent(username)}/follows?${params.toString()}`, {
      credentials: "include",
      signal: controller.signal
    })
      .then(async (response) => {
        const payload = await readJsonResponse<ProfileFollowListResponse | { message?: string }>(
          response,
          "Follow list could not be loaded."
        );
        if (!response.ok || !("users" in payload)) {
          throw new Error(
            ("message" in payload ? payload.message : undefined) ?? "Follow list could not be loaded."
          );
        }
        return payload;
      })
      .then((payload) => {
        if (!controller.signal.aborted) {
          setFollowListData(payload);
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setFollowListMessage(
          error instanceof Error ? error.message : "Follow list could not be loaded."
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setFollowListLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [currentUser?.id, followListMode, username]);

  const profile = profileData?.profile;
  const stats = profileData?.stats;
  const ownProfile = Boolean(profile?.ownProfile);
  const profileVisibilityMeta = profile
    ? profile.profileVisibility === "members"
      ? { label: "Members only", icon: UserRound, tone: "members" }
      : profile.profileVisibility === "private"
        ? { label: "Private", icon: Lock, tone: "private" }
        : { label: "Public", icon: Eye, tone: "public" }
    : null;
  const ProfileVisibilityIcon = profileVisibilityMeta?.icon;
  const tabs: Array<{ id: NovelProfileTab; label: string; count: number; icon: typeof NotebookText }> = stats
    ? [
        { id: "novels", label: "Novels", count: stats.novels, icon: NotebookText },
        { id: "public", label: "Public reads", count: stats.publicBookmarks, icon: Bookmark },
        { id: "readingLists", label: "Shelves", count: stats.publicReadingLists, icon: FolderOpen },
        { id: "series", label: "Serials", count: stats.publicSeries, icon: ListOrdered },
        ...(ownProfile
          ? [
              {
                id: "private" as const,
                label: "Private reads",
                count: stats.privateBookmarks,
                icon: Lock
              }
            ]
          : [])
      ]
    : [];
  const visibleNovels =
    activeTab === "public"
      ? profileData?.publicBookmarks ?? []
      : activeTab === "private"
        ? profileData?.privateBookmarks ?? []
        : profileData?.novels ?? [];
  const visibleReadingLists = activeTab === "readingLists" ? profileData?.publicReadingLists ?? [] : [];
  const visibleSeries = activeTab === "series" ? profileData?.publicSeries ?? [] : [];
  const activeSection: NovelProfileSection =
    activeTab === "public"
      ? "publicBookmarks"
      : activeTab === "private"
        ? "privateBookmarks"
        : activeTab === "readingLists"
          ? "publicReadingLists"
          : activeTab === "series"
            ? "publicSeries"
            : "novels";
  const activeNextCursor = profileData?.nextCursors[activeSection] ?? null;

  const handleCopyUsername = async () => {
    if (!profile) {
      return;
    }
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(profile.username);
      } else {
        const input = document.createElement("textarea");
        input.value = profile.username;
        input.setAttribute("readonly", "");
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.appendChild(input);
        input.select();
        document.execCommand("copy");
        input.remove();
      }
      if (copiedUsernameTimer.current !== null) {
        window.clearTimeout(copiedUsernameTimer.current);
      }
      setCopiedUsername(true);
      copiedUsernameTimer.current = window.setTimeout(() => {
        setCopiedUsername(false);
        copiedUsernameTimer.current = null;
      }, 1600);
    } catch {
      setMessage("Username could not be copied.");
    }
  };

  const handleLoadMoreFollowList = async () => {
    if (!followListMode || !followListData?.nextCursor) {
      return;
    }
    setFollowListLoadingMore(true);
    setFollowListMessage("");
    const params = new URLSearchParams({
      mode: followListMode,
      cursor: followListData.nextCursor,
      limit: "24"
    });
    try {
      const response = await apiFetch(
        `/api/users/${encodeURIComponent(username)}/follows?${params.toString()}`,
        { credentials: "include" }
      );
      const payload = await readJsonResponse<ProfileFollowListResponse | { message?: string }>(
        response,
        "Follow list could not be loaded."
      );
      if (!response.ok || !("users" in payload)) {
        throw new Error(
          ("message" in payload ? payload.message : undefined) ?? "Follow list could not be loaded."
        );
      }
      setFollowListData((current) =>
        current
          ? {
              ...payload,
              users: [...current.users, ...payload.users]
            }
          : payload
      );
    } catch (error) {
      setFollowListMessage(
        error instanceof Error ? error.message : "Follow list could not be loaded."
      );
    } finally {
      setFollowListLoadingMore(false);
    }
  };

  const handleFollowListToggle = async (creator: Creator) => {
    if (!currentUser) {
      onAuthRequired();
      return;
    }
    const ownCreator = currentUser.username.toLowerCase() === creator.handle.toLowerCase();
    if (ownCreator) {
      onOpenProfile(creator.handle);
      return;
    }
    setFollowListBusyUser(creator.handle);
    setFollowListMessage("");
    try {
      const response = await apiFetch(`/api/users/${encodeURIComponent(creator.handle)}/follow`, {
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
      setFollowListData((current) =>
        current
          ? {
              ...current,
              users:
                current.profile.ownProfile && current.mode === "following" && !payload.following
                  ? current.users.filter((item) => item.creator.id !== creator.id)
                  : current.users.map((item) =>
                      item.creator.id === creator.id
                        ? {
                            ...item,
                            creator: {
                              ...item.creator,
                              following: payload.following,
                              followerCount: payload.followerCount
                            }
                          }
                        : item
                    ),
              totalCount:
                current.profile.ownProfile && current.mode === "following" && !payload.following
                  ? Math.max(current.totalCount - 1, 0)
                  : current.totalCount
            }
          : current
      );
      setFollowListMessage(payload.message);
    } catch (error) {
      setFollowListMessage(error instanceof Error ? error.message : "Follow action failed.");
    } finally {
      setFollowListBusyUser("");
    }
  };

  const handleLoadMoreProfile = async () => {
    if (!profileData || !activeNextCursor) {
      return;
    }
    setProfilePageLoading(true);
    setMessage("");
    const params = new URLSearchParams({
      section: activeSection,
      cursor: activeNextCursor
    });
    try {
      const response = await apiFetch(
        `/api/users/${encodeURIComponent(username)}/novel-profile?${params.toString()}`,
        { credentials: "include" }
      );
      const payload = await readJsonResponse<NovelProfileResponse | { message?: string }>(
        response,
        "Novel profile page could not be loaded."
      );
      if (!response.ok || !("profile" in payload)) {
        throw new Error(
          ("message" in payload ? payload.message : undefined) ?? "Novel profile page could not be loaded."
        );
      }
      setProfileData((current) => {
        if (!current) {
          return payload;
        }
        const mergedProfile = {
          profile: payload.profile,
          matureAccess: payload.matureAccess,
          novels: activeSection === "novels" ? [...current.novels, ...payload.novels] : current.novels,
          publicBookmarks:
            activeSection === "publicBookmarks"
              ? [...current.publicBookmarks, ...payload.publicBookmarks]
              : current.publicBookmarks,
          privateBookmarks:
            activeSection === "privateBookmarks"
              ? [...current.privateBookmarks, ...payload.privateBookmarks]
              : current.privateBookmarks,
          publicReadingLists:
            activeSection === "publicReadingLists"
              ? [...current.publicReadingLists, ...payload.publicReadingLists]
              : current.publicReadingLists,
          publicSeries:
            activeSection === "publicSeries"
              ? [...current.publicSeries, ...payload.publicSeries]
              : current.publicSeries,
          nextCursors: {
            ...current.nextCursors,
            [activeSection]: payload.nextCursors[activeSection]
          }
        };
        if (payload.statsIncluded) {
          return {
            ...mergedProfile,
            statsIncluded: true as const,
            stats: payload.stats
          };
        }
        if (current.statsIncluded) {
          return {
            ...mergedProfile,
            statsIncluded: true as const,
            stats: current.stats
          };
        }
        return {
          ...mergedProfile,
          statsIncluded: false as const
        };
      });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Novel profile page could not be loaded.");
    } finally {
      setProfilePageLoading(false);
    }
  };

  const handleFollow = async () => {
    if (!currentUser) {
      onAuthRequired();
      return;
    }
    if (!profile) {
      return;
    }
    setFollowingBusy(true);
    setMessage("");
    try {
      const response = await apiFetch(`/api/users/${encodeURIComponent(profile.username)}/follow`, {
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
      setProfileData((current) =>
        current
          ? {
              ...current,
              profile: {
                ...current.profile,
                following: payload.following,
                followerCount: payload.followerCount
              }
            }
          : current
      );
      setMessage(payload.message);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Follow action failed.");
    } finally {
      setFollowingBusy(false);
    }
  };

  const handleBlock = async () => {
    if (!currentUser) {
      onAuthRequired();
      return;
    }
    if (!profile) {
      return;
    }
    setBlockingBusy(true);
    setMessage("");
    try {
      const response = await apiFetch(`/api/users/${encodeURIComponent(profile.username)}/block`, {
        method: "POST",
        credentials: "include",
        headers: csrfToken ? { [csrfHeaderName]: csrfToken } : undefined
      });
      const payload = await readJsonResponse<BlockResponse | { message?: string }>(
        response,
        "Block action failed."
      );
      if (!response.ok || !("blocked" in payload)) {
        throw new Error(payload.message ?? "Block action failed.");
      }
      setProfileData((current) =>
        current
          ? {
              ...current,
              profile: {
                ...current.profile,
                blocked: payload.blocked,
                following: payload.following,
                followerCount: payload.followerCount
              },
              novels: payload.blocked ? [] : current.novels,
              publicBookmarks: payload.blocked ? [] : current.publicBookmarks,
              privateBookmarks: payload.blocked ? [] : current.privateBookmarks,
              publicReadingLists: payload.blocked ? [] : current.publicReadingLists,
              publicSeries: payload.blocked ? [] : current.publicSeries,
              nextCursors: payload.blocked
                ? {
                    novels: null,
                    publicBookmarks: null,
                    privateBookmarks: null,
                    publicReadingLists: null,
                    publicSeries: null
                  }
                : current.nextCursors
            }
          : current
      );
      if (!payload.blocked) {
        setProfileRevision((revision) => revision + 1);
      }
      setMessage(payload.message);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Block action failed.");
    } finally {
      setBlockingBusy(false);
    }
  };

  const handleProfileReport = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!currentUser) {
      onAuthRequired();
      return;
    }
    if (!profile) {
      return;
    }
    setMessage("");
    if (!reportTurnstileToken) {
      setMessage("Complete the check first.");
      return;
    }
    setReportSubmitting(true);
    try {
      const response = await apiFetch(`/api/users/${encodeURIComponent(profile.username)}/report`, {
        method: "POST",
        credentials: "include",
        headers: {
          "content-type": "application/json",
          ...(csrfToken ? { [csrfHeaderName]: csrfToken } : {})
        },
        body: JSON.stringify({
          reason: reportReason,
          details: reportDetails,
          turnstileToken: reportTurnstileToken
        })
      });
      const payload = await readJsonResponse<ReportResponse | { message?: string }>(
        response,
        "Profile report failed."
      );
      if (!response.ok || !("report" in payload)) {
        throw new Error(payload.message ?? "Profile report failed.");
      }
      setReportOpen(false);
      setReportReason("spam");
      setReportDetails("");
      setReportTurnstileToken("");
      setMessage(payload.message);
      window.turnstile?.reset();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Profile report failed.");
      setReportTurnstileToken("");
      window.turnstile?.reset();
    } finally {
      setReportSubmitting(false);
    }
  };

  return (
    <section className="content-main profile-page novel-dedicated-page novel-profile-page">
      {loading ? <p className="empty-feed">Loading novel profile.</p> : null}
      {message ? <ProfileFeedbackNotice message={message} /> : null}
      {profile && profileData && stats ? (
        <>
          <div className="profile-hero">
            {profile.avatarUrl ? (
              <img className="profile-avatar" src={profile.avatarUrl} alt="" />
            ) : (
              <DefaultAvatar className="profile-avatar profile-avatar-fallback" name={profile.displayName} />
            )}
            <div className="profile-copy">
              <p className="eyebrow">Novel profile</p>
              <h1>{profile.displayName}</h1>
              <button
                className={classNames("profile-handle", copiedUsername && "is-copied")}
                type="button"
                title={copiedUsername ? "Username copied" : "Copy username"}
                aria-label={`Copy username ${profile.username}`}
                onClick={() => void handleCopyUsername()}
              >
                <span className="profile-handle-main">
                  <AtSign size={14} />
                  <span>{profile.username}</span>
                </span>
                <span className="profile-handle-action" aria-hidden="true">
                  {copiedUsername ? <Check size={14} /> : <Copy size={14} />}
                </span>
              </button>
              {profile.websiteUrl || (ownProfile && profileVisibilityMeta && ProfileVisibilityIcon) ? (
                <div className="profile-links">
                  {profile.websiteUrl ? (
                    <a className="profile-website" href={profile.websiteUrl} target="_blank" rel="noreferrer">
                      <ExternalLink size={14} />
                      <span>Website</span>
                    </a>
                  ) : null}
                  {ownProfile && profileVisibilityMeta && ProfileVisibilityIcon ? (
                    <span className={`profile-visibility-badge is-${profileVisibilityMeta.tone}`}>
                      <ProfileVisibilityIcon size={14} />
                      <span>{profileVisibilityMeta.label}</span>
                    </span>
                  ) : null}
                </div>
              ) : null}
              {profile.bio ? <p>{profile.bio}</p> : null}
              <div className="profile-meta">
                <button
                  className={classNames(followListMode === "followers" && "is-active")}
                  type="button"
                  onClick={() => setFollowListMode((current) => (current === "followers" ? null : "followers"))}
                >
                  {formatCount(profile.followerCount)} followers
                </button>
                <button
                  className={classNames(followListMode === "following" && "is-active")}
                  type="button"
                  onClick={() => setFollowListMode((current) => (current === "following" ? null : "following"))}
                >
                  {formatCount(stats.following)} following
                </button>
                <span>{formatCount(stats.totalLikes)} likes</span>
                <span>{formatCount(stats.totalReads)} reads</span>
                <span>{formatCount(stats.totalWords)} words</span>
                {ownProfile && currentUser ? (
                  <span>{formatCount(currentUser.storage.siteCredits)} credits</span>
                ) : null}
                <span>Joined {fullDateFormat.format(new Date(profile.joinedAt))}</span>
              </div>
            </div>
            {ownProfile ? (
              <div className="profile-actions">
                <button className="secondary-button" type="button" onClick={onOpenProfileSettings}>
                  <UserCog size={16} />
                  Edit profile
                </button>
                <button className="secondary-button" type="button" onClick={onOpenPrivacySecurity}>
                  <KeyRound size={16} />
                  Privacy
                </button>
              </div>
            ) : currentUser ? (
              <div className="profile-actions">
                {!profile.blocked ? (
                  <button
                    className={classNames("secondary-button profile-follow-button", profile.following && "is-active")}
                    type="button"
                    onClick={handleFollow}
                    disabled={followingBusy}
                  >
                    <UserPlus size={16} />
                    {followingBusy ? "Saving" : profile.following ? "Following" : "Follow"}
                  </button>
                ) : null}
                <button className="danger-button profile-follow-button" type="button" onClick={handleBlock} disabled={blockingBusy}>
                  <Shield size={16} />
                  {blockingBusy ? "Saving" : profile.blocked ? "Unblock" : "Block"}
                </button>
                {!profile.blocked ? (
                  <button
                    className="secondary-button profile-follow-button"
                    type="button"
                    onClick={() => {
                      setReportOpen((value) => !value);
                      setMessage("");
                      setReportTurnstileToken("");
                    }}
                  >
                    <Flag size={16} />
                    Report
                  </button>
                ) : null}
              </div>
            ) : (
              <button className="secondary-button profile-follow-button" type="button" onClick={onAuthRequired}>
                <LogIn size={16} />
                Sign in
              </button>
            )}
          </div>

          <div className="profile-summary-strip novel-profile-summary-strip" aria-label="Novel profile summary">
            <span>
              <NotebookText size={18} />
              <small>Novels</small>
              <strong>{formatCount(stats.novels)}</strong>
            </span>
            <span>
              <Bookmark size={18} />
              <small>Saved reads</small>
              <strong>{formatCount(stats.publicBookmarks + stats.privateBookmarks)}</strong>
            </span>
            <span>
              <Heart size={18} />
              <small>Likes</small>
              <strong>{formatCount(stats.totalLikes)}</strong>
            </span>
            <span>
              <Eye size={18} />
              <small>Reads</small>
              <strong>{formatCount(stats.totalReads)}</strong>
            </span>
            <span>
              <FileText size={18} />
              <small>Words</small>
              <strong>{formatCount(stats.totalWords)}</strong>
            </span>
          </div>

          {reportOpen && currentUser && !ownProfile ? (
            <form className="report-form profile-report-form" onSubmit={handleProfileReport}>
              <label>
                Reason
                <select value={reportReason} onChange={(event) => setReportReason(event.target.value as ReportReason)}>
                  {reportReasonOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Details
                <textarea
                  value={reportDetails}
                  maxLength={800}
                  rows={3}
                  onChange={(event) => setReportDetails(event.target.value)}
                  placeholder={`Optional context for @${profile.username}`}
                />
              </label>
              <TurnstileWidget siteKey={siteKey} action="report" onToken={setReportTurnstileToken} compact />
              <div className="settings-actions">
                <button className="danger-button" type="submit" disabled={reportSubmitting}>
                  <Flag size={15} />
                  {reportSubmitting ? "Submitting" : "Submit report"}
                </button>
                <button className="secondary-button" type="button" onClick={() => setReportOpen(false)}>
                  Cancel
                </button>
              </div>
            </form>
          ) : null}

          <MatureAccessNotice
            matureAccess={profileData.matureAccess}
            onLogin={onAuthRequired}
            onPrivacySecurity={onOpenPrivacySecurity}
          />

          {followListMode && !profile.blocked ? (
            <section className="profile-follow-panel">
              <div className="profile-follow-heading">
                <div>
                  <p className="eyebrow">{followListMode === "followers" ? "Followers" : "Following"}</p>
                  <h2>
                    {followListLoading
                      ? "Loading"
                      : `${formatCount(followListData?.totalCount ?? 0)} ${
                          followListMode === "followers" ? "followers" : "following"
                        }`}
                  </h2>
                </div>
                <button className="text-button" type="button" onClick={() => setFollowListMode(null)}>
                  Close
                </button>
              </div>
              {followListMessage ? <p className="auth-inline-message">{followListMessage}</p> : null}
              {followListLoading ? <p className="muted">Loading social list.</p> : null}
              <div className="profile-follow-grid">
                {(followListData?.users ?? []).map(({ creator, followedAt }) => {
                  const ownCreator = currentUser?.username.toLowerCase() === creator.handle.toLowerCase();
                  return (
                    <article className="profile-follow-card" key={creator.id}>
                      <button className="profile-follow-main" type="button" onClick={() => onOpenProfile(creator.handle)}>
                        {creator.avatarUrl ? (
                          <img src={creator.avatarUrl} alt="" />
                        ) : (
                          <DefaultAvatar className="profile-follow-avatar-fallback" name={creator.displayName} />
                        )}
                        <span>
                          <strong>{creator.displayName}</strong>
                          <small>@{creator.handle}</small>
                          {creator.bio ? <em>{creator.bio}</em> : null}
                        </span>
                      </button>
                      <div className="profile-follow-meta">
                        <span>{formatCount(creator.followerCount)} followers</span>
                        <span>Since {dateFormat.format(new Date(followedAt))}</span>
                      </div>
                      <div className="profile-follow-actions">
                        <button className="secondary-button" type="button" onClick={() => onOpenProfile(creator.handle)}>
                          <UserRound size={15} />
                          Profile
                        </button>
                        <button
                          className={classNames("secondary-button", creator.following && "is-active")}
                          type="button"
                          onClick={() => void handleFollowListToggle(creator)}
                          disabled={followListBusyUser === creator.handle}
                        >
                          <UserPlus size={15} />
                          {ownCreator
                            ? "You"
                            : followListBusyUser === creator.handle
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
              {!followListLoading && followListData?.users.length === 0 ? (
                <p className="empty-feed">No visible users in this list.</p>
              ) : null}
              {followListData?.nextCursor ? (
                <div className="load-more-row">
                  <button className="secondary-button" type="button" onClick={handleLoadMoreFollowList} disabled={followListLoadingMore}>
                    {followListLoadingMore ? "Loading" : "Load more"}
                    <span>
                      {formatCount(followListData.users.length)} / {formatCount(followListData.totalCount)}
                    </span>
                  </button>
                </div>
              ) : null}
            </section>
          ) : null}

          {profile.blocked ? (
            <p className="empty-feed">This user is blocked. Unblock them to view their novels again.</p>
          ) : null}

          {!profile.blocked ? (
            <div className="profile-tabs" aria-label="Novel profile sections">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    className={classNames(activeTab === tab.id && "is-active")}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                  >
                    <Icon size={16} />
                    {tab.label}
                    <span>{formatCount(tab.count)}</span>
                  </button>
                );
              })}
            </div>
          ) : null}

          {!profile.blocked && activeTab === "readingLists" ? (
            <div className="collection-folder-grid profile-collection-grid">
              {visibleReadingLists.map((readingList) => (
                <button
                  className="collection-folder-card"
                  key={readingList.id}
                  type="button"
                  onClick={() => onOpenCollection(readingList.id)}
                >
                  <span className="collection-folder-icon">
                    <FolderOpen size={20} />
                  </span>
                  <span>
                    <strong>{readingList.title}</strong>
                    <small>
                      {formatCount(readingList.novelCount)} reads · Updated{" "}
                      {dateFormat.format(new Date(readingList.updatedAt))}
                    </small>
                  </span>
                  <Eye size={16} />
                </button>
              ))}
            </div>
          ) : null}

          {!profile.blocked && activeTab === "series" ? (
            <div className="collection-folder-grid profile-collection-grid">
              {visibleSeries.map((series) => (
                <button
                  className="collection-folder-card series-folder-card"
                  key={series.id}
                  type="button"
                  onClick={() => onOpenSeries(series.id)}
                >
                  <span className="collection-folder-icon">
                    <ListOrdered size={20} />
                  </span>
                  <span>
                    <strong>{series.title}</strong>
                    <small>
                      {formatCount(series.novelCount)} entries · Updated{" "}
                      {dateFormat.format(new Date(series.updatedAt))}
                    </small>
                  </span>
                  <Eye size={16} />
                </button>
              ))}
            </div>
          ) : null}

          {!profile.blocked && activeTab !== "readingLists" && activeTab !== "series" ? (
            <div className="novel-grid profile-novel-grid">
              {visibleNovels.map((novel, index) => (
                <NovelCard
                  key={novel.id}
                  novel={novel}
                  index={index}
                  onOpenNovel={onOpenNovel}
                  onOpenProfile={onOpenProfile}
                />
              ))}
            </div>
          ) : null}

          {!profile.blocked &&
          (activeTab === "readingLists"
            ? visibleReadingLists.length === 0
            : activeTab === "series"
              ? visibleSeries.length === 0
              : visibleNovels.length === 0) ? (
            <p className="empty-feed">
              {activeTab === "readingLists"
                ? "No public reading shelves yet."
                : activeTab === "series"
                  ? "No public serials yet."
                  : "No readable novels in this section."}
            </p>
          ) : null}

          {!profile.blocked && activeNextCursor ? (
            <div className="load-more-row profile-load-more-row">
              <button className="secondary-button" type="button" onClick={handleLoadMoreProfile} disabled={profilePageLoading}>
                {profilePageLoading ? "Loading" : "Load more"}
              </button>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
