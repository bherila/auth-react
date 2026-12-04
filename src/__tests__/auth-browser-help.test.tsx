// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AuthBrowserHelp, detectAuthBrowserIssues, readAuthBrowserEnvironment } from '../auth-browser-help';
import type { AuthButtonComponentProps, AuthContainerComponentProps } from '../types';

const components = {
  Button: ({ variant, size, ...props }: AuthButtonComponentProps) => <button data-variant={variant} data-size={size} {...props} />,
  Alert: (props: AuthContainerComponentProps) => <div role="alert" {...props} />,
};

const SAFARI_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const CHROME_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0.6367.88 Mobile/15E148 Safari/604.1';
const IOS_WEBVIEW = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const INSTAGRAM = `${IOS_WEBVIEW} Instagram 330.0.0.40.92 (iPhone14,5; iOS 17_4; en_US)`;
const FACEBOOK = `${IOS_WEBVIEW} [FBAN/FBIOS;FBAV/460.0.0.36.106;FBBV/1]`;
const MESSENGER = `${IOS_WEBVIEW} [FBAN/MessengerForiOS;FBAV/450.0]`;
const ANDROID_WEBVIEW = 'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.0.0 Mobile Safari/537.36';
const ANDROID_CHROME = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';
const HEADLESS = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/124.0.0.0 Safari/537.36';
const DESKTOP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('detectAuthBrowserIssues', () => {
  it('finds nothing in ordinary browsers', () => {
    for (const userAgent of [SAFARI_IOS, CHROME_IOS, ANDROID_CHROME, DESKTOP]) {
      expect(detectAuthBrowserIssues({ userAgent, webdriver: false, framed: false, cookieEnabled: true, cookiesWritable: true, storageAvailable: true })).toEqual([]);
    }
    expect(detectAuthBrowserIssues({})).toEqual([]);
  });

  it('names recognised in-app browsers and flags unnamed webviews', () => {
    expect(detectAuthBrowserIssues({ userAgent: INSTAGRAM })).toEqual([{ kind: 'in-app-browser', app: 'Instagram' }]);
    expect(detectAuthBrowserIssues({ userAgent: FACEBOOK })).toEqual([{ kind: 'in-app-browser', app: 'Facebook' }]);
    expect(detectAuthBrowserIssues({ userAgent: MESSENGER })).toEqual([{ kind: 'in-app-browser', app: 'Messenger' }]);
    expect(detectAuthBrowserIssues({ userAgent: ANDROID_WEBVIEW })).toEqual([{ kind: 'in-app-browser' }]);
    expect(detectAuthBrowserIssues({ userAgent: IOS_WEBVIEW })).toEqual([{ kind: 'in-app-browser' }]);
  });

  it('does not mistake an installed home-screen web app for a webview', () => {
    expect(detectAuthBrowserIssues({ userAgent: IOS_WEBVIEW, standalone: true })).toEqual([]);
  });

  it('flags automated, framed, cookieless and storage-less contexts in order', () => {
    expect(detectAuthBrowserIssues({ userAgent: HEADLESS })).toEqual([{ kind: 'automated' }]);
    expect(detectAuthBrowserIssues({
      userAgent: DESKTOP, webdriver: true, framed: true, cookieEnabled: true, cookiesWritable: false, storageAvailable: false,
    }).map((issue) => issue.kind)).toEqual(['automated', 'framed', 'cookies-disabled', 'storage-unavailable']);
    expect(detectAuthBrowserIssues({ cookieEnabled: false })).toEqual([{ kind: 'cookies-disabled' }]);
  });

  it('reads the live environment without leaving its probes behind', () => {
    const environment = readAuthBrowserEnvironment();
    expect(environment.framed).toBe(false);
    expect(environment.cookiesWritable).toBe(true);
    expect(environment.storageAvailable).toBe(true);
    expect(document.cookie).not.toContain('__bwh_auth_cookie_probe');
    expect(window.localStorage.getItem('__bwh_auth_storage_probe')).toBeNull();
  });
});

describe('AuthBrowserHelp', () => {
  it('renders nothing on the server and on first render, then shows detected issues', async () => {
    const html = renderToString(<AuthBrowserHelp components={components} environment={{ userAgent: INSTAGRAM }} />);
    expect(html).toBe('');
    const onDetect = vi.fn();
    render(<AuthBrowserHelp components={components} environment={{ userAgent: INSTAGRAM }} onDetect={onDetect} />);
    await waitFor(() => expect(screen.getByText("You are using Instagram's built-in browser")).toBeTruthy());
    expect(onDetect).toHaveBeenCalledWith([{ kind: 'in-app-browser', app: 'Instagram' }]);
    expect(screen.getByRole('alert').getAttribute('data-issue')).toBe('in-app-browser');
  });

  it('reports an empty detection and renders nothing for an ordinary browser', async () => {
    const onDetect = vi.fn();
    const { container } = render(<AuthBrowserHelp components={components} environment={{ userAgent: DESKTOP }} onDetect={onDetect} />);
    await waitFor(() => expect(onDetect).toHaveBeenCalledWith([]));
    expect(container.innerHTML).toBe('');
  });

  it('copies the link from an in-app browser and explains a blocked clipboard', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    render(<AuthBrowserHelp components={components} issues={[{ kind: 'in-app-browser' }]} url="https://app.example.test/sign-in/link" />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Link copied' })).toBeTruthy());
    expect(writeText).toHaveBeenCalledWith('https://app.example.test/sign-in/link');
    writeText.mockRejectedValueOnce(new Error('denied'));
    fireEvent.click(screen.getByRole('button', { name: 'Link copied' }));
    await waitFor(() => expect(screen.getByText(/Copying was blocked/)).toBeTruthy());
  });

  it('offers a new tab for a framed page and a reload for blocked cookies', () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(<AuthBrowserHelp components={components} issues={[{ kind: 'framed' }, { kind: 'cookies-disabled' }]} url="https://app.example.test/sign-in" />);
    fireEvent.click(screen.getByRole('button', { name: 'Open in a new tab' }));
    expect(open).toHaveBeenCalledWith('https://app.example.test/sign-in', '_blank', 'noopener,noreferrer');
    expect(screen.getByRole('button', { name: 'Reload' })).toBeTruthy();
  });

  it('honours ignore and message overrides, and falls back to a status region without Alert', async () => {
    render(<AuthBrowserHelp components={{ Button: components.Button }} issues={[{ kind: 'automated' }, { kind: 'storage-unavailable' }]}
      ignore={['storage-unavailable']} messages={{ automated: { title: 'Opened by a scanner' } }} />);
    const region = screen.getByRole('status');
    expect(region.getAttribute('data-issue')).toBe('automated');
    expect(screen.getByText('Opened by a scanner')).toBeTruthy();
    expect(screen.getByText(/Email security scanners/)).toBeTruthy();
    expect(screen.queryByText('This browser is blocking site storage')).toBeNull();
  });

  it('does not re-run detection for an equal inline environment', async () => {
    const onDetect = vi.fn();
    const { rerender } = render(<AuthBrowserHelp components={components} environment={{ userAgent: DESKTOP }} onDetect={onDetect} />);
    await waitFor(() => expect(onDetect).toHaveBeenCalledOnce());
    await act(async () => {
      rerender(<AuthBrowserHelp components={components} environment={{ userAgent: DESKTOP }} onDetect={onDetect} />);
    });
    expect(onDetect).toHaveBeenCalledOnce();
  });

  it('requires an injected Button', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<AuthBrowserHelp components={{} as never} />)).toThrow('bwh-auth requires an injected Button component');
  });
});
