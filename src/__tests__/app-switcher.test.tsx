// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AppSwitcher } from '../app-switcher';
import type { AuthButtonComponentProps } from '../types';

const components = {
  Button: ({ variant, size, ...props }: AuthButtonComponentProps) => <button {...props} />,
};
const providerUrl = 'https://identity.example.test/account/';
const applications = [
  { key: 'notes', name: 'Notes', url: 'https://notes.example.test/sign-in?start=1' },
  { key: 'calendar', name: 'Calendar', url: 'https://calendar.example.test/' },
];
const config = { providerUrl, applications };
const trigger = () => screen.getByRole('button', { name: 'Switch apps' });
const href = (name: string) => screen.getByRole('link', { name }).getAttribute('href');

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('AppSwitcher', () => {
  it('renders only a closed trigger on the server and nothing without configuration', () => {
    expect(renderToString(<AppSwitcher components={components} config={null} />)).toEqual('');
    const html = renderToString(<AppSwitcher components={components} config={config} />);
    expect(html).toContain('Switch apps');
    expect(html).not.toContain('notes.example.test');
  });

  it('links across origins in provider order without fetching, preserving the mount and launch query', () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    render(<AppSwitcher components={components} config={config} currentAppKey="notes" />);
    fireEvent.click(trigger());
    expect(screen.getByRole('navigation').id).toBe(trigger().getAttribute('aria-controls'));
    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual([
      ...applications.map((a) => a.url), providerUrl + 'applications', providerUrl + 'settings',
    ]);
    expect(screen.getByRole('link', { name: 'Notes' }).getAttribute('aria-current')).toBe('true');
    expect(screen.getByRole('link', { name: 'Calendar' }).hasAttribute('aria-current')).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('keeps both provider shortcuts without a snapshot and accepts configured paths', () => {
    render(<AppSwitcher components={components} config={{ providerUrl, launcherPath: '/directory', accountPath: '/me/profile' }} />);
    fireEvent.click(trigger());
    expect(href('All applications')).toBe(providerUrl + 'directory');
    expect(href('Account and security')).toBe(providerUrl + 'me/profile');
  });

  it('omits malformed apps and never renders a menu for an invalid provider', () => {
    const { rerender } = render(<AppSwitcher components={components} config={{
      providerUrl, applications: [null, { ...applications[0], url: '/local' }, applications[1]],
    }} />);
    fireEvent.click(trigger());
    expect(screen.getAllByRole('link')).toHaveLength(3);
    for (const invalid of [{ providerUrl: 'invalid' }, { providerUrl, launcherPath: '//elsewhere.example.test' },
      { providerUrl: 'https://identity.example.test?search' }, { providerUrl: 'http://identity.example.test' }]) {
      rerender(<AppSwitcher components={components} config={invalid} />);
      expect(screen.queryByRole('button')).toBeNull();
    }
  });

  it('returns focus on Escape, closes on outside interaction and resets after logout', () => {
    const { rerender } = render(<AppSwitcher components={components} config={config} />);
    fireEvent.click(trigger());
    const link = screen.getByRole('link', { name: 'Notes' });
    link.focus();
    fireEvent.keyDown(link, { key: 'Escape' });
    expect(document.activeElement).toBe(trigger());
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(trigger());
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('navigation')).toBeNull();
    fireEvent.click(trigger());
    fireEvent.focusIn(document.body);
    expect(screen.queryByRole('navigation')).toBeNull();
    fireEvent.click(trigger());
    rerender(<AppSwitcher components={components} config={null} />);
    expect(screen.queryByRole('navigation')).toBeNull();
    rerender(<AppSwitcher components={components} config={config} />);
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
  });
});
