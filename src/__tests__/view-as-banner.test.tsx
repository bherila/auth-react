// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { formatViewAsRemaining, ViewAsBanner, viewAsContextFrom } from '../view-as-banner';
import type { ViewAsContext } from '../view-as-banner';
import type { AuthButtonComponentProps } from '../types';

const components = {
  Button: ({ variant, size, ...props }: AuthButtonComponentProps) => <button data-variant={variant} data-size={size} {...props} />,
};

const START = Date.parse('2026-12-05T12:00:00Z');

const viewAs: ViewAsContext = {
  actor_name: 'Synthetic Support',
  reason: 'Reproducing a reported display problem',
  expires_at: '2026-12-05T12:15:00Z',
  sign_out_url: '/logout',
  sign_out_method: 'POST',
};

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.head.innerHTML = '';
});

describe('viewAsContextFrom', () => {
  it('accepts the payload auth-laravel shares and rejects anything else', () => {
    expect(viewAsContextFrom(viewAs)).toEqual(viewAs);
    const { sign_out_method: _method, ...withoutMethod } = viewAs;
    expect(viewAsContextFrom(withoutMethod)).toEqual(withoutMethod);
    expect(viewAsContextFrom({ ...viewAs, sign_out_url: 'https://app.example.test/logout' })).not.toBeNull();

    for (const bad of [
      null, undefined, 'view-as', [], {},
      { ...viewAs, actor_name: ' ' },
      { ...viewAs, reason: 7 },
      { ...viewAs, expires_at: 'soon' },
      { ...viewAs, sign_out_url: 'javascript:alert(1)' },
      { ...viewAs, sign_out_url: '//evil.example.test/logout' },
      { ...viewAs, sign_out_url: '/\\evil.example.test/logout' },
      { ...viewAs, sign_out_method: 1 },
      { ...viewAs, user_name: 7 },
    ]) {
      expect(viewAsContextFrom(bad)).toBeNull();
    }
  });

  it('keeps the name of the person viewed as, and treats null or blank as no name', () => {
    expect(viewAsContextFrom({ ...viewAs, user_name: 'Synthetic Member' })).toEqual({ ...viewAs, user_name: 'Synthetic Member' });
    expect(viewAsContextFrom({ ...viewAs, user_name: null })).toEqual({ ...viewAs, user_name: null });
    expect(viewAsContextFrom({ ...viewAs, user_name: '  ' })).toEqual({ ...viewAs, user_name: null });
  });
});

describe('formatViewAsRemaining', () => {
  it('counts down in minutes and seconds, and hours from an hour up', () => {
    expect(formatViewAsRemaining(15 * 60 * 1000)).toBe('15:00');
    expect(formatViewAsRemaining(299_001)).toBe('5:00');
    expect(formatViewAsRemaining(59_000)).toBe('0:59');
    expect(formatViewAsRemaining(3_661_000)).toBe('1:01:01');
    expect(formatViewAsRemaining(-5)).toBe('0:00');
  });
});

