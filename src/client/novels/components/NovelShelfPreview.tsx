import { FolderOpen } from "lucide-react";

export function NovelShelfPreview({ count }: { count: number }) {
  if (count === 0) {
    return (
      <span className="collection-folder-icon">
        <FolderOpen size={22} />
      </span>
    );
  }
  return (
    <span className="novel-folder-preview" aria-hidden="true">
      {[0, 1, 2].map((index) => (
        <span key={index}>{index < count ? "Aa" : ""}</span>
      ))}
    </span>
  );
}
