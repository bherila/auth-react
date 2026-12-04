import type { AuthFormMethod, AuthJsonResponse } from './types';
import { getCsrfToken } from './webauthn-utils';

/** A failed auth request, carrying what the form needs to explain it. Internal to the package. */
export class AuthRequestError extends Error {
  constructor(
    message: string,
    public readonly result: AuthJsonResponse,
    public readonly status: number | null = null,
    public readonly retryAfterSeconds: number | null = null,
  ) {
    super(message);
    this.name = 'AuthRequestError';
  }
}

/**
 * Read a `Retry-After` header as whole seconds from now.
 *
 * The header is either a delay in seconds or an HTTP date. Anything unreadable, or a
 * date already in the past, yields `null` so the caller falls back to wording without
 * a number rather than showing a wrong one.
 */
export function parseRetryAfter(value: string | null | undefined, now: number = Date.now()): number | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  if (trimmed === '') return null;
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  const at = Date.parse(trimmed);
  if (Number.isNaN(at)) return null;
  const seconds = Math.ceil((at - now) / 1000);
  return seconds > 0 ? seconds : null;
}

/** The default text for an HTTP 429, naming the wait when the server sent one. */
export function defaultRateLimitMessage(retryAfterSeconds: number | null): string {
  if (retryAfterSeconds === null) return 'Too many attempts. Please wait a moment and try again.';
  if (retryAfterSeconds < 60) {
    return `Too many attempts. Please try again in ${retryAfterSeconds} second${retryAfterSeconds === 1 ? '' : 's'}.`;
  }
  const minutes = Math.ceil(retryAfterSeconds / 60);
  return `Too many attempts. Please try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`;
}

/** Replace a 429's message with `format(retryAfter)`; any other error keeps its own message. */
export function errorMessage(
  error: unknown,
  fallback: string,
  format: ((retryAfterSeconds: number | null) => string) | null = null,
): string {
  if (format && error instanceof AuthRequestError && error.status === 429) {
    return format(error.retryAfterSeconds);
  }
  return error instanceof Error ? error.message : fallback;
}

export async function sendForm(
  url: string,
  body: Record<string, unknown>,
  csrfToken?: string,
  method: AuthFormMethod = 'POST',
): Promise<AuthJsonResponse> {
  const response = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'X-CSRF-TOKEN': getCsrfToken(csrfToken),
    },
    body: JSON.stringify(body),
  });
  const status = typeof response.status === 'number' ? response.status : null;
  const retryAfter = status === 429 ? parseRetryAfter(response.headers?.get?.('Retry-After')) : null;
  let decoded: unknown;

  try {
    decoded = await response.json();
  } catch {
    if (status === 429) throw new AuthRequestError('Too Many Attempts.', {}, status, retryAfter);
    throw new AuthRequestError('The server returned an unexpected response. Please try again.', {}, status);
  }

  if (decoded === null || typeof decoded !== 'object' || Array.isArray(decoded)) {
    throw new AuthRequestError('The server returned an unexpected response. Please try again.', {}, status);
  }

  const result = decoded as AuthJsonResponse;

  if (!response.ok) {
    throw new AuthRequestError(result.message || result.error || 'Request failed', result, status, retryAfter);
  }

  return result;
}

/**
 * Resolve a server-sent redirect into an http(s) URL that is safe to navigate to, or `null`.
 *
 * Relative URLs resolve against the current page; `javascript:`, `data:` and any other
 * scheme are refused, because a navigation to them executes rather than navigates.
 */
export function safeRedirectUrl(url: unknown, base?: string): string | null {
  if (typeof url !== 'string' || url.trim() === '') return null;
  const resolvedBase = base ?? (typeof window !== 'undefined' ? window.location.href : undefined);
  try {
    const parsed = resolvedBase === undefined ? new URL(url) : new URL(url, resolvedBase);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}
