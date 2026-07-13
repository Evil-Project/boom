import type { Hono } from "hono";
import type { NovelMutationResponse, NovelImportResponse, NovelContentFormat } from "../../shared/types";
import {
  getCurrentUser,
  enforceRateLimit,
  rateLimitDefaults,
  validateCsrf,
  parseJson,
  novelCreateSchema,
  verifyTurnstile,
  matureAccessFor,
  createNovelInD1,
  normalizeUploadFiles,
  multipartRequestSizeError,
  novelImportFormSchema,
  textFromImportedNovelFile,
  importedNovelTitle,
  excerptFromBody
} from "../index";
import { maxNovelImportBytes, novelContentMaxLength } from "../constants";

type NovelApp = Hono<{ Bindings: Env }>;

const safeNovelImportErrors = new Set([
  "Novel import files must be 2 MB or smaller.",
  "EPUB archive is invalid.",
  "ZIP64 EPUB entries are not supported.",
  "This EPUB uses compressed entries that this runtime cannot import.",
  "This EPUB compression method is not supported.",
  "EPUB expanded content is too large to import."
]);

export function registerNovelCreateRoutes(app: NovelApp) {
  app.post("/api/novels", async (context) => {
    if (!context.env.DB) {
      return context.json({ message: "D1 database is required." }, 503);
    }
    const user = await getCurrentUser(context.env.DB, context.req.raw);
    if (!user) {
      return context.json({ message: "Sign in to publish novels." }, 401);
    }
    if (!user.emailVerified) {
      return context.json({ message: "Verify your email before publishing novels." }, 403);
    }
    const rateLimitError = await enforceRateLimit(context, {
      action: "novels:create",
      userId: user.id,
      ...rateLimitDefaults.uploads
    });
    if (rateLimitError) {
      return rateLimitError;
    }
    const csrfError = await validateCsrf(context);
    if (csrfError) {
      return csrfError;
    }
    const parsed = await parseJson(context, novelCreateSchema);
    if (!parsed.success) {
      return context.json({ message: "Novel details are invalid." }, 400);
    }
    const turnstile = await verifyTurnstile(context, parsed.data.turnstileToken, "upload");
    if (!turnstile.ok) {
      return context.json({ message: turnstile.message }, 403);
    }
    const matureAccess = matureAccessFor(context, user);
    if (parsed.data.matureRating !== "general" && !matureAccess.allowed) {
      return context.json({ message: "Verify your age before publishing mature novels." }, 403);
    }
    let created: Awaited<ReturnType<typeof createNovelInD1>>;
    try {
      created = await createNovelInD1(context.env.DB, user, matureAccess, parsed.data);
    } catch (error) {
      if (error instanceof Error && error.message === "Choose one of your own novel series.") {
        return context.json({ message: error.message }, 400);
      }
      console.error("Unable to create novel", error);
      return context.json({ message: "Novel could not be created." }, 500);
    }
    return context.json<NovelMutationResponse>(
      {
        novel: created.novel,
        message: created.isDraft ? "Draft saved." : "Novel published."
      },
      201
    );
  });

  app.post("/api/novels/import", async (context) => {
    if (!context.env.DB) {
      return context.json({ message: "D1 database is required." }, 503);
    }
    const user = await getCurrentUser(context.env.DB, context.req.raw);
    if (!user) {
      return context.json({ message: "Sign in to import novels." }, 401);
    }
    if (!user.emailVerified) {
      return context.json({ message: "Verify your email before importing novels." }, 403);
    }
    const rateLimitError = await enforceRateLimit(context, {
      action: "novels:import",
      userId: user.id,
      ...rateLimitDefaults.uploads
    });
    if (rateLimitError) {
      return rateLimitError;
    }
    const csrfError = await validateCsrf(context);
    if (csrfError) {
      return csrfError;
    }
    const requestSizeError = multipartRequestSizeError(
      context,
      maxNovelImportBytes,
      "Novel import uploads must be 2 MB or smaller."
    );
    if (requestSizeError) {
      return requestSizeError;
    }
    const body = await context.req.parseBody({ all: true });
    const files = normalizeUploadFiles(body.file ?? body.files);
    const parsed = novelImportFormSchema.safeParse({
      title: body.title,
      tags: body.tags,
      matureRating: body.matureRating,
      visibility: body.visibility,
      coverColor: body.coverColor,
      turnstileToken: body.turnstileToken
    });
    if (!parsed.success) {
      return context.json({ message: "Import metadata is invalid." }, 400);
    }
    const turnstile = await verifyTurnstile(context, parsed.data.turnstileToken, "upload");
    if (!turnstile.ok) {
      return context.json({ message: turnstile.message }, 403);
    }
    const matureAccess = matureAccessFor(context, user);
    if (parsed.data.matureRating !== "general" && !matureAccess.allowed) {
      return context.json({ message: "Verify your age before importing mature novels." }, 403);
    }
    if (files.length !== 1) {
      return context.json({ message: "Choose exactly one TXT, Markdown, or EPUB file." }, 400);
    }
    const file = files[0];
    const fileName = file.name.toLowerCase();
    const allowed =
      fileName.endsWith(".txt") ||
      fileName.endsWith(".md") ||
      fileName.endsWith(".markdown") ||
      fileName.endsWith(".epub") ||
      file.type === "text/plain" ||
      file.type === "text/markdown" ||
      file.type === "application/epub+zip";
    if (!allowed) {
      return context.json({ message: "Novel imports support TXT, Markdown, and EPUB files." }, 415);
    }
    let content: string;
    try {
      content = await textFromImportedNovelFile(file);
    } catch (error) {
      if (error instanceof Error && safeNovelImportErrors.has(error.message)) {
        return context.json({ message: error.message }, 400);
      }
      console.error("Unable to read novel import file", error);
      return context.json({ message: "Import file could not be read." }, 400);
    }
    if (!content) {
      return context.json({ message: "Import file did not contain readable text." }, 400);
    }
    if (content.length > novelContentMaxLength) {
      return context.json({ message: "Imported novel text must be 500,000 characters or fewer." }, 413);
    }
    const contentFormat: NovelContentFormat =
      fileName.endsWith(".md") || fileName.endsWith(".markdown") ? "markdown" : "plain";
    let created: Awaited<ReturnType<typeof createNovelInD1>>;
    try {
      created = await createNovelInD1(context.env.DB, user, matureAccess, {
        title: parsed.data.title || importedNovelTitle(file.name),
        content,
        description: excerptFromBody(content),
        tags: parsed.data.tags,
        matureRating: parsed.data.matureRating,
        visibility: parsed.data.visibility,
        isDraft: true,
        coverColor: parsed.data.coverColor,
        coverImageUrl: null,
        seriesId: null,
        chapterNumber: null,
        contentFormat
      });
    } catch (error) {
      console.error("Unable to save imported novel", error);
      return context.json({ message: "Imported novel could not be saved." }, 500);
    }
    return context.json<NovelImportResponse>(
      {
        novel: created.novel,
        message: "Novel imported as a draft."
      },
      201
    );
  });
}
