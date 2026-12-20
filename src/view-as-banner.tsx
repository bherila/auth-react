import * as React from 'react';

import type { AuthComponentSet } from './types';
import { getCsrfToken } from './webauthn-utils';

/**
 * A provider-issued "view as" the page runs under: what auth-laravel's
 * `ImpersonationContext::banner($request)` returns, shared with the page by the application.
 */
export interface ViewAsContext {
  /** Who is really viewing: the provider administrator. */
  actor_name: string;
  /**
   * The person viewed as (the signed-in account's name), or `null` when it has none. Sent by
   * auth-laravel since its `user_name` addition; absent from older payloads.
   */
  user_name?: string | null;
  /** Why, as the administrator gave it to the provider. May be empty. */
  reason: string;
  /** The deadline, an RFC 3339 instant (`2026-12-05T12:15:00Z`). */
  expires_at: string;
  /**
   * Whether writes are refused while viewing as (auth-laravel's `impersonation.read_only`). Sent by
   * auth-laravel since its `read_only` addition; absent from older payloads, when the banner says
   * nothing about it.
   */
  read_only?: boolean;
  /** Where "Stop viewing as" submits: the application's sign-out route. */
  sign_out_url: string;
  /** `POST` unless the server says otherwise; anything else is sent as Laravel's `_method`. */
  sign_out_method?: string;
}

/**
 * Validate a server-sent view-as payload, or `null` when it is absent or not one. Use it on the
 * value the application shares with the page (Inertia props, a JSON script tag) before rendering.
 */
export function viewAsContextFrom(value: unknown): ViewAsContext | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const candidate = value as Record<string, unknown>;
  const { actor_name, user_name, reason, expires_at, read_only, sign_out_url, sign_out_method } = candidate;
  if (typeof actor_name !== 'string' || actor_name.trim() === '' || typeof reason !== 'string'
    || typeof expires_at !== 'string' || Number.isNaN(Date.parse(expires_at))
    || typeof sign_out_url !== 'string' || safeFormAction(sign_out_url) === null
    || (sign_out_method !== undefined && typeof sign_out_method !== 'string')
    || (user_name !== undefined && user_name !== null && typeof user_name !== 'string')
    || (read_only !== undefined && typeof read_only !== 'boolean')) {
    return null;
  }

  return {
    actor_name,
    ...(user_name === undefined ? {} : { user_name: typeof user_name === 'string' && user_name.trim() !== '' ? user_name : null }),
    reason,
    expires_at,
    ...(read_only === undefined ? {} : { read_only }),
    sign_out_url,
    ...(sign_out_method === undefined ? {} : { sign_out_method }),
  };
}

export interface ViewAsBannerCopy {
  /** The banner's accessible name. */
  label: string;
  /** The heading, given the person viewed as when `personName` is set. */
  title: (personName: string | undefined) => string;
  /** Who is viewing. */
  viewedBy: (actorName: string) => string;
  /** The reason line; not shown for an empty reason. */
  reason: (reason: string) => string;
  /** Shown when the payload says writes are refused (`read_only`). */
  readOnly?: string;
  /** The countdown and the deadline in the viewer's time, e.g. "Ends in 4:59 · 1:15 PM". */
  endsIn: (remaining: string, at?: string) => string;
  /** Announced once to screen readers when the last two minutes begin. */
  endingSoon?: string;
  /** Shown, and announced once, when the deadline has passed. */
  ended: string;
  stopLabel: string;
  stoppingLabel: string;
}

const DEFAULT_COPY: ViewAsBannerCopy = {
  label: 'Viewing as another person',
  title: (personName) => (personName ? `You're viewing as ${personName}` : "You're viewing as another person"),
  viewedBy: (actorName) => `Opened by ${actorName}`,
  reason: (reason) => `Reason: ${reason}`,
  readOnly: 'Read-only: nothing you do here is saved or sent.',
  endsIn: (remaining, at) => at ? `Ends in ${remaining} · ${at}` : `Ends in ${remaining}`,
  endingSoon: 'Less than two minutes left.',
  ended: 'This view has ended. Your next page load returns you to the identity provider.',
  stopLabel: 'Stop viewing as',
  stoppingLabel: 'Stopping…',
};

export type ViewAsBannerComponents = Pick<AuthComponentSet, 'Button'>;

export interface ViewAsBannerProps {
  components: ViewAsBannerComponents;
  /** The view-as payload; nothing renders when it is `null` or `undefined`. */
  viewAs: ViewAsContext | null | undefined;
  /**
   * The person viewed as (the signed-in account), for the heading. Defaults to the payload's
   * `user_name`; pass it to override.
   */
  personName?: string;
  /** The CSRF token; read from `<meta name="csrf-token">` after mount when omitted. */
  csrfToken?: string;
  copy?: Partial<ViewAsBannerCopy>;
  className?: string;
  /** Called once when the deadline passes while the page is open. */
  onExpire?: () => void;
  /** The clock, in milliseconds since the epoch. Defaults to `Date.now`. */
  now?: () => number;
  /** The deadline in the viewer's time, for the countdown. Defaults to the browser's short time. */
  formatTime?: (deadline: Date) => string;
}

/** The last stretch before the deadline, when the banner carries `data-ending-soon`. */
const VIEW_AS_ENDING_SOON_MS = 2 * 60 * 1000;

