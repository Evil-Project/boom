import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, FormEvent, ReactNode } from "react";
import {
  Bookmark,
  Calendar,
  ChevronUp,
  Clock,
  Download,
  Eye,
  Flag,
  FolderOpen,
  Heart,
  ListOrdered,
  LogIn,
  MessageCircle,
  NotebookText,
  Pencil,
  Sparkles,
  Trash2
} from "lucide-react";
import type {
  AuthUser,
  Comment,
  Novel,
  NovelExportFormat,
  NovelResponse,
  ReadingList,
  ReadingListNovelResponse,
  ReportReason
} from "../../../shared/types";
import { DefaultAvatar } from "../../components/DefaultAvatar";
import { classNames, dateFormat, formatCount } from "../../lib";
import {
  type NovelDetailPageProps,
  MatureAccessNotice,
  TurnstileWidget,
  reportReasonOptions
} from "../../shared";
import { renderNovelMarkdown } from "../markdown";

export function NovelDetailPage({
  detail,
  loading,
  currentUser,
  siteKey,
  readingLists,
  onBack,
  onAuthRequired,
  onLikeNovel,
  onBookmarkNovel,
  onExportNovel,
  onReportNovel,
  onEditNovel,
  onDeleteNovel,
  onCreateReadingList,
  onToggleReadingListNovel,
  onCommentNovel,
  onUpdateNovelComment,
  onDeleteNovelComment,
  onUpdateReadingProgress,
  onOpenNovel,
  onOpenProfile,
  onPrivacySecurity
}: NovelDetailPageProps) {
  const [fontSize, setFontSize] = useState(18);
  const [pageIndex, setPageIndex] = useState(0);
  const [commentBody, setCommentBody] = useState("");
  const [replyTarget, setReplyTarget] = useState<Comment | null>(null);
  const [commentTurnstileToken, setCommentTurnstileToken] = useState("");
  const [commentMessage, setCommentMessage] = useState("");
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentBody, setEditingCommentBody] = useState("");
  const [editingCommentSubmitting, setEditingCommentSubmitting] = useState(false);
  const [readingListTitle, setReadingListTitle] = useState("");
  const [readingListMessage, setReadingListMessage] = useState("");
  const [readingListSubmitting, setReadingListSubmitting] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<ReportReason>("spam");
  const [reportDetails, setReportDetails] = useState("");
  const [reportTurnstileToken, setReportTurnstileToken] = useState("");
  const [reportMessage, setReportMessage] = useState("");
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const progressSaveTimerRef = useRef<number | null>(null);
  const commentGroups = useMemo(() => {
    const groups = new Map<string | null, Comment[]>();
    for (const comment of detail?.comments ?? []) {
      const key = comment.parentId ?? null;
      groups.set(key, [...(groups.get(key) ?? []), comment]);
    }
    return groups;
  }, [detail?.comments]);
  useEffect(() => {
    setReplyTarget(null);
    setCommentBody("");
    setCommentTurnstileToken("");
    setCommentMessage("");
    setEditingCommentId(null);
    setEditingCommentBody("");
    setReadingListMessage("");
    setReportOpen(false);
    setReportMessage("");
    setReportTurnstileToken("");
  }, [detail?.novel.id]);

  useEffect(
    () => () => {
      if (progressSaveTimerRef.current !== null) {
        window.clearTimeout(progressSaveTimerRef.current);
      }
    },
    []
  );
  const markdownHtml = useMemo(
    () =>
      detail?.novel.contentFormat === "markdown"
        ? renderNovelMarkdown(detail.novel.body)
        : "",
    [detail?.novel.body, detail?.novel.contentFormat]
  );

  if (!detail) {
    return (
      <section className="content-main novel-detail-page">
        <p className="empty-feed">{loading ? "Loading work." : "Work could not be loaded."}</p>
      </section>
    );
  }
  const novel = detail.novel;
  const paragraphs = novel.contentFormat === "markdown"
    ? []
    : novel.body.split(/\n{2,}/).map((paragraph) => paragraph.trim()).filter(Boolean);
  const relatedNovels = detail.relatedNovels;
  const paragraphsPerPage = 12;
  const totalPages = novel.contentFormat === "markdown"
    ? 1
    : Math.max(1, Math.ceil(paragraphs.length / paragraphsPerPage));
  const safePageIndex = Math.min(pageIndex, totalPages - 1);
  const pageParagraphs = paragraphs.slice(
    safePageIndex * paragraphsPerPage,
    safePageIndex * paragraphsPerPage + paragraphsPerPage
  );
  const readerPositionLabel =
    novel.contentFormat === "markdown" ? "Markdown" : `${safePageIndex + 1} / ${totalPages}`;
  const novelStatusLabel = novel.isDraft ? "Draft" : novel.visibility;
  const saveReadingProgress = (nextPageIndex = safePageIndex) => {
    if (!currentUser) {
      return;
    }
    const lastPosition =
      novel.contentFormat === "markdown"
        ? Math.min(novel.body.length, Math.max(0, Math.round((window.scrollY / Math.max(1, document.body.scrollHeight - window.innerHeight)) * novel.body.length)))
        : Math.min(
            novel.body.length,
            paragraphs.slice(0, nextPageIndex * paragraphsPerPage).join("\n\n").length
          );
    const scrollPercent =
      novel.contentFormat === "markdown"
        ? Math.max(0, Math.min(100, (window.scrollY / Math.max(1, document.body.scrollHeight - window.innerHeight)) * 100))
        : Math.max(0, Math.min(100, ((nextPageIndex + 1) / totalPages) * 100));
    if (progressSaveTimerRef.current !== null) {
      window.clearTimeout(progressSaveTimerRef.current);
    }
    progressSaveTimerRef.current = window.setTimeout(() => {
      void onUpdateReadingProgress(novel, lastPosition, scrollPercent).catch((error: unknown) => {
        console.error("Unable to save reading progress", error);
      });
    }, 500);
  };
  const handleCommentSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (commentSubmitting) {
      return;
    }
    if (!commentTurnstileToken) {
      setCommentMessage("Complete the check first.");
      return;
    }
    setCommentMessage("");
    setCommentSubmitting(true);
    try {
      const message = await onCommentNovel(
        novel,
        commentBody,
        commentTurnstileToken,
        replyTarget?.id
      );
      setCommentBody("");
      setReplyTarget(null);
      setCommentTurnstileToken("");
      window.turnstile?.reset();
      setCommentMessage(message);
    } catch (error) {
      setCommentTurnstileToken("");
      window.turnstile?.reset();
      setCommentMessage(error instanceof Error ? error.message : "Unable to post comment.");
    } finally {
      setCommentSubmitting(false);
    }
  };
  const handleNovelReportSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (reportSubmitting) {
      return;
    }
    if (!currentUser) {
      onAuthRequired();
      return;
    }
    if (!reportTurnstileToken) {
      setReportMessage("Complete the check first.");
      return;
    }
    setReportSubmitting(true);
    setReportMessage("");
    try {
      const message = await onReportNovel(novel, reportReason, reportDetails, reportTurnstileToken);
      setReportOpen(false);
      setReportDetails("");
      setReportTurnstileToken("");
      window.turnstile?.reset();
      setReportMessage(message);
    } catch (error) {
      setReportMessage(error instanceof Error ? error.message : "Unable to submit report.");
      setReportTurnstileToken("");
      window.turnstile?.reset();
    } finally {
      setReportSubmitting(false);
    }
  };
  const handleCreateReadingListSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (readingListSubmitting) {
      return;
    }
    setReadingListSubmitting(true);
    setReadingListMessage("");
    try {
      const message = await onCreateReadingList(readingListTitle);
      setReadingListTitle("");
      setReadingListMessage(message);
    } catch (error) {
      setReadingListMessage(error instanceof Error ? error.message : "Unable to create reading shelf.");
    } finally {
      setReadingListSubmitting(false);
    }
  };
  const handleToggleReadingList = async (readingList: ReadingList) => {
    if (readingListSubmitting) {
      return;
    }
    setReadingListSubmitting(true);
    setReadingListMessage("");
    try {
      const payload = await onToggleReadingListNovel(readingList, novel);
      setReadingListMessage(payload.message);
    } catch (error) {
      setReadingListMessage(error instanceof Error ? error.message : "Unable to update reading shelf.");
    } finally {
      setReadingListSubmitting(false);
    }
  };
  const handleCommentEditSubmit = async (
    event: FormEvent<HTMLFormElement>,
    comment: Comment
  ) => {
    event.preventDefault();
    if (editingCommentSubmitting) {
      return;
    }
    setCommentMessage("");
    setEditingCommentSubmitting(true);
    try {
      const message = await onUpdateNovelComment(comment, editingCommentBody);
      setEditingCommentId(null);
      setEditingCommentBody("");
      setCommentMessage(message);
    } catch (error) {
      setCommentMessage(error instanceof Error ? error.message : "Unable to update comment.");
    } finally {
      setEditingCommentSubmitting(false);
    }
  };
  const renderComment = (comment: Comment, depth = 0): ReactNode => {
    const children = commentGroups.get(comment.id) ?? [];
    return (
      <div className="comment-thread" key={comment.id}>
        <div className="comment-row" style={{ marginLeft: `${Math.min(depth, 3) * 18}px` }}>
          <div className="comment-row-heading">
            <strong>{comment.author}</strong>
            <div className="comment-row-actions">
              {comment.updatedAt ? <span className="comment-edited">edited</span> : null}
              {currentUser ? (
                <button
                  className="text-button"
                  type="button"
                  onClick={() => {
                    setReplyTarget(comment);
                    setEditingCommentId(null);
                  }}
                >
                  Reply
                </button>
              ) : null}
              {currentUser?.id === comment.authorId ? (
                <button
                  className="text-button"
                  type="button"
                  onClick={() => {
                    setEditingCommentId(comment.id);
                    setEditingCommentBody(comment.body);
                    setReplyTarget(null);
                  }}
                >
                  Edit
                </button>
              ) : null}
              {comment.canManage ? (
                <button
                  className="text-button"
                  type="button"
                  onClick={() => onDeleteNovelComment(comment)}
                >
                  Delete
                </button>
              ) : null}
            </div>
          </div>
          {editingCommentId === comment.id ? (
            <form
              className="comment-form inline-comment-form"
              onSubmit={(event) => void handleCommentEditSubmit(event, comment)}
            >
              <textarea
                value={editingCommentBody}
                maxLength={800}
                rows={3}
                onChange={(event) => setEditingCommentBody(event.target.value)}
                required
              />
              <div className="settings-actions">
                <button className="secondary-button" type="submit" disabled={editingCommentSubmitting}>
                  {editingCommentSubmitting ? "Saving" : "Save"}
                </button>
                <button className="text-button" type="button" onClick={() => setEditingCommentId(null)}>
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <p>{comment.body}</p>
          )}
        </div>
        {children.map((child) => renderComment(child, depth + 1))}
      </div>
    );
  };

  return (
    <article className="content-main novel-detail-page">
      <MatureAccessNotice matureAccess={detail?.matureAccess ?? null} onLogin={onAuthRequired} onPrivacySecurity={onPrivacySecurity} />
      <header className="novel-detail-hero" style={{ "--novel-cover": novel.coverColor } as CSSProperties}>
        <button className="secondary-button novel-back-button" type="button" onClick={onBack}>
          <ChevronUp size={16} />
          Back
        </button>
        <div className="novel-detail-title">
          <p className="eyebrow">{novel.id}</p>
          <h1>{novel.title}</h1>
          <p>{novel.excerpt}</p>
          <button className="creator-mini creator-mini-link novel-author-link" type="button" onClick={() => onOpenProfile(novel.creator.handle)}>
            {novel.creator.avatarUrl ? (
              <img src={novel.creator.avatarUrl} alt="" />
            ) : (
              <DefaultAvatar className="creator-mini-avatar" name={novel.creator.displayName} />
            )}
            <span>{novel.creator.displayName}</span>
          </button>
        </div>
        <div className="novel-detail-metrics" aria-label="Metrics">
          <span>
            <strong>{formatCount(novel.wordCount)}</strong>
            words
          </span>
          <span>
            <strong>{novel.readMinutes}</strong>
            min
          </span>
          <span>
            <strong>{formatCount(novel.viewCount)}</strong>
            views
          </span>
          <span>
            <strong>{formatCount(novel.commentCount)}</strong>
            comments
          </span>
        </div>
        <div className="novel-action-row">
          <button
            className={classNames("primary-button", novel.liked && "is-active")}
            type="button"
            onClick={() => onLikeNovel(novel)}
          >
            <Heart size={17} fill={novel.liked ? "currentColor" : "none"} />
            {formatCount(novel.likeCount)}
          </button>
          <button
            className={classNames("secondary-button", novel.bookmarked && "is-active")}
            type="button"
            onClick={() => onBookmarkNovel(novel)}
          >
            <Bookmark size={17} fill={novel.bookmarked ? "currentColor" : "none"} />
            {novel.bookmarked ? "Bookmarked" : "Bookmark"}
            <span>{formatCount(novel.bookmarkCount)}</span>
          </button>
          <div className="novel-export-group" aria-label="Export novel">
            {(["markdown", "epub", "pdf"] as NovelExportFormat[]).map((format) => (
              <button
                className="secondary-button"
                key={format}
                type="button"
                onClick={() => onExportNovel(novel, format)}
              >
                <Download size={15} />
                {format.toUpperCase()}
              </button>
            ))}
          </div>
          {currentUser?.id !== novel.creator.id ? (
            <button
              className="secondary-button"
              type="button"
              onClick={() => {
                if (!currentUser) {
                  onAuthRequired();
                  return;
                }
                setReportOpen((value) => !value);
                setReportMessage("");
                setReportTurnstileToken("");
              }}
            >
              <Flag size={16} />
              Report
            </button>
          ) : null}
        </div>
        {reportMessage ? <p className="auth-inline-message">{reportMessage}</p> : null}
        {reportOpen ? (
          <form className="report-form novel-report-form" onSubmit={handleNovelReportSubmit}>
            <label>
              Reason
              <select
                value={reportReason}
                onChange={(event) => setReportReason(event.target.value as ReportReason)}
              >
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
                placeholder="Optional context for moderators"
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
        {novel.canManage ? (
          <div className="novel-manage-actions">
            <button className="secondary-button" type="button" onClick={() => onEditNovel(novel)}>
              <Pencil size={15} />
              Edit
            </button>
            <button className="secondary-button" type="button" onClick={() => onDeleteNovel(novel)}>
              <Trash2 size={15} />
              Delete
            </button>
          </div>
        ) : null}
      </header>

      <div className="novel-reader-strip" aria-label="Reader summary">
        <span>
          <Clock size={17} />
          <strong>{novel.readMinutes} min</strong>
          <small>reading time</small>
        </span>
        <span>
          <NotebookText size={17} />
          <strong>{formatCount(novel.wordCount)}</strong>
          <small>words</small>
        </span>
        <span>
          <Bookmark size={17} />
          <strong>{readerPositionLabel}</strong>
          <small>reader position</small>
        </span>
        <span>
          <Eye size={17} />
          <strong>{novelStatusLabel}</strong>
          <small>status</small>
        </span>
        <span>
          <Calendar size={17} />
          <strong>{dateFormat.format(new Date(novel.createdAt))}</strong>
          <small>published</small>
        </span>
      </div>

      <div className="novel-reading-layout">
        <div className="novel-body" style={{ fontSize }}>
          <div className="novel-reader-controls" aria-label="Reader controls">
            <button
              className="secondary-button"
              type="button"
              onClick={() => {
                const nextPageIndex = Math.max(0, safePageIndex - 1);
                setPageIndex(nextPageIndex);
                saveReadingProgress(nextPageIndex);
              }}
              disabled={safePageIndex === 0}
            >
              Previous
            </button>
            <span>
              {novel.contentFormat === "markdown" ? "Markdown" : `Page ${safePageIndex + 1} / ${totalPages}`}
            </span>
            <button
              className="secondary-button"
              type="button"
              onClick={() => {
                const nextPageIndex = Math.min(totalPages - 1, safePageIndex + 1);
                setPageIndex(nextPageIndex);
                saveReadingProgress(nextPageIndex);
              }}
              disabled={safePageIndex >= totalPages - 1}
              hidden={novel.contentFormat === "markdown"}
            >
              Next
            </button>
            <label>
              Font
              <input
                type="range"
                min={15}
                max={24}
                value={fontSize}
                onChange={(event) => {
                  setFontSize(Number(event.target.value));
                  saveReadingProgress();
                }}
              />
            </label>
            {currentUser ? (
              <button className="secondary-button" type="button" onClick={() => saveReadingProgress()}>
                <Bookmark size={15} />
                Save place
              </button>
            ) : null}
          </div>
          {novel.contentFormat === "markdown" ? (
            <div
              className="novel-markdown-body"
              dangerouslySetInnerHTML={{ __html: markdownHtml }}
            />
          ) : (
            pageParagraphs.map((paragraph, index) => <p key={`${novel.id}-${index}`}>{paragraph}</p>)
          )}
        </div>
        <aside className="novel-detail-side">
          <section className="side-panel">
            <div className="panel-title">
              <NotebookText size={18} />
              Story tags
            </div>
            <div className="tag-row novel-detail-tags">
              {novel.tags.map((tag) => (
                <span className="tag-pill novel-tag-pill" key={tag}>
                  #{tag}
                </span>
              ))}
            </div>
          </section>
          {novel.toc.length > 0 ? (
            <section className="side-panel">
              <div className="panel-title">
                <ListOrdered size={18} />
                Contents
              </div>
              <div className="novel-toc">
                {novel.toc.map((item) => (
                  <button
                    className="novel-toc-item"
                    key={item.id}
                    type="button"
                    style={{ paddingLeft: `${(item.level - 1) * 10 + 12}px` }}
                    onClick={() => {
                      document.getElementById(item.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                  >
                    {item.text}
                  </button>
                ))}
              </div>
            </section>
          ) : null}
          {currentUser ? (
            <section className="side-panel">
              <div className="panel-title">
                <FolderOpen size={18} />
                Reading shelves
              </div>
              <form className="novel-shelf-form" onSubmit={(event) => void handleCreateReadingListSubmit(event)}>
                <input
                  value={readingListTitle}
                  maxLength={80}
                  onChange={(event) => setReadingListTitle(event.target.value)}
                  placeholder="New shelf"
                />
                <button className="secondary-button" type="submit" disabled={readingListSubmitting}>
                  Add
                </button>
              </form>
              <div className="novel-shelf-list">
                {readingLists.map((readingList) => {
                  const saved = readingList.novelIds.includes(novel.id);
                  return (
                    <button
                      className={classNames("novel-shelf-row", saved && "is-active")}
                      key={readingList.id}
                      type="button"
                      onClick={() => void handleToggleReadingList(readingList)}
                      disabled={readingListSubmitting}
                    >
                      <span>{readingList.title}</span>
                      <small>{formatCount(readingList.novelCount)}</small>
                    </button>
                  );
                })}
              </div>
              {readingListMessage ? <p className="auth-inline-message">{readingListMessage}</p> : null}
            </section>
          ) : null}
          {relatedNovels.length ? (
            <section className="side-panel">
              <div className="panel-title">
                <Sparkles size={18} />
                Related
              </div>
              {relatedNovels.map((relatedNovel) => (
                <button
                  className="novel-mini-row"
                  key={relatedNovel.id}
                  type="button"
                  onClick={() => onOpenNovel(relatedNovel.id)}
                >
                  <span style={{ background: relatedNovel.coverColor }} />
                  <strong>{relatedNovel.title}</strong>
                  <small>{relatedNovel.readMinutes} min</small>
                </button>
              ))}
            </section>
          ) : null}
        </aside>
      </div>
      <section className="side-panel novel-comment-panel">
        <div className="panel-title">
          <MessageCircle size={18} />
          Comments
        </div>
        {currentUser ? (
          <form className="comment-form" onSubmit={(event) => void handleCommentSubmit(event)}>
            {replyTarget ? (
              <div className="reply-target">
                Replying to {replyTarget.author}
                <button className="text-button" type="button" onClick={() => setReplyTarget(null)}>
                  Cancel
                </button>
              </div>
            ) : null}
            <textarea
              value={commentBody}
              maxLength={800}
              rows={3}
              onChange={(event) => setCommentBody(event.target.value)}
              placeholder={replyTarget ? "Add a reply" : "Add a comment"}
              required
            />
            <TurnstileWidget
              siteKey={siteKey}
              action="comment"
              onToken={setCommentTurnstileToken}
              compact
            />
            <button className="secondary-button" type="submit" disabled={commentSubmitting}>
              <MessageCircle size={16} />
              {commentSubmitting ? "Posting" : "Post"}
            </button>
          </form>
        ) : (
          <button className="secondary-button" type="button" onClick={onAuthRequired}>
            <LogIn size={16} />
            Sign in to comment
          </button>
        )}
        {commentMessage ? <p className="auth-inline-message">{commentMessage}</p> : null}
        <div className="comment-list">
          {(commentGroups.get(null) ?? []).map((comment) => renderComment(comment))}
          {detail.comments.length === 0 ? <p className="muted">No comments yet.</p> : null}
        </div>
      </section>
    </article>
  );
}
