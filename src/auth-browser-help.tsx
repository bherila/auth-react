import * as React from 'react';

import type { AuthComponentSet } from './types';

/**
 * Conditions that commonly break sign-in links and flows.
 *
 * - `automated`: an automated or headless browser, as used by email security scanners and
 *   link previews that open a link before the person does.
 * - `framed`: the page is inside a frame, e.g. an email client's preview pane.
 * - `in-app-browser`: an embedded webview inside another app, which keeps its own cookies
 *   and often cannot complete passkey or redirect-based sign-in.
 * - `cookies-disabled`: cookies cannot be set or read, so no session can be kept.
 * - `storage-unavailable`: site storage is blocked (a restricted or read-only context).
 */
export type AuthBrowserIssueKind = 'automated' | 'framed' | 'in-app-browser' | 'cookies-disabled' | 'storage-unavailable';

export interface AuthBrowserIssue {
  kind: AuthBrowserIssueKind;
  /** For `in-app-browser`: the host app, when recognised from the user agent. */
  app?: string;
}

/** What detection reads. Every field is optional; a missing one is treated as "no problem". */
export interface AuthBrowserEnvironment {
  userAgent?: string;
  /** `navigator.webdriver`. */
  webdriver?: boolean;
  /** The page is not the top-level browsing context. */
  framed?: boolean;
  /** `navigator.cookieEnabled`. */
  cookieEnabled?: boolean;
  /** A short-lived test cookie could be written and read back. */
  cookiesWritable?: boolean;
  /** `localStorage` could be written. */
  storageAvailable?: boolean;
  /** Running as an installed home-screen web app, whose iOS user agent also lacks a "Safari/" token. */
  standalone?: boolean;
}

const AUTOMATED_AGENTS = /HeadlessChrome|PhantomJS|Prerender|Google-Safety|BingPreview|Barracuda|Mimecast|Proofpoint|SkypeUriPreview/i;

