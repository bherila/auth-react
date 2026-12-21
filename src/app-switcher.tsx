import * as React from 'react';
import { ArrowUpRight, LayoutGrid, UserRound } from 'lucide-react';

import { resolveAuthButtonComponent } from './components';
import { relyingApplicationsFrom, type RelyingApplication } from './relying-applications';
import type { AuthButtonComponentInput } from './types';

export interface AppSwitcherConfig {
  /** Trusted deployment setting, including the mount path for an embedded provider. */
  providerUrl: string;
  /** Optional sign-in snapshot, in provider display order. */
  applications?: unknown;
  /** Local artwork by normalized launch URL. The registry key also determines the fallback tint. */
  artwork?: Record<string, { key: string; src?: string }>;
  launcherPath?: string;
  accountPath?: string;
}

export interface AppSwitcherProps {
  /** Pass null for guests and while viewing as someone else. */
  config: AppSwitcherConfig | null | undefined;
  components: AuthButtonComponentInput;
  currentAppKey?: string;
  align?: 'start' | 'end';
  className?: string;
  /** Override the configured artwork and fallback glyph. */
  renderIcon?: (application: RelyingApplication) => React.ReactNode;
  copy?: Partial<{ trigger: string; title: string; all: string; account: string }>;
}

function providerLinks({ providerUrl, launcherPath = '/applications', accountPath = '/settings' }: AppSwitcherConfig) {
  if (typeof providerUrl !== 'string' || ![launcherPath, accountPath].every(
    (path) => typeof path === 'string' && /^\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\/?$/.test(path),
  )) return null;

  try {
    const base = new URL(providerUrl);
    const local = base.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname);
    if ((!local && base.protocol !== 'https:') || base.username || base.password || /[?#]/.test(base.href)) return null;
    const prefix = base.href.replace(/\/+$/, '');
    return { launcher: prefix + launcherPath, account: prefix + accountPath, host: base.host };
  } catch {
    return null;
  }
}

/** Tells the provider which application the person left, for its "Back to …" link; never a URL. */
function fromApplication(href: string, currentAppKey: string | undefined): string {
  return typeof currentAppKey === 'string' && currentAppKey !== '' ? `${href}?from=${encodeURIComponent(currentAppKey)}` : href;
}

/** A disclosure of ordinary links. Navigation lets each destination handle its own sign-in. */
export function AppSwitcher({ config, ...props }: AppSwitcherProps) {
  const links = config && providerLinks(config);
  if (!config || !links) return null;
  return <SwitcherPanel {...props} links={links} artwork={config.artwork} applications={relyingApplicationsFrom(config.applications)} />;
}

const tints = [
  'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
  'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
  'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
  'bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300',
];

// Match the provider's unsigned crc32(key) % 6, including UTF-8 keys.
function tint(key: string) {
  let crc = -1;
  for (const byte of new TextEncoder().encode(key)) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return tints[(~crc >>> 0) % tints.length];
}

function TileIcon({ app, artwork, children }: {
  app: RelyingApplication;
  artwork: AppSwitcherConfig['artwork'];
  children: React.ReactNode;
}) {
  const entry = artwork?.[app.url];
  const key = typeof entry?.key === 'string' && entry.key ? entry.key : app.key;
  const src = entry?.src;
  const [failed, setFailed] = React.useState<string>();
  const local = typeof src === 'string' && /^\/(?:[\w~-]+\/)*[\w~-]+(?:\.[\w~-]+)*$/.test(src);
  return (
    <span aria-hidden="true" className={`relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl shadow-sm ring-1 ring-black/5 dark:ring-white/10 sm:size-14 ${tint(key)}`}>
      {children ?? <>
        <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="4" width="20" height="16" rx="2" />
          <path d="M10 4v4 M2 8h20 M6 4v4" />
        </svg>
        {local && src !== failed && (
          <img key={src} alt="" src={src} width={56} height={56} decoding="async" referrerPolicy="no-referrer"
            onError={() => setFailed(src)} className="absolute inset-0 size-full bg-white object-cover dark:bg-slate-900" />
        )}
      </>}
    </span>
  );
}

function SwitcherPanel({
  links, applications, artwork, components, currentAppKey, align = 'end', className, renderIcon, copy,
}: Omit<AppSwitcherProps, 'config'> & {
  links: NonNullable<ReturnType<typeof providerLinks>>;
  applications: RelyingApplication[];
  artwork: AppSwitcherConfig['artwork'];
}) {
  const { Button } = resolveAuthButtonComponent(components);
  const text = { trigger: 'Switch apps', title: 'Your applications', all: 'All applications', account: 'Account and security', ...copy };
  const panelId = React.useId();
  const root = React.useRef<HTMLDivElement>(null);
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      if (root.current && !event.composedPath().includes(root.current)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [open]);

  function escape(event: React.KeyboardEvent) {
    if (event.key !== 'Escape' || !open) return;
    event.preventDefault();
    event.stopPropagation();
    setOpen(false);
    root.current?.querySelector<HTMLButtonElement>('button')?.focus();
  }

  const linkStyle = 'flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium hover:bg-slate-100 focus-visible:ring-2 dark:hover:bg-slate-800';

  return (
    <div ref={root} data-app-switcher="" className={className ? 'relative inline-flex ' + className : 'relative inline-flex'} onKeyDown={escape}>
      <Button type="button" variant="ghost" size="icon" aria-label={text.trigger} title={text.trigger}
        aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={() => setOpen(!open)}>
        <LayoutGrid aria-hidden="true" size={20} />
      </Button>
      {open && (
        <nav id={panelId} aria-label={text.title}
          className={`absolute top-full z-50 mt-2 max-h-[70dvh] w-80 sm:w-[26rem] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 text-left text-slate-950 shadow-lg dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 ${align === 'start' ? 'left-0' : 'right-0'}`}>
          <div className="px-3 py-2">
            <p className="text-sm font-semibold">{text.title}</p>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">{links.host}</p>
          </div>
          {applications.length > 0 && (
            <ul role="list" className="grid grid-cols-3 gap-1 border-b border-slate-200 pb-2 dark:border-slate-700 sm:grid-cols-4">
              {applications.map((app, index) => (
                <li key={app.key + ':' + index}>
                  <a href={app.url} referrerPolicy="no-referrer" aria-current={app.key === currentAppKey ? 'true' : undefined}
                    className="flex h-full flex-col items-center gap-1.5 rounded-xl p-2 text-center text-sm font-medium hover:bg-slate-100 focus-visible:ring-2 aria-[current=true]:bg-slate-100 dark:hover:bg-slate-800 dark:aria-[current=true]:bg-slate-800">
                    <TileIcon app={app} artwork={artwork}>{renderIcon?.(app)}</TileIcon>
                    <span className="max-w-full break-words leading-tight">{app.name}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
          <a href={fromApplication(links.launcher, currentAppKey)} referrerPolicy="no-referrer" className={linkStyle}>
            <ArrowUpRight aria-hidden="true" size={16} />{text.all}
          </a>
          <a href={fromApplication(links.account, currentAppKey)} referrerPolicy="no-referrer" className={linkStyle}>
            <UserRound aria-hidden="true" size={16} />{text.account}
          </a>
        </nav>
      )}
    </div>
  );
}
