import * as React from 'react';

import type { ApiCredentialRequestResult } from './api-credentials-section';
import type { AuthComponentSet } from './types';

/** Events auth-laravel's audit logger records (`BWH\Auth\Models\AuthAuditLog::EVENT_*`). */
export type AuthAuditEvent =
  | 'login_succeeded'
  | 'login_failed'
  | 'login_blocked'
  | 'logged_out'
  | 'two_factor_challenge_created'
  | 'two_factor_succeeded'
  | 'two_factor_failed'
  | 'two_factor_reported_suspicious'
  | 'passkey_registered'
  | 'passkey_deleted'
  | 'passkey_login_succeeded'
  | 'passkey_login_failed'
  | 'password_reset_requested'
  | 'password_reset_completed'
  | 'password_changed';

/** One row of `GET /api/auth/audit-log`: an `auth_audit_log` record as the server serialises it. */
export interface AuthAuditLogEntry {
  id: number;
  user_id: number | null;
  acting_user_id: number | null;
  email: string | null;
  /** A known `AuthAuditEvent`, or an event an application records itself. */
  event: AuthAuditEvent | (string & {});
  /** `password`, `passkey`, `two_factor`, another method an application records, or `null`. */
  auth_method: string | null;
  succeeded: boolean;
  reason: string | null;
  /** Text form (IPv4 or IPv6); the server stores it as binary and converts it back. */
  ip_address: string | null;
  user_agent: string | null;
  session_id: string | null;
  is_suspicious: boolean;
  metadata: Record<string, unknown> | null;
  /** ISO-8601 timestamps. */
  created_at: string | null;
  updated_at: string | null;
  /** Not sent by auth-laravel; shown when an application adds a location to each row. */
  location?: string | null;
}

/** The Laravel length-aware paginator body the endpoint returns. */
export interface AuthAuditLogPage {
  current_page: number;
  data: AuthAuditLogEntry[];
  last_page: number;
  per_page: number;
  total: number;
  from: number | null;
  to: number | null;
  next_page_url: string | null;
  prev_page_url: string | null;
}

/** The events `SignInHistory` shows by default: sign-in attempts and their second factor. */
export const SIGN_IN_AUDIT_EVENTS: readonly AuthAuditEvent[] = [
  'login_succeeded',
  'login_failed',
  'login_blocked',
  'passkey_login_succeeded',
  'passkey_login_failed',
  'two_factor_succeeded',
  'two_factor_failed',
  'two_factor_reported_suspicious',
];

const DEFAULT_EVENT_LABELS: Record<AuthAuditEvent, string> = {
  login_succeeded: 'Signed in',
  login_failed: 'Sign-in failed',
  login_blocked: 'Sign-in blocked',
  logged_out: 'Signed out',
  two_factor_challenge_created: 'Verification code sent',
  two_factor_succeeded: 'Verification code accepted',
  two_factor_failed: 'Verification code rejected',
  two_factor_reported_suspicious: 'Reported as not me',
  passkey_registered: 'Passkey added',
  passkey_deleted: 'Passkey removed',
  passkey_login_succeeded: 'Signed in with a passkey',
  passkey_login_failed: 'Passkey sign-in failed',
  password_reset_requested: 'Password reset requested',
  password_reset_completed: 'Password reset',
  password_changed: 'Password changed',
};

const DEFAULT_METHOD_LABELS: Record<string, string> = {
  password: 'Password',
  passkey: 'Passkey',
  two_factor: 'Email code',
};

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function parseEntry(value: unknown): AuthAuditLogEntry | null {
  if (typeof value !== 'object' || value === null) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== 'number' || typeof row.event !== 'string') return null;
  const metadata = typeof row.metadata === 'object' && row.metadata !== null && !Array.isArray(row.metadata)
    ? row.metadata as Record<string, unknown>
    : null;
  const location = typeof row.location === 'string'
    ? row.location
    : typeof metadata?.location === 'string' ? metadata.location : null;

  return {
    id: row.id,
    user_id: typeof row.user_id === 'number' ? row.user_id : null,
    acting_user_id: typeof row.acting_user_id === 'number' ? row.acting_user_id : null,
    email: isNullableString(row.email) ? row.email : null,
    event: row.event,
    auth_method: isNullableString(row.auth_method) ? row.auth_method : null,
    succeeded: row.succeeded === true || row.succeeded === 1,
    reason: isNullableString(row.reason) ? row.reason : null,
    ip_address: isNullableString(row.ip_address) ? row.ip_address : null,
    user_agent: isNullableString(row.user_agent) ? row.user_agent : null,
    session_id: isNullableString(row.session_id) ? row.session_id : null,
    is_suspicious: row.is_suspicious === true || row.is_suspicious === 1,
    metadata,
    created_at: isNullableString(row.created_at) ? row.created_at : null,
    updated_at: isNullableString(row.updated_at) ? row.updated_at : null,
    location,
  };
}

