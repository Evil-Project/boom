import type { CSSProperties } from "react";
import { Bookmark, Eye, Heart } from "lucide-react";
import type { Novel } from "../../../shared/types";
import { DefaultAvatar } from "../../components/DefaultAvatar";
import { classNames, formatCount, dateFormat } from "../../lib";
import { novelVisibilityLabel } from "../utils";

export type NovelCardProps = {
  novel: Novel;
  index: number;
  rankingPosition?: number;
  onOpenNovel: (novelId: string) => void;
  onOpenProfile: (username: string) => void;
};

export function NovelCard({ novel, index, rankingPosition, onOpenNovel, onOpenProfile }: NovelCardProps) {
  const novelPath = `/novels/${encodeURIComponent(novel.id)}`;
  return (
    <article
      className="novel-card"
      style={{ "--novel-cover": novel.coverColor, animationDelay: `${Math.min(index * 36, 260)}ms` } as CSSProperties}
    >
      {rankingPosition ? <span className="novel-rank-badge">#{rankingPosition}</span> : null}
      <a
        className="novel-card-main"
        href={novelPath}
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
            return;
          }
          event.preventDefault();
          onOpenNovel(novel.id);
        }}
      >
        <span className="novel-spine" aria-hidden="true" />
        <span className="novel-card-content">
          <small>
            {novel.isDraft ? "Draft" : novelVisibilityLabel(novel.visibility)} · {novel.id}
          </small>
          <strong>{novel.title}</strong>
          <em>{novel.description || novel.excerpt}</em>
        </span>
      </a>
      <div className="novel-card-footer">
        <button className="creator-mini creator-mini-link" type="button" onClick={() => onOpenProfile(novel.creator.handle)}>
          {novel.creator.avatarUrl ? (
            <img src={novel.creator.avatarUrl} alt="" />
          ) : (
            <DefaultAvatar className="creator-mini-avatar" name={novel.creator.displayName} />
          )}
          <span>{novel.creator.displayName}</span>
        </button>
        <span>{novel.readMinutes} min</span>
      </div>
      <div className="novel-card-meta">
        <span>
          <Heart size={14} />
          {formatCount(novel.likeCount)}
        </span>
        <span>
          <Bookmark size={14} />
          {formatCount(novel.bookmarkCount)}
        </span>
        <span>
          <Eye size={14} />
          {formatCount(novel.viewCount)}
        </span>
        <span>{dateFormat.format(new Date(novel.createdAt))}</span>
      </div>
    </article>
  );
}
