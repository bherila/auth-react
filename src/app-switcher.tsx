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
  /** Use local artwork when available. No icon requests are made by default. */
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

/** A disclosure of ordinary links. Navigation lets each destination handle its own sign-in. */
export function AppSwitcher({ config, ...props }: AppSwitcherProps) {
  const links = config && providerLinks(config);
  if (!config || !links) return null;
  return <SwitcherPanel {...props} links={links} applications={relyingApplicationsFrom(config.applications)} />;
}

function SwitcherPanel({
  links, applications, components, currentAppKey, align = 'end', className, renderIcon, copy,
}: Omit<AppSwitcherProps, 'config'> & {
  links: NonNullable<ReturnType<typeof providerLinks>>;
  applications: RelyingApplication[];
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
          className={`absolute top-full z-50 mt-2 max-h-[70dvh] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 text-left text-slate-950 shadow-lg dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 ${align === 'start' ? 'left-0' : 'right-0'}`}>
          <div className="px-3 py-2">
            <p className="text-sm font-semibold">{text.title}</p>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">{links.host}</p>
          </div>
          {applications.length > 0 && (
            <ul role="list" className="grid grid-cols-3 gap-1 border-b border-slate-200 pb-2 dark:border-slate-700">
              {applications.map((app, index) => (
                <li key={app.key + ':' + index}>
                  <a href={app.url} referrerPolicy="no-referrer" aria-current={app.key === currentAppKey ? 'true' : undefined}
                    className="flex h-full flex-col items-center gap-1.5 rounded-xl p-2 text-center text-sm font-medium hover:bg-slate-100 focus-visible:ring-2 aria-[current=true]:bg-slate-100 dark:hover:bg-slate-800 dark:aria-[current=true]:bg-slate-800">
                    <span aria-hidden="true" className="flex size-11 items-center justify-center overflow-hidden rounded-xl bg-sky-100 text-lg font-semibold text-sky-800 dark:bg-sky-950 dark:text-sky-200">
                      {renderIcon?.(app) ?? Array.from(app.name)[0].toUpperCase()}
                    </span>
                    <span className="max-w-full break-words leading-tight">{app.name}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
          <a href={links.launcher} referrerPolicy="no-referrer" className={linkStyle}>
            <ArrowUpRight aria-hidden="true" size={16} />{text.all}
          </a>
          <a href={links.account} referrerPolicy="no-referrer" className={linkStyle}>
            <UserRound aria-hidden="true" size={16} />{text.account}
          </a>
        </nav>
      )}
    </div>
  );
}