/**
 * Validate an audit-log response into a page that is safe to render, or `null` if it is not one.
 * Malformed rows are dropped rather than failing the whole page.
 */
export function parseAuthAuditLogPage(payload: unknown): AuthAuditLogPage | null {
  if (typeof payload !== 'object' || payload === null || !Array.isArray((payload as { data?: unknown }).data)) return null;
  const page = payload as Record<string, unknown>;
  const data = (page.data as unknown[]).flatMap((row) => {
    const entry = parseEntry(row);
    return entry === null ? [] : [entry];
  });
  const number = (value: unknown, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
  const currentPage = number(page.current_page, 1);

  return {
    current_page: currentPage,
    data,
    last_page: number(page.last_page, currentPage),
    per_page: number(page.per_page, data.length),
    total: number(page.total, data.length),
    from: typeof page.from === 'number' ? page.from : null,
    to: typeof page.to === 'number' ? page.to : null,
    next_page_url: typeof page.next_page_url === 'string' ? page.next_page_url : null,
    prev_page_url: typeof page.prev_page_url === 'string' ? page.prev_page_url : null,
  };
}

/**
 * Performs one GET in place of the built-in `fetch`, e.g. through the app's own HTTP client.
 * Resolve with the parsed paginator body as `payload`, or with `{ ok: false, status, message }`.
 */
export type SignInHistoryRequest = (url: string) => Promise<ApiCredentialRequestResult>;

/** Only `Button` is required. `Alert` (errors) and `Badge` (result and flag labels) fall back to native elements. */
export type SignInHistoryComponents = Pick<AuthComponentSet, 'Button'> & Partial<Pick<AuthComponentSet, 'Alert' | 'Badge'>>;

export interface SignInHistoryProps {
  components: SignInHistoryComponents;
  /** The audit-log endpoint. Defaults to auth-laravel's `/api/auth/audit-log`. */
  url?: string;
  /** Rows per request, 1 to 100 (the server's limit). Defaults to 20. */
  perPage?: number;
  /** Events to show. Defaults to `SIGN_IN_AUDIT_EVENTS`; `'all'` shows every recorded event. */
  events?: readonly string[] | 'all';
  /** Replaces the built-in `fetch`. */
  request?: SignInHistoryRequest;
  /** Formats `created_at`. Defaults to the browser's locale date and time. */
  formatTime?: (iso: string) => string;
  eventLabels?: Partial<Record<string, React.ReactNode>>;
  methodLabels?: Partial<Record<string, React.ReactNode>>;
  emptyMessage?: React.ReactNode;
  /** Accessible name for the table. */
  label?: string;
  className?: string;
  onError?: (message: string) => void;
}

function withQuery(url: string, params: Record<string, string>): string {
  const query = new URLSearchParams(params).toString();
  const hashIndex = url.indexOf('#');
  const base = hashIndex === -1 ? url : url.slice(0, hashIndex);
  return `${base}${base.includes('?') ? '&' : '?'}${query}`;
}

function refusal(status: number, payload: unknown): string {
  if (status === 401 || status === 419) return 'Your session has expired. Reload the page and sign in again.';
  if (status === 404) return 'Sign-in history is not available.';
  if (status === 403) return 'You do not have permission to view this sign-in history.';
  const message = typeof payload === 'object' && payload !== null ? (payload as { message?: unknown }).message : undefined;
  return typeof message === 'string' && message !== '' ? message : 'Sign-in history could not be loaded.';
}

async function loadPage(url: string, request: SignInHistoryRequest | undefined): Promise<{ ok: true; page: AuthAuditLogPage } | { ok: false; message: string }> {
  const unreachable = 'The server could not be reached. Check the connection and try again.';
  let status: number;
  let payload: unknown;

  if (request) {
    let result: ApiCredentialRequestResult;
    try {
      result = await request(url);
    } catch {
      return { ok: false, message: unreachable };
    }
    if (!result.ok) return { ok: false, message: result.message };
    status = result.status;
    payload = result.payload;
  } else {
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'GET',
        credentials: 'same-origin',
        headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      });
    } catch {
      return { ok: false, message: unreachable };
    }
    status = response.status;
    payload = await response.json().catch(() => null);
    if (!response.ok) return { ok: false, message: refusal(status, payload) };
  }

  const page = parseAuthAuditLogPage(payload);
  return page === null
    ? { ok: false, message: 'The server returned an unexpected response. Please try again.' }
    : { ok: true, page };
}

function defaultFormatTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString();
}

