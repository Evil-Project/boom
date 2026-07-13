import type {
  MatureRating,
  NovelContentFormat,
  NovelSortMode,
  NovelVisibility,
  NovelTocItem
} from "../../shared/types";
import { Grid3X3, Heart, Bookmark, Eye, EyeOff, Lock, NotebookText } from "lucide-react";

export const novelSortOptions: { value: NovelSortMode; label: string; icon: typeof Grid3X3 }[] = [
  { value: "newest", label: "Newest", icon: Grid3X3 },
  { value: "most_liked", label: "Most liked", icon: Heart },
  { value: "most_bookmarked", label: "Most saved", icon: Bookmark },
  { value: "most_viewed", label: "Most read", icon: Eye },
  { value: "word_count", label: "Longest", icon: NotebookText }
];

export const novelVisibilityOptions: {
  value: NovelVisibility;
  label: string;
  icon: typeof Eye;
}[] = [
  { value: "public", label: "Public", icon: Eye },
  { value: "unlisted", label: "Unlisted", icon: EyeOff },
  { value: "private", label: "Private", icon: Lock }
];

export const novelSectionSlugs = [
  "home",
  "following",
  "creators",
  "tags",
  "novels",
  "rankings",
  "bookmarks",
  "collections",
  "terms",
  "privacy"
] as const;

export type NovelSection = (typeof novelSectionSlugs)[number];

export const novelSectionSlugSet = new Set<string>(novelSectionSlugs);

const authRequiredNovelSections = new Set<NovelSection>(["following", "tags", "bookmarks"]);

export const novelSectionRequiresAuth = (section: NovelSection) =>
  authRequiredNovelSections.has(section);

export const novelSectionAuthNotice = (section: NovelSection) => {
  if (section === "following") {
    return "Sign in to view novels from authors you follow.";
  }
  if (section === "tags") {
    return "Sign in to follow novel tags.";
  }
  if (section === "bookmarks") {
    return "Sign in to view your bookmarks.";
  }
  return "Sign in to continue.";
};

export type NovelEditInput = {
  title: string;
  content: string;
  description: string;
  tags: string;
  matureRating: MatureRating;
  visibility: NovelVisibility;
  isDraft: boolean;
  coverColor: string;
  contentFormat: NovelContentFormat;
  seriesId: string | null;
  chapterNumber: number | null;
};

export type NovelImportInput = {
  title: string;
  tags: string;
  matureRating: MatureRating;
  visibility: NovelVisibility;
  coverColor: string;
};

export type NovelSeriesSettingsInput = {
  title: string;
  description: string;
};

export type NovelProfileTab = "novels" | "public" | "private" | "readingLists" | "series";

export type { NovelTocItem };
