import DOMPurify from "dompurify";
import { marked } from "marked";
import type { NovelContentFormat, NovelTocItem } from "../../shared/types";

export const slugifyNovelTocId = (value: string, fallbackIndex: number) =>
  `sec_${value
    .trim()
    .toLowerCase()
    .replace(/['"]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40) || `section_${fallbackIndex + 1}`}`;

export const extractNovelToc = (content: string, format: NovelContentFormat) => {
  if (format !== "markdown") {
    return [] as NovelTocItem[];
  }
  return content
    .split(/\r?\n/)
    .map((line, index) => {
      const match = /^(#{1,6})\s+(.+?)\s*$/.exec(line);
      if (!match) {
        return null;
      }
      return {
        id: slugifyNovelTocId(match[2], index),
        text: match[2],
        level: match[1].length
      } satisfies NovelTocItem;
    })
    .filter((item): item is NovelTocItem => Boolean(item));
};

export const renderNovelMarkdown = (markdown: string) => {
  const toc = extractNovelToc(markdown, "markdown");
  const rendered = marked.parse(markdown, { breaks: true, gfm: true }) as string;
  if (typeof window === "undefined") {
    return DOMPurify.sanitize(rendered, { USE_PROFILES: { html: true } });
  }
  const parser = new window.DOMParser();
  const doc = parser.parseFromString(rendered, "text/html");
  const headings = Array.from(doc.querySelectorAll("h1, h2, h3, h4, h5, h6"));
  headings.forEach((heading, index) => {
    const tocItem = toc[index];
    if (tocItem) {
      heading.id = tocItem.id;
    }
  });
  return DOMPurify.sanitize(doc.body.innerHTML, { USE_PROFILES: { html: true } });
};
