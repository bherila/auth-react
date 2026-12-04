// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { parseAuthAuditLogPage, SignInHistory, type AuthAuditLogEntry } from '../sign-in-history';
import type { AuthBadgeComponentProps, AuthButtonComponentProps } from '../types';

const components = {
  Button: ({ variant, size, ...props }: AuthButtonComponentProps) => <button data-variant={variant} data-size={size} {...props} />,
  Badge: (props: AuthBadgeComponentProps) => <span data-badge="" {...props} />,
};

function entry(overrides: Partial<AuthAuditLogEntry> = {}): AuthAuditLogEntry {
  return {
    id: 1,
    user_id: 7,
    acting_user_id: null,
    email: 'person@example.test',
    event: 'login_succeeded',
    auth_method: 'password',
    succeeded: true,
    reason: null,
    ip_address: '192.0.2.10',
    user_agent: 'Synthetic agent',
    session_id: null,
    is_suspicious: false,
    metadata: null,
    created_at: '2026-06-05T12:00:00.000000Z',
    updated_at: '2026-06-05T12:00:00.000000Z',
    ...overrides,
  };
}

function paginator(data: unknown[], currentPage = 1, lastPage = 1) {
  return {
    current_page: currentPage,
    data,
    first_page_url: '/api/auth/audit-log?page=1',
    from: data.length ? 1 : null,
    last_page: lastPage,
    last_page_url: `/api/auth/audit-log?page=${lastPage}`,
    links: [],
    next_page_url: currentPage < lastPage ? `/api/auth/audit-log?page=${currentPage + 1}` : null,
    path: '/api/auth/audit-log',
    per_page: 20,
    prev_page_url: null,
    to: data.length || null,
    total: data.length,
  };
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('SignInHistory', () => {
  it('requests the auth-laravel endpoint with the session and renders sign-in events only', async () => {
    const request = vi.fn(async () => json(200, paginator([
      entry({ id: 3, event: 'passkey_login_succeeded', auth_method: 'passkey', ip_address: '2001:db8::1' }),
      entry({ id: 2, event: 'passkey_registered', auth_method: 'passkey' }),
      entry({ id: 1, event: 'login_failed', succeeded: false, is_suspicious: true }),
    ])));
    vi.stubGlobal('fetch', request);
    render(<SignInHistory components={components} formatTime={(iso) => `at ${iso}`} />);
    expect(screen.getByRole('status').textContent).toBe('Loading sign-in history...');
    const table = await screen.findByRole('table', { name: 'Sign-in history' });
    const [url, options] = request.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/auth/audit-log?per_page=20&page=1');
    expect(options).toMatchObject({ method: 'GET', credentials: 'same-origin' });
    expect(options.headers).toMatchObject({ Accept: 'application/json' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText('Signed in with a passkey')).toBeTruthy();
    expect(within(rows[0]!).getByText('Passkey')).toBeTruthy();
    expect(within(rows[0]!).getByText('2001:db8::1')).toBeTruthy();
    expect(within(rows[0]!).getByText('Succeeded').getAttribute('data-badge')).toBe('');
    expect(rows[0]!.querySelector('time')?.getAttribute('datetime')).toBe('2026-06-05T12:00:00.000000Z');
    expect(within(rows[0]!).getByText('at 2026-06-05T12:00:00.000000Z')).toBeTruthy();
    expect(within(rows[1]!).getByText('Sign-in failed')).toBeTruthy();
    expect(within(rows[1]!).getByText('Failed')).toBeTruthy();
    expect(within(rows[1]!).getByText('Flagged')).toBeTruthy();
    expect(screen.queryByText('Passkey added')).toBeNull();
    expect(screen.queryByRole('columnheader', { name: 'Location' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
  });

  it('can show every event, a location when present, and blocked attempts', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(200, paginator([
      entry({ id: 2, event: 'login_blocked', succeeded: false, metadata: { location: 'Example City' } }),
      entry({ id: 1, event: 'password_changed', auth_method: null }),
    ]))));
    render(<SignInHistory components={components} events="all" methodLabels={{ password: 'Password login' }} />);
    const table = await screen.findByRole('table');
    expect(within(table).getByRole('columnheader', { name: 'Location' })).toBeTruthy();
    expect(within(table).getByText('Example City')).toBeTruthy();
    expect(within(table).getByText('Blocked')).toBeTruthy();
    expect(within(table).getByText('Password changed')).toBeTruthy();
    expect(within(table).getByText('Password login')).toBeTruthy();
  });

  it('loads older pages on demand and appends them', async () => {
    const request = vi.fn(async (url: string) => (url.endsWith('page=1')
      ? json(200, paginator([entry({ id: 2 })], 1, 2))
      : json(200, paginator([entry({ id: 1, ip_address: '198.51.100.4' })], 2, 2))));
    vi.stubGlobal('fetch', request);
    render(<SignInHistory components={components} url="/account/audit?scope=me" perPage={500} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Load more' }));
    await waitFor(() => expect(screen.getByText('198.51.100.4')).toBeTruthy());
    expect(request.mock.calls.map(([url]) => url)).toEqual(['/account/audit?scope=me&per_page=100&page=1', '/account/audit?scope=me&per_page=100&page=2']);
    expect(screen.getAllByRole('row')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
  });

  it('shows the empty state', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(200, paginator([]))));
    render(<SignInHistory components={components} emptyMessage="Nothing here." />);
    expect(await screen.findByText('Nothing here.')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('explains an expired session, reports it, and retries', async () => {
    const request = vi.fn()
      .mockResolvedValueOnce(json(401, { message: 'Unauthenticated.' }))
      .mockResolvedValueOnce(json(200, paginator([entry()])));
    const onError = vi.fn();
    vi.stubGlobal('fetch', request);
    render(<SignInHistory components={components} onError={onError} />);
    expect((await screen.findByRole('alert')).textContent).toBe('Your session has expired. Reload the page and sign in again.');
    expect(onError).toHaveBeenCalledWith('Your session has expired. Reload the page and sign in again.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('table')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('uses an injected Alert and explains disabled routes and network failures', async () => {
    const Alert = (props: React.HTMLAttributes<HTMLDivElement>) => <div data-alert="" role="alert" {...props} />;
    vi.stubGlobal('fetch', vi.fn(async () => json(404, { message: 'Not Found' })));
    const { unmount } = render(<SignInHistory components={{ ...components, Alert }} />);
    const alert = await screen.findByRole('alert');
    expect(alert.getAttribute('data-alert')).toBe('');
    expect(alert.textContent).toBe('Sign-in history is not available.');
    unmount();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    render(<SignInHistory components={components} />);
    expect((await screen.findByRole('alert')).textContent).toBe('The server could not be reached. Check the connection and try again.');
  });

  it('sends requests through an injected client', async () => {
    const request = vi.fn(async () => ({ ok: true as const, status: 200, payload: paginator([entry()]) }));
    vi.stubGlobal('fetch', vi.fn());
    render(<SignInHistory components={components} request={request} />);
    expect(await screen.findByRole('table')).toBeTruthy();
    expect(request).toHaveBeenCalledWith('/api/auth/audit-log?per_page=20&page=1');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('ignores a stale response after the endpoint changes', async () => {
    let finishFirst!: (response: Response) => void;
    const request = vi.fn((url: string) => (url.startsWith('/first')
      ? new Promise<Response>((resolve) => { finishFirst = resolve; })
      : Promise.resolve(json(200, paginator([entry({ id: 9, ip_address: '203.0.113.9' })])))));
    vi.stubGlobal('fetch', request);
    const { rerender } = render(<SignInHistory components={components} url="/first" />);
    rerender(<SignInHistory components={components} url="/second" />);
    expect(await screen.findByText('203.0.113.9')).toBeTruthy();
    finishFirst(json(200, paginator([entry({ id: 8, ip_address: '192.0.2.99' })])));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByText('192.0.2.99')).toBeNull();
  });
});

describe('parseAuthAuditLogPage', () => {
  it('drops malformed rows and rejects non-paginator payloads', () => {
    const page = parseAuthAuditLogPage(paginator([entry(), { id: 'x', event: 'login_succeeded' }, null, { id: 5, event: 'login_failed', succeeded: 0 }]));
    expect(page?.data.map((row) => row.id)).toEqual([1, 5]);
    expect(page?.data[1]).toMatchObject({ succeeded: false, ip_address: null, location: null });
    expect(parseAuthAuditLogPage([])).toBeNull();
    expect(parseAuthAuditLogPage({ data: 'nope' })).toBeNull();
    expect(parseAuthAuditLogPage(null)).toBeNull();
  });
});