describe('ViewAsBanner', () => {
  it('renders nothing for an ordinary session', () => {
    const { container } = render(<ViewAsBanner components={components} viewAs={null} />);
    expect(container.innerHTML).toBe('');
  });

  it('names the person, the actor and the reason in a labelled region', () => {
    render(<ViewAsBanner components={components} viewAs={viewAs} personName="Synthetic Member" now={() => START} />);

    const region = screen.getByRole('region', { name: 'Viewing as another person' });
    expect(region).toHaveProperty('dataset.viewAsBanner', '');
    expect(screen.getByText('Viewing as Synthetic Member')).toBeTruthy();
    expect(screen.getByText('Opened by Synthetic Support')).toBeTruthy();
    expect(screen.getByText('Reason: Reproducing a reported display problem')).toBeTruthy();
  });

  it('names the person from the payload when no personName is given', () => {
    render(<ViewAsBanner components={components} viewAs={{ ...viewAs, user_name: 'Synthetic Member' }} now={() => START} />);

    expect(screen.getByText('Viewing as Synthetic Member')).toBeTruthy();
  });

  it('prefers an explicit personName to the payload', () => {
    render(<ViewAsBanner components={components} viewAs={{ ...viewAs, user_name: 'Payload Name' }} personName="Synthetic Member" now={() => START} />);

    expect(screen.getByText('Viewing as Synthetic Member')).toBeTruthy();
    expect(screen.queryByText('Viewing as Payload Name')).toBeNull();
  });

  it('omits an empty reason and uses a generic heading without a name', () => {
    render(<ViewAsBanner components={components} viewAs={{ ...viewAs, reason: '' }} now={() => START} />);

    expect(screen.getByText('Viewing as another person', { selector: 'p' })).toBeTruthy();
    expect(screen.queryByText(/^Reason:/)).toBeNull();
  });

  it('counts down to the deadline and says once when it has passed', () => {
    vi.useFakeTimers();
    let clock = START + 10 * 60 * 1000;
    const onExpire = vi.fn();
    render(<ViewAsBanner components={components} viewAs={viewAs} now={() => clock} onExpire={onExpire} />);

    const timer = screen.getByRole('timer');
    expect(timer.textContent).toBe('Ends in 5:00');
    expect(timer.querySelector('time')?.getAttribute('dateTime')).toBe('2026-12-05T12:15:00Z');

    clock += 1000;
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.getByRole('timer').textContent).toBe('Ends in 4:59');

    clock = Date.parse('2026-12-05T12:15:00Z');
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.queryByRole('timer')).toBeNull();
    expect(screen.getByRole('status').textContent).toMatch(/This view has ended/);

    act(() => { vi.advanceTimersByTime(3000); });
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('posts "Stop viewing as" as a form to the sign-out URL with the CSRF token, once', () => {
    document.head.innerHTML = '<meta name="csrf-token" content="meta-token">';
    render(<ViewAsBanner components={components} viewAs={viewAs} now={() => START} />);

    const button = screen.getByRole('button', { name: 'Stop viewing as' });
    const form = button.closest('form') as HTMLFormElement;
    expect(form.getAttribute('method')).toBe('post');
    expect(form.getAttribute('action')).toBe('/logout');
    expect(button.getAttribute('type')).toBe('submit');
    expect((form.elements.namedItem('_token') as HTMLInputElement).value).toBe('meta-token');
    expect(form.elements.namedItem('_method')).toBeNull();

    const first = new Event('submit', { bubbles: true, cancelable: true });
    act(() => { form.dispatchEvent(first); });
    expect(first.defaultPrevented).toBe(false);
    expect(screen.getByRole('button', { name: 'Stopping…' })).toBeTruthy();

    const second = new Event('submit', { bubbles: true, cancelable: true });
    act(() => { form.dispatchEvent(second); });
    expect(second.defaultPrevented).toBe(true);

    // Restored from the back/forward cache: usable again.
    act(() => { window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true })); });
    expect(screen.getByRole('button', { name: 'Stop viewing as' })).toBeTruthy();
  });

  it('prefers an explicit CSRF token and spoofs a method other than POST', () => {
    document.head.innerHTML = '<meta name="csrf-token" content="meta-token">';
    render(<ViewAsBanner components={components} viewAs={{ ...viewAs, sign_out_method: 'delete' }} csrfToken="given-token" now={() => START} />);

    const form = screen.getByRole('button', { name: 'Stop viewing as' }).closest('form') as HTMLFormElement;
    expect((form.elements.namedItem('_token') as HTMLInputElement).value).toBe('given-token');
    expect((form.elements.namedItem('_method') as HTMLInputElement).value).toBe('DELETE');
  });

  it('offers no action for a sign-out URL that could run script', () => {
    render(<ViewAsBanner components={components} viewAs={{ ...viewAs, sign_out_url: 'javascript:alert(1)' }} now={() => START} />);

    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Opened by Synthetic Support')).toBeTruthy();
  });

  it('takes copy overrides', () => {
    render(
      <ViewAsBanner
        components={components}
        viewAs={viewAs}
        now={() => START}
        copy={{ label: 'Support view', stopLabel: 'End support view', endsIn: (remaining) => `${remaining} left` }}
      />,
    );

    expect(screen.getByRole('region', { name: 'Support view' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'End support view' })).toBeTruthy();
    expect(screen.getByRole('timer').textContent).toBe('15:00 left');
  });

  it('renders on the server without a countdown', () => {
    const html = renderToString(<ViewAsBanner components={components} viewAs={viewAs} csrfToken="given-token" />);
    expect(html).toContain('Opened by Synthetic Support');
    expect(html).not.toContain('Ends in');
  });

  it('requires an injected Button', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<ViewAsBanner components={{} as never} viewAs={viewAs} />)).toThrow(/Button/);
  });

  it('submits through the button like any form', () => {
    render(<ViewAsBanner components={components} viewAs={viewAs} now={() => START} />);
    const button = screen.getByRole('button', { name: 'Stop viewing as' });
    const form = button.closest('form') as HTMLFormElement;
    const submit = vi.fn((event: Event) => event.preventDefault());
    form.addEventListener('submit', submit);
    fireEvent.click(button);
    expect(submit).toHaveBeenCalledTimes(1);
  });
});
