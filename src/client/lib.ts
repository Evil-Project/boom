export const classNames = (...values: Array<string | false | null | undefined>) =>
  values.filter(Boolean).join(" ");

export const numberFormat = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 1
});

export const dateFormat = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric"
});

export const fullDateFormat = new Intl.DateTimeFormat("en", {
  month: "long",
  day: "numeric",
  year: "numeric"
});

export const formatCount = (value: number) => numberFormat.format(value);

export const csrfHeaderName = "x-csrf-token";

const defaultApiTimeoutMs = 30_000;
const defaultApiUploadTimeoutMs = 120_000;
let currentApiCsrfToken = "";

export type ApiFetchInit = RequestInit & {
  timeoutMs?: number;
};

export type ApiUploadProgress = {
  loaded: number;
  total: number;
  percent: number | null;
};

export type ApiUploadInit = {
  method?: string;
  headers?: HeadersInit;
  timeoutMs?: number;
  signal?: AbortSignal | null;
  onProgress?: (progress: ApiUploadProgress) => void;
};

export type ApiErrorPayload = {
  message?: string;
  code?: string;
  retryAfter?: number;
  [key: string]: unknown;
};

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfter: number | null;
  readonly payload: ApiErrorPayload | null;

  constructor(
    message: string,
    options: {
      status?: number;
      code?: string;
      retryAfter?: number | null;
      payload?: ApiErrorPayload | null;
    } = {}
  ) {
    super(message);
    this.name = "ApiError";
    this.status = options.status ?? 0;
    this.code = options.code ?? "request_failed";
    this.retryAfter = options.retryAfter ?? null;
    this.payload = options.payload ?? null;
  }
}

export const setApiCsrfToken = (token: string | null | undefined) => {
  currentApiCsrfToken = token?.trim() ?? "";
};

const isSameOriginApiRequest = (input: RequestInfo | URL) => {
  const value = input instanceof Request ? input.url : String(input);
  if (value === "/api" || value.startsWith("/api/")) {
    return true;
  }
  if (typeof window === "undefined") {
    return false;
  }
  try {
    const url = new URL(value, window.location.origin);
    return (
      url.origin === window.location.origin &&
      (url.pathname === "/api" || url.pathname.startsWith("/api/"))
    );
  } catch {
    return false;
  }
};

