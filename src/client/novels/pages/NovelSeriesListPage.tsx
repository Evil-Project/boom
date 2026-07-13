import { useState } from "react";
import type { FormEvent } from "react";
import { Calendar, ListOrdered, NotebookText, Sparkles } from "lucide-react";
import type { AuthUser, NovelSeries } from "../../../shared/types";
import { classNames, dateFormat, formatCount } from "../../lib";
import { CollectionAccessCard } from "../../shared";
import { NovelSerialPreview } from "../components/NovelSerialPreview";

export type NovelSeriesListPageProps = {
  seriesList: NovelSeries[];
  currentUser: AuthUser | null;
  onAuthRequired: () => void;
  onCreateSeries: (title: string) => Promise<string>;
  onOpenSeries: (seriesId: string) => void;
};

export function NovelSeriesListPage({
  seriesList,
  currentUser,
  onAuthRequired,
  onCreateSeries,
  onOpenSeries
}: NovelSeriesListPageProps) {
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const totalSerialEntries = seriesList.reduce((total, series) => total + series.novelCount, 0);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setSubmitting(true);
    setMessage("");
    try {
      const nextMessage = await onCreateSeries(title);
      setTitle("");
      setMessage(nextMessage);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to create serial.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!currentUser) {
    return (
      <section className="content-main collection-page series-page novel-dedicated-page novel-serials-page">
        <CollectionAccessCard kind="novelSerials" onAuthRequired={onAuthRequired} />
      </section>
    );
  }

  return (
    <section className="content-main collection-page series-page novel-dedicated-page novel-serials-page">
      <div className="settings-heading collection-heading">
        <div>
          <p className="eyebrow">Serials</p>
          <h1>Serials</h1>
          <p>Order your own works into chaptered reading sequences.</p>
        </div>
      </div>

      <div className="collection-summary-strip series-summary-strip novel-summary-strip" aria-label="Serial summary">
        <span>
          <ListOrdered size={17} />
          <strong>{formatCount(seriesList.length)}</strong>
          <small>serials</small>
        </span>
        <span>
          <NotebookText size={17} />
          <strong>{formatCount(totalSerialEntries)}</strong>
          <small>ordered entries</small>
        </span>
        <span>
          <Sparkles size={17} />
          <strong>{seriesList.length ? "Active" : "Draft"}</strong>
          <small>workspace</small>
        </span>
        <span>
          <Calendar size={17} />
          <strong>{seriesList[0] ? dateFormat.format(new Date(seriesList[0].updatedAt)) : "Pending"}</strong>
          <small>latest update</small>
        </span>
      </div>

      <form className="collection-page-create" onSubmit={handleSubmit}>
        <input
          value={title}
          minLength={2}
          maxLength={160}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="New serial title"
          required
        />
        <button className="primary-button" type="submit" disabled={submitting}>
          <ListOrdered size={17} />
          {submitting ? "Creating" : "Create"}
        </button>
      </form>
      {message ? <p className="auth-inline-message">{message}</p> : null}

      <div className="collection-folder-grid">
        {seriesList.map((series) => (
          <button
            className="collection-folder-card series-folder-card"
            key={series.id}
            type="button"
            onClick={() => onOpenSeries(series.id)}
          >
            <NovelSerialPreview count={series.novelCount} />
            <span>
              <strong>{series.title}</strong>
              <small>{formatCount(series.novelCount)} entries</small>
              <span className="collection-folder-meta">
                <em>{series.novelCount > 0 ? "Active run" : "Draft run"}</em>
                <em>Updated {dateFormat.format(new Date(series.updatedAt))}</em>
              </span>
            </span>
            <ListOrdered size={16} />
          </button>
        ))}
      </div>
      {seriesList.length === 0 ? (
        <p className="empty-feed">No serials yet. Create one, then assign chapters while writing.</p>
      ) : null}
    </section>
  );
}
