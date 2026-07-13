import type { NovelVisibility } from "../../shared/types";
import { novelVisibilityOptions } from "./types";

export const novelVisibilityLabel = (visibility: NovelVisibility) =>
  novelVisibilityOptions.find((option) => option.value === visibility)?.label ?? "Public";

export const isNovelSearchSuggestions = (
  suggestions: import("../../shared/types").SearchSuggestionsResponse | import("../../shared/types").NovelSearchSuggestionsResponse | null
): suggestions is import("../../shared/types").NovelSearchSuggestionsResponse =>
  Boolean(suggestions && "novels" in suggestions);
