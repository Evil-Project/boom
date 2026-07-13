import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  ListOrdered,
  LogIn,
  NotebookText,
  Pencil,
  Trash2,
  UserRound
} from "lucide-react";
import type {
  AuthUser,
  NovelSeriesDetailResponse,
  NovelSeriesResponse
} from "../../../shared/types";
import {
  apiFetch,
  classNames,
  csrfHeaderName,
  dateFormat,
  formatCount,
  fullDateFormat,
  readJsonResponse
} from "../../lib";
import { MatureAccessNotice } from "../../shared";
import { NovelCard } from "../components/NovelCard";
import type { NovelSeriesSettingsInput } from "../types";

export type NovelSeriesPageProps = {
  seriesId: string;
  csrfToken: string;
  currentUser: AuthUser | null;
  onAuthRequired: () => void;
  onBack: () => void;
  onDelete: (seriesId: string) => Promise<string>;
  onDeleted: () => void;
  onOpenNovel: (novelId: string) => void;
  onOpenProfile: (username: string) => void;
  onOpenPrivacySecurity: () => void;
  onUpdate: (seriesId: string, input: NovelSeriesSettingsInput) => Promise<NovelSeriesResponse>;
};

export function NovelSeriesPage({
  seriesId,
  csrfToken,
  currentUser,
  onAuthRequired,
  onBack,
  onDelete,
  onDeleted,
  onOpenNovel,
  onOpenProfile,
  onOpenPrivacySecurity,
  onUpdate
}: NovelSeriesPageProps) {
  const [detail, setDetail] = useState<NovelSeriesDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [form, setForm] = useState<NovelSeriesSettingsInput>({
    title: "",
    description: ""
  });

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setMessage("");
    setDetail(null);
    if (!seriesId) {
      setLoading(false);
      setMessage("Serial not found.");
      return () => {
        controller.abort();
      };
    }
    apiFetch(`/api/novel-series/${encodeURIComponent(seriesId)}`, {
      credentials: "include",
      signal: controller.signal
    })
      .then(async (response) => {
        const payload = await readJsonResponse<NovelSeriesDetailResponse | { message?: string }>(
          response,
          "Serial could not be loaded."
        );
        if (!response.ok || !("series" in payload)) {
          throw new Error(
            ("message" in payload ? payload.message : undefined) ?? "Serial could not be loaded."
          );
        }
        return payload;
      })
      .then((payload) => {
        if (!controller.signal.aborted) {
          setDetail(payload);
          setForm({
            title: payload.series.title,
            description: payload.series.description
          });
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setMessage(error instanceof Error ? error.message : "Serial could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
    return () => {
      controller.abort();
    };
  }, [currentUser?.id, seriesId]);

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) {
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      const payload = await onUpdate(seriesId, form);
      setDetail((current) =>
        current
          ? {
              ...current,
              series: payload.series
            }
          : current
      );
      setEditing(false);
      setMessage(payload.message);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to update serial.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (deleting || !detail || !window.confirm(`Delete "${detail.series.title}"?`)) {
      return;
    }
    setDeleting(true);
    setMessage("");
    try {
      const nextMessage = await onDelete(seriesId);
      setMessage(nextMessage);
      onDeleted();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to delete serial.");
    } finally {
      setDeleting(false);
    }
  };

  const handleMoveChapter = async (novelId: string, direction: -1 | 1) => {
    if (!detail || reordering) {
      return;
    }
    const currentIndex = detail.novels.findIndex((novel) => novel.id === novelId);
    const targetIndex = currentIndex + direction;
    if (currentIndex < 0 || targetIndex < 0 || targetIndex >= detail.novels.length) {
      return;
    }
    const nextNovels = [...detail.novels];
    const [moved] = nextNovels.splice(currentIndex, 1);
    nextNovels.splice(targetIndex, 0, moved);
    setReordering(true);
    setMessage("");
    try {
      const response = await apiFetch(`/api/novel-series/${seriesId}/novels/order`, {
        method: "PUT",
        credentials: "include",
        headers: {
          "content-type": "application/json",
          ...(csrfToken ? { [csrfHeaderName]: csrfToken } : {})
        },
        body: JSON.stringify({ novelIds: nextNovels.map((novel) => novel.id) })
      });
      const payload = await readJsonResponse<NovelSeriesResponse | { message?: string }>(
        response,
        "Unable to reorder serial."
      );
      if (!response.ok || !("series" in payload)) {
        throw new Error(payload.message ?? "Unable to reorder serial.");
      }
      setDetail((current) =>
        current
          ? {
              ...current,
              series: payload.series,
              novels: nextNovels.map((novel, index) => ({
                ...novel,
                chapterNumber: index + 1
              }))
            }
          : current
      );
      setMessage(payload.message);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to reorder serial.");
    } finally {
      setReordering(false);
    }
  };

  const series = detail?.series;
  const owner = detail?.owner;

  return (
    <section className="content-main collection-page series-page novel-dedicated-page novel-serials-page">
      {loading ? <p className="empty-feed">Loading serial.</p> : null}
      {message ? <p className="empty-feed">{message}</p> : null}
      {!loading && !detail && !currentUser ? (
        <button className="primary-button" type="button" onClick={onAuthRequired}>
          <LogIn size={17} />
          Sign in
        </button>
      ) : null}
      {detail && series && owner ? (
        <>
          <div className="collection-detail-hero series-detail-hero">
            <button className="secondary-button" type="button" onClick={onBack}>
              <ChevronDown size={17} />
              Serials
            </button>
            <div>
              <p className="eyebrow">Serial</p>
              <h1>{series.title}</h1>
              <p>{series.description || "No description."}</p>
              <div className="profile-meta">
                <button className="text-button" type="button" onClick={() => onOpenProfile(owner.handle)}>
                  @{owner.handle}
                </button>
                <span>{formatCount(detail.novels.length)} visible entries</span>
                <span>Updated {fullDateFormat.format(new Date(series.updatedAt))}</span>
              </div>
            </div>
            {detail.canManage ? (
              <div className="collection-detail-actions">
                <button className="secondary-button" type="button" onClick={() => setEditing((value) => !value)}>
                  <Pencil size={16} />
                  Edit
                </button>
                <button className="danger-button" type="button" onClick={handleDelete} disabled={deleting}>
                  <Trash2 size={16} />
                  {deleting ? "Deleting" : "Delete"}
                </button>
              </div>
            ) : null}
          </div>

          <div className="collection-detail-strip series-detail-strip novel-detail-strip" aria-label="Serial details">
            <span>
              <ListOrdered size={17} />
              <strong>{formatCount(detail.novels.length)}</strong>
              <small>visible entries</small>
            </span>
            <span>
              <NotebookText size={17} />
              <strong>{formatCount(detail.novels.reduce((total, novel) => total + novel.wordCount, 0))}</strong>
              <small>words</small>
            </span>
            <span>
              <UserRound size={17} />
              <strong>{owner.displayName}</strong>
              <small>author</small>
            </span>
            <span>
              <Calendar size={17} />
              <strong>{dateFormat.format(new Date(series.updatedAt))}</strong>
              <small>updated</small>
            </span>
          </div>

          <MatureAccessNotice
            matureAccess={detail.matureAccess}
            onLogin={onAuthRequired}
            onPrivacySecurity={onOpenPrivacySecurity}
          />

          {editing ? (
            <form className="settings-form collection-settings-form" onSubmit={handleSave}>
              <label>
                Title
                <input
                  value={form.title}
                  minLength={2}
                  maxLength={160}
                  onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                  required
                />
              </label>
              <label>
                Description
                <textarea
                  value={form.description}
                  maxLength={2000}
                  rows={3}
                  onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                />
              </label>
              <div className="settings-actions">
                <button className="primary-button" type="submit" disabled={saving}>
                  <Pencil size={17} />
                  {saving ? "Saving" : "Save serial"}
                </button>
                <button className="secondary-button" type="button" onClick={() => setEditing(false)}>
                  Cancel
                </button>
              </div>
            </form>
          ) : null}

          {detail.canManage && detail.novels.length > 1 ? (
            <div className="novel-order-list">
              {detail.novels.map((novel, index) => (
                <span className="novel-order-row" key={novel.id}>
                  <span>
                    <strong>{novel.chapterNumber ? `Chapter ${novel.chapterNumber}: ` : ""}{novel.title}</strong>
                    <small>{novel.readMinutes} min read</small>
                  </span>
                  <button
                    className="icon-button"
                    type="button"
                    aria-label={`Move ${novel.title} earlier`}
                    onClick={() => void handleMoveChapter(novel.id, -1)}
                    disabled={index === 0 || reordering}
                  >
                    <ChevronUp size={15} />
                  </button>
                  <button
                    className="icon-button"
                    type="button"
                    aria-label={`Move ${novel.title} later`}
                    onClick={() => void handleMoveChapter(novel.id, 1)}
                    disabled={index === detail.novels.length - 1 || reordering}
                  >
                    <ChevronDown size={15} />
                  </button>
                </span>
              ))}
            </div>
          ) : null}

          <div className="novel-grid">
            {detail.novels.map((novel, index) => (
              <NovelCard
                key={novel.id}
                novel={novel}
                index={index}
                onOpenNovel={onOpenNovel}
                onOpenProfile={onOpenProfile}
              />
            ))}
          </div>
          {detail.novels.length === 0 ? <p className="empty-feed">No visible entries in this serial.</p> : null}
        </>
      ) : null}
    </section>
  );
}