const VISUALLY_HIDDEN: React.CSSProperties = {
  position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap',
};

function defaultFormatTime(deadline: Date): string {
  return deadline.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/**
 * A form action that cannot execute script: a same-origin path, or an http(s) URL. A path that a
 * browser would read as protocol-relative (`//host`, `/\host`) is refused.
 */
function safeFormAction(url: string): string | null {
  if (/^\/(?![/\\])/.test(url)) return url;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? url : null;
  } catch {
    return null;
  }
}

/** `m:ss`, or `h:mm:ss` from an hour up. */
export function formatViewAsRemaining(milliseconds: number): string {
  const total = Math.max(0, Math.ceil(milliseconds / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, '0');

  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}

/**
 * The banner a page shows while a provider administrator views it as someone else: who is
 * viewing, why, whether it is read-only, a live countdown to the deadline, and **Stop viewing as**.
 *
 * In the last two minutes, and once the deadline has passed, the region carries
 * `data-ending-soon` for the application to style (red, for instance); the start of that stretch
 * is announced once to screen readers.
 *
 * "Stop viewing as" submits an ordinary form (not `fetch`) to `sign_out_url` with the CSRF token,
 * because the sign-out answers with a redirect to the identity provider that the browser must
 * follow. The countdown starts after mount, so server rendering and the first client render match.
 */
export function ViewAsBanner({ components, viewAs, personName, csrfToken, copy = {}, className, onExpire, now = Date.now, formatTime = defaultFormatTime }: ViewAsBannerProps) {
  if (!components?.Button) throw new Error('bwh-auth requires an injected Button component');
  const { Button } = components;
  const text: ViewAsBannerCopy = { ...DEFAULT_COPY, ...copy };
  const [clock, setClock] = React.useState<number | null>(null);
  const [token, setToken] = React.useState(csrfToken ?? '');
  const [stopping, setStopping] = React.useState(false);
  const submitted = React.useRef(false);
  const expiredNotified = React.useRef(false);
  const onExpireRef = React.useRef(onExpire);
  onExpireRef.current = onExpire;
  const nowRef = React.useRef(now);
  nowRef.current = now;

  const deadline = viewAs ? Date.parse(viewAs.expires_at) : Number.NaN;
  const active = viewAs !== null && viewAs !== undefined;

  React.useEffect(() => {
    if (!active) return;
    setToken(getCsrfToken(csrfToken));
  }, [active, csrfToken]);

  React.useEffect(() => {
    if (!active || Number.isNaN(deadline)) return;
    expiredNotified.current = false;
    const tick = () => setClock(nowRef.current());
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [active, deadline]);

  const expired = clock !== null && !Number.isNaN(deadline) && clock >= deadline;
  const endingSoon = clock !== null && !Number.isNaN(deadline) && deadline - clock <= VIEW_AS_ENDING_SOON_MS;

  React.useEffect(() => {
    if (!expired || expiredNotified.current) return;
    expiredNotified.current = true;
    onExpireRef.current?.();
  }, [expired]);

  // A page restored from the back/forward cache after "Stop viewing as" can be used again.
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const restored = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      submitted.current = false;
      setStopping(false);
    };
    window.addEventListener('pageshow', restored);
    return () => window.removeEventListener('pageshow', restored);
  }, []);

  if (!active) return null;

  const action = safeFormAction(viewAs.sign_out_url);
  const method = (viewAs.sign_out_method ?? 'POST').toUpperCase();

  function stop(event: React.FormEvent<HTMLFormElement>) {
    if (submitted.current) {
      event.preventDefault();
      return;
    }
    submitted.current = true;
    setStopping(true);
  }

  return (
    <section
      aria-label={text.label}
      className={className ?? 'flex flex-wrap items-center justify-between gap-3 px-4 py-2 text-sm'}
      data-view-as-banner=""
      data-ending-soon={endingSoon ? '' : undefined}
    >
      <div className="space-y-1">
        <p className="font-medium">{text.title(personName ?? viewAs.user_name ?? undefined)}</p>
        {viewAs.read_only === true ? <p>{text.readOnly}</p> : null}
        <p>{text.viewedBy(viewAs.actor_name)}</p>
        {viewAs.reason.trim() !== '' ? <p>{text.reason(viewAs.reason)}</p> : null}
        {expired ? (
          <p role="status">{text.ended}</p>
        ) : clock !== null ? (
          <p role="timer">
            <time dateTime={viewAs.expires_at}>{text.endsIn(formatViewAsRemaining(deadline - clock), formatTime(new Date(deadline)))}</time>
          </p>
        ) : null}
        <p aria-live="polite" style={VISUALLY_HIDDEN} data-view-as-banner-live="">{endingSoon && !expired ? text.endingSoon : ''}</p>
      </div>
      {action !== null ? (
        <form method="post" action={action} onSubmit={stop}>
          <input type="hidden" name="_token" value={token} />
          {method !== 'POST' ? <input type="hidden" name="_method" value={method} /> : null}
          <Button type="submit" variant="outline" size="sm" aria-disabled={stopping || undefined}>
            {stopping ? text.stoppingLabel : text.stopLabel}
          </Button>
        </form>
      ) : null}
    </section>
  );
}