// Ordered: the first match names the host app. Messenger before Facebook, whose tokens it shares.
const IN_APP_BROWSERS: Array<[RegExp, string | undefined]> = [
  [/FBAN\/Messenger|MessengerForiOS|MessengerLite/, 'Messenger'],
  [/Instagram/, 'Instagram'],
  [/FBAN|FBAV|FB_IAB|FBIOS/, 'Facebook'],
  [/LinkedInApp/, 'LinkedIn'],
  [/Snapchat/, 'Snapchat'],
  [/Pinterest/, 'Pinterest'],
  [/musical_ly|BytedanceWebview|TikTok/, 'TikTok'],
  [/MicroMessenger/, 'WeChat'],
  [/\bLine\//, 'LINE'],
  [/\bTwitter\b/, 'X'],
  [/\bGSA\//, 'Google'],
  // Android System WebView marks itself with "; wv)".
  [/Android.*;\s?wv\)/, undefined],
];

// An iOS WKWebView reports WebKit but, unlike Safari and the iOS browsers built on it, no "Safari/" token.
// An installed home-screen web app looks the same, so this is skipped when running standalone.
const IOS_WEBVIEW = /(?:iPhone|iPod|iPad).*AppleWebKit(?!.*Safari\/)/;

/** Read the current browser's environment. Returns `{}` during server rendering. */
export function readAuthBrowserEnvironment(): AuthBrowserEnvironment {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return {};
  const environment: AuthBrowserEnvironment = {
    userAgent: navigator.userAgent,
    webdriver: navigator.webdriver === true,
    cookieEnabled: navigator.cookieEnabled,
  };

  try {
    environment.framed = window.self !== window.top;
  } catch {
    environment.framed = true;
  }

  environment.cookiesWritable = probeCookies();

  try {
    environment.standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
      || (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches);
  } catch {
    environment.standalone = false;
  }

  try {
    const key = '__bwh_auth_storage_probe';
    window.localStorage.setItem(key, '1');
    window.localStorage.removeItem(key);
    environment.storageAvailable = true;
  } catch {
    environment.storageAvailable = false;
  }

  return environment;
}

function probeCookies(): boolean {
  if (typeof document === 'undefined') return true;
  const name = '__bwh_auth_cookie_probe';
  const secure = typeof location !== 'undefined' && location.protocol === 'https:' ? '; Secure' : '';
  try {
    document.cookie = `${name}=1; path=/; SameSite=Lax${secure}`;
    const written = document.cookie.split(';').some((part) => part.trim() === `${name}=1`);
    document.cookie = `${name}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax${secure}`;
    return written;
  } catch {
    // An opaque origin (a sandboxed frame) throws on any cookie access.
    return false;
  }
}

/** Name the conditions in `environment` that are likely to break sign-in, most fundamental first. */
export function detectAuthBrowserIssues(environment: AuthBrowserEnvironment = readAuthBrowserEnvironment()): AuthBrowserIssue[] {
  const issues: AuthBrowserIssue[] = [];
  const userAgent = environment.userAgent ?? '';

  if (environment.webdriver === true || AUTOMATED_AGENTS.test(userAgent)) {
    issues.push({ kind: 'automated' });
  }
  if (environment.framed === true) {
    issues.push({ kind: 'framed' });
  }
  const inApp = IN_APP_BROWSERS.find(([pattern]) => pattern.test(userAgent));
  if (inApp) {
    issues.push(inApp[1] === undefined ? { kind: 'in-app-browser' } : { kind: 'in-app-browser', app: inApp[1] });
  } else if (environment.standalone !== true && IOS_WEBVIEW.test(userAgent)) {
    issues.push({ kind: 'in-app-browser' });
  }
  if (environment.cookieEnabled === false || environment.cookiesWritable === false) {
    issues.push({ kind: 'cookies-disabled' });
  }
  if (environment.storageAvailable === false) {
    issues.push({ kind: 'storage-unavailable' });
  }

  return issues;
}

export interface AuthBrowserHelpCopy {
  title?: React.ReactNode;
  body?: React.ReactNode;
}

/** Only `Button` is required; an `Alert` is used when given, otherwise a `<div role="status">`. */
export type AuthBrowserHelpComponents = Pick<AuthComponentSet, 'Button'> & Partial<Pick<AuthComponentSet, 'Alert'>>;

export interface AuthBrowserHelpProps {
  components: AuthBrowserHelpComponents;
  /** Show these instead of detecting, e.g. from a server-side user-agent check. */
  issues?: AuthBrowserIssue[];
  /** Detect from this environment instead of the live browser. */
  environment?: AuthBrowserEnvironment;
  /** Kinds never to show. */
  ignore?: AuthBrowserIssueKind[];
  /** Replace the title and/or body for a kind. */
  messages?: Partial<Record<AuthBrowserIssueKind, AuthBrowserHelpCopy>>;
  /** The address offered by "Copy link" and "Open in a new tab". Defaults to the current page. */
  url?: string;
  className?: string;
  /** Called once detection has run (also with an empty list), e.g. to hold back an auto-submit. */
  onDetect?: (issues: AuthBrowserIssue[]) => void;
}

function defaultCopy(issue: AuthBrowserIssue): Required<AuthBrowserHelpCopy> {
  switch (issue.kind) {
    case 'automated':
      return {
        title: 'This page was opened automatically',
        body: 'Email security scanners and link previews can open sign-in links before you do, which may use them up. If your link no longer works, request a new one and open it yourself.',
      };
    case 'framed':
      return {
        title: 'This page is shown inside another page',
        body: 'Signing in may not work in a preview or embedded view. Open this page in its own browser tab.',
      };
    case 'in-app-browser':
      return {
        title: issue.app ? `You are using ${issue.app}'s built-in browser` : 'You are using an in-app browser',
        body: 'Signing in may not work here, and you may not stay signed in. Open this page in your usual browser: use the app\'s menu and choose to open in the browser, or copy the link and paste it there.',
      };
    case 'cookies-disabled':
      return {
        title: 'Cookies are blocked',
        body: 'Signing in needs cookies for this site. Allow cookies in your browser settings, then reload this page.',
      };
    case 'storage-unavailable':
      return {
        title: 'This browser is blocking site storage',
        body: 'Some sign-in steps may not work in a private or restricted window. If you have trouble, try a regular browser window.',
      };
  }
}

/**
 * Guidance for browsers and contexts that commonly break sign-in links and flows.
 *
 * Detection runs after mount, so server rendering and the first client render show
 * nothing and hydrate identically. Nothing renders when no issue applies.
 */
export function AuthBrowserHelp({ components, issues: givenIssues, environment, ignore = [], messages = {}, url, className, onDetect }: AuthBrowserHelpProps) {
  if (!components?.Button) throw new Error('bwh-auth requires an injected Button component');
  const { Button, Alert } = components;
  const [detected, setDetected] = React.useState<AuthBrowserIssue[]>([]);
  const [copyState, setCopyState] = React.useState<'idle' | 'copied' | 'failed'>('idle');
  const onDetectRef = React.useRef(onDetect);
  onDetectRef.current = onDetect;
  const environmentKey = environment ? JSON.stringify(environment) : '';

  React.useEffect(() => {
    if (givenIssues !== undefined) return;
    const found = detectAuthBrowserIssues(environment ?? readAuthBrowserEnvironment());
    setDetected(found);
    onDetectRef.current?.(found);
    // The environment is compared by value, so an inline object does not re-run detection.
  }, [givenIssues === undefined, environmentKey]);

  const shown = (givenIssues ?? detected).filter((issue) => !ignore.includes(issue.kind));
  if (shown.length === 0) return null;

  function targetUrl(): string {
    return url ?? (typeof window !== 'undefined' ? window.location.href : '');
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(targetUrl());
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  }

  function action(issue: AuthBrowserIssue): React.ReactNode {
    switch (issue.kind) {
      case 'framed':
        return (
          <Button type="button" variant="outline" size="sm" onClick={() => window.open(targetUrl(), '_blank', 'noopener,noreferrer')}>
            Open in a new tab
          </Button>
        );
      case 'in-app-browser':
        return (
          <>
            <Button type="button" variant="outline" size="sm" onClick={() => void copyLink()}>
              {copyState === 'copied' ? 'Link copied' : 'Copy link'}
            </Button>
            {copyState === 'failed' ? <p className="text-sm">Copying was blocked. Copy the address from the address bar instead.</p> : null}
          </>
        );
      case 'cookies-disabled':
        return (
          <Button type="button" variant="outline" size="sm" onClick={() => window.location.reload()}>
            Reload
          </Button>
        );
      default:
        return null;
    }
  }

  return (
    <div className={className ?? 'space-y-3'} data-auth-browser-help="">
      {shown.map((issue) => {
        const fallback = defaultCopy(issue);
        const override = messages[issue.kind];
        const copy = { title: override?.title ?? fallback.title, body: override?.body ?? fallback.body };
        const content = (
          <div className="space-y-2">
            <p className="font-medium">{copy.title}</p>
            <p className="text-sm">{copy.body}</p>
            {action(issue)}
          </div>
        );
        return Alert
          ? <Alert key={issue.kind} data-issue={issue.kind}>{content}</Alert>
          : <div key={issue.kind} role="status" data-issue={issue.kind}>{content}</div>;
      })}
    </div>
  );
}
