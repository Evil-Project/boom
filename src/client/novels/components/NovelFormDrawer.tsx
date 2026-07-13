import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  Check,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileText,
  NotebookText,
  X
} from "lucide-react";
import type {
  MatureAccess,
  MatureRating,
  Novel,
  NovelContentFormat,
  NovelSeries,
  NovelVisibility
} from "../../../shared/types";
import {
  classNames,
  estimateReadMinutes,
  formatCount,
  parseTagListInput
} from "../../lib";
import { novelVisibilityOptions, type NovelEditInput, type NovelImportInput } from "../types";
import { renderNovelMarkdown } from "../markdown";
import { TagChipEditor, TurnstileWidget, matureAccessLabel } from "../../shared";

export type NovelFormDrawerProps = {
  open: boolean;
  mode: "create" | "edit";
  novel: Novel | null;
  message: string;
  siteKey: string;
  matureAccess: MatureAccess | null;
  seriesList: NovelSeries[];
  submitting: boolean;
  onClose: () => void;
  onOpenPrivacySecurity: () => void;
  onSubmit: (input: NovelEditInput, turnstileToken: string) => Promise<string>;
  onImport: (input: NovelImportInput, file: File, turnstileToken: string) => Promise<string>;
};

export function NovelFormDrawer({
  open,
  mode,
  novel,
  message,
  siteKey,
  matureAccess,
  seriesList,
  submitting,
  onClose,
  onOpenPrivacySecurity,
  onSubmit,
  onImport
}: NovelFormDrawerProps) {
  const [input, setInput] = useState<NovelEditInput>({
    title: "",
    content: "",
    description: "",
    tags: "original",
    matureRating: "general",
    visibility: "public",
    isDraft: false,
    coverColor: "#fa9ebc",
    contentFormat: "markdown",
    seriesId: null,
    chapterNumber: null
  });
  const [turnstileToken, setTurnstileToken] = useState("");
  const [importInput, setImportInput] = useState<NovelImportInput>({
    title: "",
    tags: "imported",
    matureRating: "general",
    visibility: "private",
    coverColor: "#fa9ebc"
  });
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importTurnstileToken, setImportTurnstileToken] = useState("");
  const [importMessage, setImportMessage] = useState("");
  const [localMessage, setLocalMessage] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const matureBlocked = matureAccess ? !matureAccess.allowed : true;
  const wordCount = input.content.trim().split(/\s+/).filter(Boolean).length;
  const previewHtml = useMemo(
    () => (input.contentFormat === "markdown" ? renderNovelMarkdown(input.content) : ""),
    [input.content, input.contentFormat]
  );

  useEffect(() => {
    if (!open) {
      return;
    }
    setInput(
      novel
        ? {
            title: novel.title,
            content: novel.body,
            description: novel.description,
            tags: novel.tags.join(", "),
            matureRating: novel.matureRating,
            visibility: novel.visibility,
            isDraft: novel.isDraft,
            coverColor: novel.coverColor,
            contentFormat: novel.contentFormat,
            seriesId: novel.seriesId,
            chapterNumber: novel.chapterNumber
          }
        : {
            title: "",
            content: "",
            description: "",
            tags: "original",
            matureRating: "general",
            visibility: "public",
            isDraft: false,
            coverColor: "#fa9ebc",
            contentFormat: "markdown",
            seriesId: null,
            chapterNumber: null
          }
    );
    setTurnstileToken("");
    setImportInput({
      title: "",
      tags: "imported",
      matureRating: "general",
      visibility: "private",
      coverColor: "#fa9ebc"
    });
    setImportFile(null);
    setImportTurnstileToken("");
    setImportMessage("");
    setLocalMessage("");
    setPreviewOpen(false);
  }, [novel, open]);

  const updateInput = <Key extends keyof NovelEditInput>(
    key: Key,
    value: NovelEditInput[Key]
  ) => {
    setInput((current) => ({ ...current, [key]: value }));
  };

  const updateImportInput = <Key extends keyof NovelImportInput>(
    key: Key,
    value: NovelImportInput[Key]
  ) => {
    setImportInput((current) => ({ ...current, [key]: value }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) {
      return;
    }
    if (mode === "create" && !turnstileToken) {
      setLocalMessage("Complete the check first.");
      return;
    }
    setLocalMessage("");
    try {
      setLocalMessage(await onSubmit(input, turnstileToken));
      setTurnstileToken("");
      window.turnstile?.reset();
    } catch (error) {
      setLocalMessage(error instanceof Error ? error.message : "Unable to save novel.");
    }
  };

  const handleImportSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) {
      return;
    }
    if (!importFile) {
      setImportMessage("Choose a TXT, Markdown, or EPUB file.");
      return;
    }
    if (!importTurnstileToken) {
      setImportMessage("Complete the check first.");
      return;
    }
    setImportMessage("");
    try {
      setImportMessage(await onImport(importInput, importFile, importTurnstileToken));
      setImportFile(null);
      setImportTurnstileToken("");
      window.turnstile?.reset();
    } catch (error) {
      setImportMessage(error instanceof Error ? error.message : "Unable to import novel.");
      setImportTurnstileToken("");
      window.turnstile?.reset();
    }
  };

  return (
    <div className={classNames("drawer-backdrop", open && "is-open")}>
      <aside className="upload-drawer novel-form-drawer" aria-hidden={!open}>
        <div className="drawer-header">
          <div>
            <p className="eyebrow">Novel studio</p>
            <h2>{mode === "edit" ? "Edit work" : "New novel"}</h2>
          </div>
          <button className="close-button" type="button" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>
        <div className="drawer-stats-strip" aria-label="Novel draft summary">
          <span>
            <NotebookText size={15} />
            <small>Words</small>
            <strong>{formatCount(wordCount)}</strong>
          </span>
          <span>
            <Clock size={15} />
            <small>Read</small>
            <strong>{estimateReadMinutes(wordCount)} min</strong>
          </span>
          <span>
            <Eye size={15} />
            <small>Visibility</small>
            <strong>{input.isDraft ? "Draft" : novelVisibilityOptions.find((option) => option.value === input.visibility)?.label ?? "Public"}</strong>
          </span>
        </div>
        {mode === "create" ? (
          <form className="novel-import-panel" onSubmit={handleImportSubmit}>
            <div className="panel-title">
              <FileText size={18} />
              Import manuscript
            </div>
            <label>
              File
              <input
                type="file"
                accept=".txt,.md,.markdown,.epub,text/plain,text/markdown,application/epub+zip"
                onChange={(event) => setImportFile(event.target.files?.[0] ?? null)}
              />
            </label>
            <div className="form-grid">
              <label>
                Draft title
                <input
                  value={importInput.title}
                  maxLength={160}
                  onChange={(event) => updateImportInput("title", event.target.value)}
                  placeholder={importFile ? importFile.name.replace(/\.[^.]+$/, "") : "Use filename"}
                />
              </label>
              <TagChipEditor
                active={open && mode === "create"}
                label="Tags"
                tags={parseTagListInput(importInput.tags)}
                placeholder="serial, original, mystery"
                suggestionContext="novels"
                onTagsChange={(nextTags) => updateImportInput("tags", nextTags.join(", "))}
              />
            </div>
            <div className="form-grid">
              <label>
                Mature rating
                <select
                  value={importInput.matureRating}
                  disabled={matureBlocked}
                  onChange={(event) => updateImportInput("matureRating", event.target.value as MatureRating)}
                >
                  <option value="general">General</option>
                  <option value="restricted">Restricted</option>
                  <option value="adult">Adult</option>
                </select>
              </label>
              <label>
                Visibility
                <select
                  value={importInput.visibility}
                  onChange={(event) => updateImportInput("visibility", event.target.value as NovelVisibility)}
                >
                  {novelVisibilityOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Cover color
              <input
                type="color"
                value={importInput.coverColor}
                onChange={(event) => updateImportInput("coverColor", event.target.value)}
              />
            </label>
            <TurnstileWidget siteKey={siteKey} action="upload" onToken={setImportTurnstileToken} compact />
            <button className="secondary-button" type="submit" disabled={submitting}>
              <Download size={16} />
              {submitting ? "Importing" : "Import as draft"}
            </button>
            {importMessage ? <p className="upload-message">{importMessage}</p> : null}
          </form>
        ) : null}
        <form className="upload-form novel-form" onSubmit={handleSubmit}>
          <label>
            Title
            <input
              value={input.title}
              minLength={2}
              maxLength={160}
              required
              onChange={(event) => updateInput("title", event.target.value)}
            />
          </label>
          <label>
            Description
            <textarea
              value={input.description}
              rows={3}
              maxLength={1200}
              onChange={(event) => updateInput("description", event.target.value)}
            />
          </label>
          <TagChipEditor
            active={open}
            label="Tags"
            tags={parseTagListInput(input.tags)}
            placeholder="serial, original, mystery"
            suggestionContext="novels"
            onTagsChange={(nextTags) => updateInput("tags", nextTags.join(", "))}
          />
          <div className="novel-editor-toolbar">
            <label>
              Format
              <select
                value={input.contentFormat}
                onChange={(event) => updateInput("contentFormat", event.target.value as NovelContentFormat)}
              >
                <option value="markdown">Markdown</option>
                <option value="plain">Plain text</option>
              </select>
            </label>
            <button
              className={classNames("secondary-button", previewOpen && "is-active")}
              type="button"
              onClick={() => setPreviewOpen((value) => !value)}
              disabled={input.contentFormat !== "markdown"}
            >
              <Eye size={16} />
              Preview
            </button>
          </div>
          <label>
            Content
            <textarea
              className="novel-content-input"
              value={input.content}
              minLength={1}
              maxLength={500000}
              rows={18}
              required
              onChange={(event) => updateInput("content", event.target.value)}
            />
          </label>
          {previewOpen && input.contentFormat === "markdown" ? (
            <section className="novel-markdown-preview" aria-label="Markdown preview">
              {previewHtml ? (
                <div dangerouslySetInnerHTML={{ __html: previewHtml }} />
              ) : (
                <p className="muted">Preview appears as you write.</p>
              )}
            </section>
          ) : null}
          <div className="novel-form-meta">
            <span>{formatCount(wordCount)} words</span>
            <span>{estimateReadMinutes(wordCount)} min read</span>
          </div>
          <div className="form-grid">
            <label>
              Mature rating
              <select
                value={input.matureRating}
                disabled={matureBlocked}
                onChange={(event) => updateInput("matureRating", event.target.value as MatureRating)}
              >
                <option value="general">General</option>
                <option value="restricted">Restricted</option>
                <option value="adult">Adult</option>
              </select>
            </label>
            <label>
              Visibility
              <select
                value={input.visibility}
                onChange={(event) => updateInput("visibility", event.target.value as NovelVisibility)}
              >
                {novelVisibilityOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className={classNames("draft-toggle", input.isDraft && "is-active")}>
            <input
              type="checkbox"
              checked={input.isDraft}
              onChange={(event) => updateInput("isDraft", event.target.checked)}
            />
            <span className="draft-toggle-box" aria-hidden="true">
              <Check size={15} />
            </span>
            <span className="draft-toggle-copy">
              <strong>Save as draft</strong>
              <small>Keep it private until you are ready to publish.</small>
            </span>
          </label>
          <label>
            Cover color
            <input
              type="color"
              value={input.coverColor}
              onChange={(event) => updateInput("coverColor", event.target.value)}
            />
          </label>
          <div className="form-grid">
            <label>
              Serial
              <select
                value={input.seriesId ?? ""}
                onChange={(event) => updateInput("seriesId", event.target.value || null)}
              >
                <option value="">Standalone</option>
                {seriesList.map((series) => (
                  <option key={series.id} value={series.id}>
                    {series.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Chapter
              <input
                type="number"
                min={1}
                max={9999}
                value={input.chapterNumber ?? ""}
                onChange={(event) =>
                  updateInput(
                    "chapterNumber",
                    event.target.value ? Number(event.target.value) : null
                  )
                }
                disabled={!input.seriesId}
              />
            </label>
          </div>
          {matureBlocked ? (
            <div className="inline-alert">
              <EyeOff size={16} />
              <span>{matureAccessLabel(matureAccess)}</span>
              <button className="text-button" type="button" onClick={onOpenPrivacySecurity}>
                Settings
              </button>
            </div>
          ) : null}
          {mode === "create" ? (
            <TurnstileWidget siteKey={siteKey} action="upload" onToken={setTurnstileToken} compact />
          ) : null}
          <button className="primary-button" type="submit" disabled={submitting}>
            <NotebookText size={18} />
            {submitting ? "Saving" : input.isDraft ? "Save draft" : "Publish"}
          </button>
          {localMessage || message ? (
            <p className="upload-message">{localMessage || message}</p>
          ) : null}
        </form>
      </aside>
    </div>
  );
}