const requestMethod = (input: RequestInfo | URL, init: RequestInit) =>
  (init.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();

export const apiFetch = async (
  input: RequestInfo | URL,
  init: ApiFetchInit = {}
): Promise<Response> => {
  const { timeoutMs = defaultApiTimeoutMs, ...requestInit } = init;
  const headers = new Headers(input instanceof Request ? input.headers : undefined);
  new Headers(requestInit.headers).forEach((value, name) => headers.set(name, value));
  if (!headers.has("accept")) {
    headers.set("accept", "application/json");
  }

  const method = requestMethod(input, requestInit);
  if (
    currentApiCsrfToken &&
    !["GET", "HEAD", "OPTIONS"].includes(method) &&
    isSameOriginApiRequest(input) &&
    !headers.get(csrfHeaderName)
  ) {
    headers.set(csrfHeaderName, currentApiCsrfToken);
  }

  const controller = new AbortController();
  const callerSignal = requestInit.signal ?? (input instanceof Request ? input.signal : undefined);
  const abortFromCaller = () => controller.abort(callerSignal?.reason);
  if (callerSignal?.aborted) {
    abortFromCaller();
  } else {
    callerSignal?.addEventListener("abort", abortFromCaller, { once: true });
  }

  const normalizedTimeoutMs = Number.isFinite(timeoutMs) ? Math.max(0, timeoutMs) : 0;
  const timeout = normalizedTimeoutMs
    ? globalThis.setTimeout(
        () => controller.abort(new DOMException("Request timed out.", "TimeoutError")),
        normalizedTimeoutMs
      )
    : undefined;

  try {
    return await fetch(input, {
      ...requestInit,
      credentials: "same-origin",
      headers,
      signal: controller.signal
    });
  } finally {
    if (timeout !== undefined) {
      globalThis.clearTimeout(timeout);
    }
    callerSignal?.removeEventListener("abort", abortFromCaller);
  }
};

const responsePayload = async (response: Response, fallbackMessage: string) => {
  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  const body = await response.text();
  if (!body) {
    return undefined;
  }
  if (!contentType.includes("application/json")) {
    throw new ApiError(fallbackMessage, {
      status: response.status,
      code: "invalid_response"
    });
  }
  try {
    return JSON.parse(body) as unknown;
  } catch {
    throw new ApiError(fallbackMessage, {
      status: response.status,
      code: "invalid_response"
    });
  }
};

const responseError = (
  response: Response,
  payload: unknown,
  fallbackMessage: string
) => {
  const errorPayload =
    payload && typeof payload === "object" ? (payload as ApiErrorPayload) : null;
  const retryAfterHeader = Number.parseInt(response.headers.get("retry-after") ?? "", 10);
  return new ApiError(
    typeof errorPayload?.message === "string" ? errorPayload.message : fallbackMessage,
    {
      status: response.status,
      code: typeof errorPayload?.code === "string" ? errorPayload.code : "request_failed",
      retryAfter:
        typeof errorPayload?.retryAfter === "number"
          ? errorPayload.retryAfter
          : Number.isFinite(retryAfterHeader)
            ? retryAfterHeader
            : null,
      payload: errorPayload
    }
  );
};

export const apiRequest = async <Payload,>(
  input: RequestInfo | URL,
  init: ApiFetchInit = {},
  fallbackMessage = "Request could not be completed."
): Promise<Payload> => {
  let response: Response;
  try {
    response = await apiFetch(input, init);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new ApiError(
      error instanceof DOMException && error.name === "TimeoutError"
        ? "Request timed out."
        : fallbackMessage,
      { code: error instanceof DOMException && error.name === "TimeoutError" ? "timeout" : "network_error" }
    );
  }

  const payload = await responsePayload(response, fallbackMessage);
  if (!response.ok) {
    throw responseError(response, payload, fallbackMessage);
  }
  return payload as Payload;
};

export const apiUploadRequest = <Payload,>(
  input: string | URL,
  body: Document | XMLHttpRequestBodyInit | null,
  init: ApiUploadInit = {},
  fallbackMessage = "Upload could not be completed."
): Promise<Payload> =>
  new Promise((resolve, reject) => {
    const {
      method = "POST",
      headers: initHeaders,
      timeoutMs = defaultApiUploadTimeoutMs,
      signal,
      onProgress
    } = init;
    const normalizedMethod = method.toUpperCase();
    const headers = new Headers(initHeaders);
    if (!headers.has("accept")) {
      headers.set("accept", "application/json");
    }
    if (
      currentApiCsrfToken &&
      !["GET", "HEAD", "OPTIONS"].includes(normalizedMethod) &&
      isSameOriginApiRequest(input) &&
      !headers.has(csrfHeaderName)
    ) {
      headers.set(csrfHeaderName, currentApiCsrfToken);
    }

    const request = new XMLHttpRequest();
    let settled = false;
    const abortFromCaller = () => request.abort();
    const cleanup = () => signal?.removeEventListener("abort", abortFromCaller);
    const resolveOnce = (payload: Payload) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      resolve(payload);
    };
    const rejectOnce = (error: unknown) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      reject(error);
    };
    request.open(normalizedMethod, String(input), true);
    request.withCredentials = isSameOriginApiRequest(input);
    const normalizedTimeoutMs = Number.isFinite(timeoutMs) ? Math.max(0, timeoutMs) : 0;
    request.timeout = normalizedTimeoutMs;
    headers.forEach((value, name) => request.setRequestHeader(name, value));

    request.upload.onprogress = (event) => {
      onProgress?.({
        loaded: event.loaded,
        total: event.lengthComputable ? event.total : 0,
        percent:
          event.lengthComputable && event.total > 0
            ? Math.round((event.loaded / event.total) * 100)
            : null
      });
    };
    request.onload = () => {
      if (request.status < 100) {
        rejectOnce(new ApiError(fallbackMessage, { code: "network_error" }));
        return;
      }
      const responseHeaders = new Headers();
      for (const name of ["content-type", "retry-after"]) {
        const value = request.getResponseHeader(name);
        if (value) {
          responseHeaders.set(name, value);
        }
      }
      const response = new Response(request.responseText || null, {
        status: request.status,
        statusText: request.statusText,
        headers: responseHeaders
      });
      void responsePayload(response, fallbackMessage)
        .then((payload) => {
          if (!response.ok) {
            throw responseError(response, payload, fallbackMessage);
          }
          if (payload === undefined) {
            throw new ApiError(fallbackMessage, {
              status: response.status,
              code: "invalid_response"
            });
          }
          resolveOnce(payload as Payload);
        })
        .catch(rejectOnce);
    };
    request.onerror = () =>
      rejectOnce(new ApiError(fallbackMessage, { code: "network_error" }));
    request.ontimeout = () =>
      rejectOnce(new ApiError("Request timed out.", { code: "timeout" }));
    request.onabort = () =>
      rejectOnce(
        signal?.reason instanceof Error
          ? signal.reason
          : new DOMException("Request was aborted.", "AbortError")
      );

    if (signal?.aborted) {
      rejectOnce(
        signal.reason instanceof Error
          ? signal.reason
          : new DOMException("Request was aborted.", "AbortError")
      );
      return;
    }
    signal?.addEventListener("abort", abortFromCaller, { once: true });
    request.send(body);
  });

export const readJsonResponse = async <Payload,>(
  response: Response,
  fallbackMessage = "Request could not be completed."
): Promise<Payload> => {
  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  const body = await response.text();

  if (!body) {
    return {} as Payload;
  }

  if (!contentType.includes("application/json")) {
    throw new Error(fallbackMessage);
  }

  try {
    return JSON.parse(body) as Payload;
  } catch {
    throw new Error(fallbackMessage);
  }
};

export const estimateReadMinutes = (wordCount: number) => Math.max(1, Math.ceil(wordCount / 200));

export const formatFileSize = (bytes: number) => {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  if (bytes >= 1024) {
    return `${Math.ceil(bytes / 1024)} KB`;
  }
  return `${bytes} B`;
};

export const formatDateTime = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unknown" : fullDateFormat.format(date);
};

export const parseTagListInput = (value: string) =>
  Array.from(
    new Set(
      value
        .split(/[\n,]+/)
        .map((tag) => tag.replace(/^#/, "").trim().toLowerCase())
        .filter(Boolean)
        .filter((tag) => tag.length <= 64 && !/[<>/]/.test(tag))
    )
  ).slice(0, 80);