/**
 * The signed-in person's recent sign-in activity, read from auth-laravel's audit-log
 * endpoint (`GET /api/auth/audit-log`, enabled by `bherila-auth.audit.routes_enabled`,
 * session-authenticated). Newest first, with "Load more" for older pages.
 */
export function SignInHistory({
  components,
  url = '/api/auth/audit-log',
  perPage = 20,
  events = SIGN_IN_AUDIT_EVENTS,
  request,
  formatTime = defaultFormatTime,
  eventLabels = {},
  methodLabels = {},
  emptyMessage = 'No sign-in activity yet.',
  label = 'Sign-in history',
  className,
  onError,
}: SignInHistoryProps) {
  if (!components?.Button) throw new Error('bwh-auth requires an injected Button component');
  const { Button, Alert, Badge } = components;
  const [rows, setRows] = React.useState<AuthAuditLogEntry[]>([]);
  const [page, setPage] = React.useState<AuthAuditLogPage | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const size = Math.min(Math.max(Math.trunc(perPage) || 20, 1), 100);
  // Only the newest request may update the view, so a slow response for a previous URL
  // (another account, say) can never replace the current one.
  const generation = React.useRef(0);
  const context = React.useRef({ request, onError });
  context.current = { request, onError };

  const load = React.useCallback(async (pageNumber: number) => {
    generation.current += 1;
    const mine = generation.current;
    setLoading(true);
    setError(null);
    const result = await loadPage(withQuery(url, { per_page: String(size), page: String(pageNumber) }), context.current.request);
    if (mine !== generation.current) return;
    setLoading(false);
    if (!result.ok) {
      setError(result.message);
      context.current.onError?.(result.message);
      return;
    }
    setPage(result.page);
    setRows((current) => {
      if (pageNumber === 1) return result.page.data;
      const seen = new Set(current.map((row) => row.id));
      return [...current, ...result.page.data.filter((row) => !seen.has(row.id))];
    });
  }, [url, size]);

  React.useEffect(() => {
    setRows([]);
    setPage(null);
    void load(1);
    return () => {
      generation.current += 1;
    };
  }, [load]);

  const shown = events === 'all' ? rows : rows.filter((row) => events.includes(row.event));
  const showLocation = shown.some((row) => row.location);
  const hasMore = page !== null && page.current_page < page.last_page;
  const nextPage = page === null ? 1 : page.current_page + 1;

  const tag = (text: React.ReactNode, kind: string) => (Badge
    ? <Badge data-kind={kind}>{text}</Badge>
    : <span data-kind={kind}>{text}</span>);

  const errorView = error === null ? null : (
    Alert
      ? <Alert>{error}</Alert>
      : <p role="alert">{error}</p>
  );

  return (
    <div className={className ?? 'space-y-3'}>
      {page === null && loading ? <p role="status">Loading sign-in history...</p> : null}
      {page !== null && shown.length === 0 && !hasMore ? <p>{emptyMessage}</p> : null}
      {shown.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm" aria-label={label}>
            <thead>
              <tr>
                <th scope="col" className="text-left">Time</th>
                <th scope="col" className="text-left">Activity</th>
                <th scope="col" className="text-left">Method</th>
                <th scope="col" className="text-left">IP address</th>
                {showLocation ? <th scope="col" className="text-left">Location</th> : null}
                <th scope="col" className="text-left">Result</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <tr key={row.id} data-event={row.event}>
                  <td>{row.created_at ? <time dateTime={row.created_at}>{formatTime(row.created_at)}</time> : '—'}</td>
                  <td>{eventLabels[row.event] ?? DEFAULT_EVENT_LABELS[row.event as AuthAuditEvent] ?? row.event}</td>
                  <td>{row.auth_method ? methodLabels[row.auth_method] ?? DEFAULT_METHOD_LABELS[row.auth_method] ?? row.auth_method : '—'}</td>
                  <td>{row.ip_address ?? '—'}</td>
                  {showLocation ? <td>{row.location ?? '—'}</td> : null}
                  <td>
                    <span className="inline-flex flex-wrap gap-1">
                      {row.event === 'login_blocked'
                        ? tag('Blocked', 'blocked')
                        : tag(row.succeeded ? 'Succeeded' : 'Failed', row.succeeded ? 'succeeded' : 'failed')}
                      {row.is_suspicious ? tag('Flagged', 'suspicious') : null}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {errorView}
      {error !== null ? (
        <Button type="button" variant="outline" size="sm" onClick={() => void load(nextPage)}>Try again</Button>
      ) : hasMore ? (
        <Button type="button" variant="outline" size="sm" disabled={loading} onClick={() => void load(nextPage)}>
          {loading ? 'Loading...' : 'Load more'}
        </Button>
      ) : null}
    </div>
  );
}
