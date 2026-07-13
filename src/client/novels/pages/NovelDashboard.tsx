import { useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  Bookmark,
  Check,
  Clock,
  Database,
  EyeOff,
  FileText,
  Flag,
  MailCheck,
  NotebookText,
  Pencil,
  Search,
  ShieldCheck,
  Trophy,
  UserRound,
  UserX,
  X
} from "lucide-react";
import type {
  AdminReportReasonFilter,
  AdminReportTargetFilter,
  AdminUserStatusFilter,
  ReportStatus,
  UserRole
} from "../../../shared/types";
import { MetricTile } from "../../components/MetricTile";
import { StatusCard } from "../../components/StatusCard";
import { StatusLine } from "../../components/StatusLine";
import { classNames, dateFormat, formatCount } from "../../lib";
import {
  type DashboardProps,
  TagGovernancePanel,
  adminUserStatusFilterOptions,
  formatAuditAction,
  formatReportReason,
  formatUserRole,
  matureRatingLabel,
  reportReasonFilterOptions,
  reportStatusFilterOptions,
  userRoleOptions
} from "../../shared";

export function NovelDashboard({
  health,
  adminStats,
  adminReports,
  reportStatus,
  reportTarget,
  reportReason,
  reportLimit,
  adminUsers,
  userQuery,
  userStatus,
  userLimit,
  adminTags,
  adminAuditLog,
  canAdminister,
  message,
  onUpload,
  onResolveReport,
  onReportStatusChange,
  onReportTargetChange,
  onReportReasonChange,
  onReportLimitChange,
  onUserQueryChange,
  onUserStatusChange,
  onUserLimitChange,
  onUpdateUserRole,
  onModerateNovel,
  onToggleUserSuspension,
  onSaveTagAlias,
  onDeleteTagAlias,
  onSaveTagImplication,
  onDeleteTagImplication
}: DashboardProps) {
  const contentStats = adminStats?.content;
  const accountStats = adminStats?.accounts;
  const recentNovels = adminStats?.recentNovels ?? [];
  const reports = adminReports?.reports ?? [];
  const auditEntries = adminAuditLog?.entries ?? [];
  const novelReports = reports.filter((report) => report.targetType === "novel");
  const reportStatusLabel =
    reportStatusFilterOptions.find((option) => option.value === reportStatus)?.label ?? "Open";
  const directoryUsers = adminUsers?.users ?? [];
  const userStatusLabel =
    adminUserStatusFilterOptions.find((option) => option.value === userStatus)?.label ??
    "All accounts";
  const filteredReportTotal =
    adminReports?.targetType === "novel" ? adminReports.totalCount : novelReports.length;
  const draftCount = Math.max(
    0,
    (contentStats?.novels ?? 0) - (contentStats?.publishedNovels ?? 0)
  );
  const [userSearchDraft, setUserSearchDraft] = useState(userQuery);

  useEffect(() => {
    if (reportTarget !== "novel") {
      onReportTargetChange("novel");
    }
  }, [onReportTargetChange, reportTarget]);

  useEffect(() => {
    setUserSearchDraft(userQuery);
  }, [userQuery]);

  return (
    <section className="dashboard-main" aria-label="Novel operations dashboard">
      <div className="dashboard-heading">
        <div>
          <p className="eyebrow">Operations</p>
          <h1>Novel dashboard</h1>
          <p>Worker, D1, accounts, and novel publishing pipeline status for NEHub.</p>
          {message ? <p className="dashboard-message">{message}</p> : null}
        </div>
        <button className="primary-button" type="button" onClick={onUpload}>
          <NotebookText size={17} />
          Post novel
        </button>
      </div>

      <div className="status-grid">
        <StatusCard
          icon={<NotebookText size={22} />}
          label="Novel API"
          value={health?.ok ? "Online" : "Checking"}
          active={Boolean(health?.ok)}
          detail="Novel routes and static asset fallback"
        />
        <StatusCard
          icon={<Database size={22} />}
          label="D1 novels"
          value={health?.storage.d1 ? "Bound" : "Fallback"}
          active={Boolean(health?.storage.d1)}
          detail={`${formatCount(contentStats?.novels ?? 0)} stored works`}
        />
        <StatusCard
          icon={<Bookmark size={22} />}
          label="Reader saves"
          value={formatCount(contentStats?.novelBookmarks ?? 0)}
          active={Boolean(contentStats?.novelBookmarks)}
          detail="Bookmarks, reading lists, progress"
        />
        <StatusCard
          icon={<Trophy size={22} />}
          label="Rankings"
          value={formatCount(contentStats?.novelViews ?? 0)}
          active={Boolean(contentStats?.novelViews)}
          detail="Reads and engagement power novel discovery"
        />
        <StatusCard
          icon={<MailCheck size={22} />}
          label="Email binding"
          value={adminStats?.storage.email ? "Ready" : "Checking"}
          active={Boolean(adminStats?.storage.email)}
          detail="Alerts and account email delivery"
        />
      </div>

      <div className="dashboard-summary-strip novel-dashboard-summary-strip" aria-label="Novel dashboard summary">
        <span>
          <NotebookText size={18} />
          <small>Published</small>
          <strong>{formatCount(contentStats?.publishedNovels ?? 0)}</strong>
        </span>
        <span>
          <Pencil size={18} />
          <small>Drafts</small>
          <strong>{formatCount(draftCount)}</strong>
        </span>
        <span>
          <Flag size={18} />
          <small>{reportStatusLabel} reports</small>
          <strong>{formatCount(filteredReportTotal)}</strong>
        </span>
        <span>
          <Clock size={18} />
          <small>Recent novels</small>
          <strong>{formatCount(recentNovels.length)}</strong>
        </span>
      </div>

      <div className="dashboard-grid">
        <section className="dashboard-panel">
          <div className="panel-title">
            <UserRound size={18} />
            Account controls
          </div>
          <StatusLine
            label="Total users"
            value={formatCount(accountStats?.totalUsers ?? 0)}
            active={Boolean(accountStats)}
          />
          <StatusLine
            label="Verified users"
            value={formatCount(accountStats?.verifiedUsers ?? 0)}
            active={Boolean(accountStats?.verifiedUsers)}
          />
          <StatusLine
            label="Administrators"
            value={formatCount(accountStats?.admins ?? 0)}
            active={Boolean(accountStats?.admins)}
          />
          <StatusLine
            label="Moderators"
            value={formatCount(accountStats?.moderators ?? 0)}
            active={Boolean(accountStats?.moderators)}
          />
          <StatusLine
            label="Suspended users"
            value={formatCount(accountStats?.suspendedUsers ?? 0)}
            active={Boolean(accountStats?.suspendedUsers)}
          />
          <StatusLine
            label="Active sessions"
            value={formatCount(accountStats?.activeSessions ?? 0)}
            active={Boolean(accountStats?.activeSessions)}
          />
          <StatusLine
            label="Pending email links"
            value={formatCount(accountStats?.pendingVerifications ?? 0)}
            active={Boolean(accountStats?.pendingVerifications)}
          />
        </section>

        <section className="dashboard-panel metric-panel">
          <div className="panel-title">
            <Activity size={18} />
            Novel metrics
          </div>
          <div className="metric-grid">
            <MetricTile label="Novels" value={formatCount(contentStats?.novels ?? 0)} />
            <MetricTile label="Published" value={formatCount(contentStats?.publishedNovels ?? 0)} />
            <MetricTile label="Drafts" value={formatCount(draftCount)} />
            <MetricTile label="Novelists" value={formatCount(contentStats?.novelCreators ?? 0)} />
            <MetricTile label="Words" value={formatCount(contentStats?.novelWords ?? 0)} />
            <MetricTile label="Reads" value={formatCount(contentStats?.novelViews ?? 0)} />
            <MetricTile label="Bookmarks" value={formatCount(contentStats?.novelBookmarks ?? 0)} />
            <MetricTile label="Likes" value={formatCount(contentStats?.novelLikes ?? 0)} />
            <MetricTile label="Comments" value={formatCount(contentStats?.novelComments ?? 0)} />
            <MetricTile label={`${reportStatusLabel} reports`} value={formatCount(filteredReportTotal)} />
            <MetricTile label="Source" value={health?.storage.d1 ? "D1" : "EMPTY"} />
          </div>
        </section>

        <section className="dashboard-panel">
          <div className="panel-title">
            <BarChart3 size={18} />
            Resource checks
          </div>
          <StatusLine
            label="API response"
            value={health?.ok ? "Healthy" : "Pending"}
            active={Boolean(health?.ok)}
          />
          <StatusLine
            label="D1 binding"
            value={health?.storage.d1 ? "Available" : "Unavailable"}
            active={Boolean(health?.storage.d1)}
          />
          <StatusLine
            label="Email binding"
            value={adminStats?.storage.email ? "Available" : "Unavailable"}
            active={Boolean(adminStats?.storage.email)}
          />
          <StatusLine
            label="Novel data"
            value={health?.storage.d1 ? "Persisted" : "Empty"}
            active={Boolean(health?.storage.d1)}
          />
          <StatusLine
            label="Reading progress"
            value="Tracking"
            active
          />
        </section>

        {canAdminister ? (
          <section className="dashboard-panel recent-users-panel">
            <div className="panel-title">
              <ShieldCheck size={18} />
              User directory
            </div>
            <div className="admin-user-filter-row" aria-label="User directory filters">
              <form
                className="admin-user-search-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  onUserQueryChange(userSearchDraft.trim());
                }}
              >
                <label>
                  Search
                  <div className="admin-user-search-box">
                    <Search size={15} />
                    <input
                      value={userSearchDraft}
                      maxLength={120}
                      onChange={(event) => setUserSearchDraft(event.target.value)}
                      placeholder="Username, email, display name"
                    />
                  </div>
                </label>
                <button className="secondary-button" type="submit">
                  Search
                </button>
              </form>
              <label>
                Status
                <select
                  value={userStatus}
                  onChange={(event) =>
                    onUserStatusChange(event.target.value as AdminUserStatusFilter)
                  }
                >
                  {adminUserStatusFilterOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Limit
                <select
                  value={userLimit}
                  onChange={(event) => onUserLimitChange(Number(event.target.value))}
                >
                  {[20, 40, 100].map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {adminUsers ? (
              <p className="muted">
                Showing {formatCount(directoryUsers.length)} of{" "}
                {formatCount(adminUsers.totalCount)} {userStatusLabel.toLowerCase()}.
              </p>
            ) : (
              <p className="muted">Loading users.</p>
            )}
            {directoryUsers.map((user) => (
              <div
                className={classNames(
                  "admin-user-row",
                  user.suspendedAt && "is-suspended",
                  !user.emailVerified && "is-unverified"
                )}
                key={user.id}
              >
                <div
                  className="admin-user-presence"
                  aria-label={user.emailVerified || user.role !== "member" ? "Verified account" : "Unverified account"}
                >
                  <span className={classNames("verify-dot", (user.emailVerified || user.role !== "member") && "is-verified")} />
                </div>
                <div className="admin-user-identity">
                  <div className="admin-user-heading">
                    <strong>{user.displayName}</strong>
                    <span className={classNames("admin-user-role-pill", `is-${user.role}`)}>
                      {formatUserRole(user.role)}
                    </span>
                    {!user.emailVerified ? (
                      <span className="admin-user-state-pill is-warning">Unverified</span>
                    ) : null}
                    {user.suspendedAt ? (
                      <span className="admin-user-state-pill is-danger">Suspended</span>
                    ) : null}
                  </div>
                  <div className="admin-user-meta">
                    <span>@{user.username}</span>
                    <span>{user.email}</span>
                    <span>Joined {dateFormat.format(new Date(user.createdAt))}</span>
                  </div>
                </div>
                <div className="admin-user-controls">
                  <label className="admin-user-role-select">
                    <span>Role</span>
                    <select
                      value={user.role}
                      onChange={(event) => onUpdateUserRole(user, event.target.value as UserRole)}
                    >
                      {userRoleOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  {user.role === "member" ? (
                    <button
                      className={classNames("admin-user-action-button", user.suspendedAt ? "is-restore" : "is-danger")}
                      type="button"
                      onClick={() => onToggleUserSuspension(user, !user.suspendedAt)}
                    >
                      {user.suspendedAt ? <Check size={15} /> : <UserX size={15} />}
                      <span>{user.suspendedAt ? "Restore" : "Suspend"}</span>
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
            {adminUsers && directoryUsers.length === 0 ? (
              <p className="muted">No users match these filters.</p>
            ) : null}
          </section>
        ) : null}

        <section className="dashboard-panel moderation-panel">
          <div className="panel-title">
            <Flag size={18} />
            Novel moderation queue
          </div>
          <div className="report-filter-row" aria-label="Novel report filters">
            <label>
              Status
              <select
                value={reportStatus}
                onChange={(event) => onReportStatusChange(event.target.value as ReportStatus)}
              >
                {reportStatusFilterOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Target
              <select value="novel" disabled>
                <option value="novel">Novels</option>
              </select>
            </label>
            <label>
              Reason
              <select
                value={reportReason}
                onChange={(event) =>
                  onReportReasonChange(event.target.value as AdminReportReasonFilter)
                }
              >
                {reportReasonFilterOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Limit
              <select
                value={reportLimit}
                onChange={(event) => onReportLimitChange(Number(event.target.value))}
              >
                {[25, 50, 100].map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {adminReports ? (
            <p className="muted">
              Showing {formatCount(novelReports.length)} of {formatCount(filteredReportTotal)}{" "}
              {reportStatusLabel.toLowerCase()} novel reports.
            </p>
          ) : (
            <p className="muted">Loading novel reports.</p>
          )}
          {novelReports.map((report) => (
            <article className="report-row" key={report.id}>
              <div className="report-row-heading">
                <span className="report-target">novel</span>
                <span>{dateFormat.format(new Date(report.createdAt))}</span>
              </div>
              <strong>{report.targetLabel}</strong>
              <small>
                Reported by {report.reporter} · {formatReportReason(report.reason)}
              </small>
              {report.details ? <p>{report.details}</p> : null}
              {report.status === "open" ? (
                <div className="report-actions">
                  <button
                    className="danger-button"
                    type="button"
                    onClick={() => onModerateNovel(report, "hide")}
                  >
                    <EyeOff size={15} />
                    Unpublish novel
                  </button>
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={() => onResolveReport(report, "resolved")}
                  >
                    <ShieldCheck size={15} />
                    Resolve
                  </button>
                  <button
                    className="danger-button"
                    type="button"
                    onClick={() => onResolveReport(report, "dismissed")}
                  >
                    <X size={15} />
                    Dismiss
                  </button>
                </div>
              ) : (
                <span className="report-status-pill">{report.status}</span>
              )}
            </article>
          ))}
          {adminReports && novelReports.length === 0 ? (
            <p className="muted">No novel reports match these filters.</p>
          ) : null}
        </section>

        {canAdminister ? (
          <TagGovernancePanel
            data={adminTags}
            onSaveAlias={onSaveTagAlias}
            onDeleteAlias={onDeleteTagAlias}
            onSaveImplication={onSaveTagImplication}
            onDeleteImplication={onDeleteTagImplication}
          />
        ) : null}

        {canAdminister ? (
          <section className="dashboard-panel audit-log-panel">
            <div className="panel-title">
              <FileText size={18} />
              Audit log
            </div>
            {!adminAuditLog ? <p className="muted">Loading audit trail.</p> : null}
            {auditEntries.map((entry) => (
              <article className="audit-log-row" key={entry.id}>
                <div className="audit-log-heading">
                  <strong>{entry.summary}</strong>
                  <span>{dateFormat.format(new Date(entry.createdAt))}</span>
                </div>
                <small>
                  {formatAuditAction(entry.action)} by {entry.admin.displayName} ·{" "}
                  {entry.targetType}:{entry.targetId}
                </small>
              </article>
            ))}
            {adminAuditLog && auditEntries.length === 0 ? (
              <p className="muted">No admin actions recorded yet.</p>
            ) : null}
          </section>
        ) : null}

        <section className="dashboard-panel recent-panel">
          <div className="panel-title">
            <NotebookText size={18} />
            Recent novels
          </div>
          {recentNovels.map((novel) => (
            <div className="recent-row recent-novel-row" key={novel.id}>
              <span className="recent-novel-mark" style={{ background: novel.coverColor }}>
                {novel.title.slice(0, 1).toUpperCase()}
              </span>
              <div>
                <strong>{novel.title}</strong>
                <span>
                  @{novel.creator.handle} · {formatCount(novel.wordCount)} words ·{" "}
                  {formatCount(novel.viewCount)} reads
                  {novel.isDraft ? " · draft" : ""}
                  {novel.matureRating !== "general" ? ` · ${matureRatingLabel(novel.matureRating)}` : ""}
                </span>
              </div>
            </div>
          ))}
          {adminStats && recentNovels.length === 0 ? (
            <p className="muted">No novels have been posted yet.</p>
          ) : null}
          {!adminStats ? <p className="muted">Loading novels.</p> : null}
        </section>
      </div>
    </section>
  );
}
