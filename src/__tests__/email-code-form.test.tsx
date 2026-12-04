// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { defaultRateLimitMessage, parseRetryAfter, safeRedirectUrl } from '../auth-request';
import { EmailCodeForm } from '../email-code-form';
import { TwoFactorForm } from '../forms';
import type { AuthButtonComponentProps, AuthComponentSet } from '../types';

const components: AuthComponentSet = {
  Button: ({ variant, size, ...props }: AuthButtonComponentProps) => <button data-variant={variant} data-size={size} {...props} />,
  Card: (props) => <div {...props} />,
  CardContent: (props) => <div {...props} />,
  CardDescription: (props) => <div {...props} />,
  CardHeader: (props) => <div {...props} />,
  CardTitle: (props) => <div {...props} />,
  Input: (props) => <input {...props} />,
  Label: (props) => <label {...props} />,
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function response(body: Record<string, unknown>, ok = true, status = ok ? 200 : 422, headers: Record<string, string> = {}) {
  return { ok, status, headers: new Headers(headers), json: async () => body } as Response;
}

function body(request: ReturnType<typeof vi.fn>, call = 0): unknown {
  const [, options] = request.mock.calls[call] as unknown as [string, RequestInit];
  return JSON.parse(String(options.body));
}

function enterCode(value = '123456') {
  const input = screen.getByLabelText('Verification Code');
  fireEvent.change(input, { target: { value } });
  return input;
}

describe('EmailCodeForm', () => {
  it('sends one request for two fast submits, with the caller-built body, method and endpoint', async () => {
    let finish!: (result: Response) => void;
    const request = vi.fn(() => new Promise<Response>((resolve) => { finish = resolve; }));
    const onSuccess = vi.fn();
    const onSubmitStart = vi.fn();
    vi.stubGlobal('fetch', request);
    render(<EmailCodeForm components={components} submitUrl="/step-up/verify" method="PUT" csrfToken="synthetic-csrf"
      buildSubmitBody={(code) => ({ challenge: 'synthetic-challenge', one_time_code: code })}
      onSubmitStart={onSubmitStart} onSuccess={onSuccess} />);
    const input = enterCode(' 12a3456 ');
    expect(input.getAttribute('id')).toBe('email-code-code');
    fireEvent.submit(input.closest('form')!);
    fireEvent.submit(input.closest('form')!);
    expect(request).toHaveBeenCalledOnce();
    expect(onSubmitStart).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Verifying...' })).toHaveProperty('disabled', true);
    const [url, options] = request.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/step-up/verify');
    expect(options.method).toBe('PUT');
    expect(options.headers).toMatchObject({ 'X-CSRF-TOKEN': 'synthetic-csrf' });
    expect(body(request)).toEqual({ challenge: 'synthetic-challenge', one_time_code: '123456' });
    finish(response({ success: true }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith({ success: true }));
  });

  it('defaults the body to the code alone and shows no resend button without a resend URL', async () => {
    const request = vi.fn(async () => response({ success: true }));
    vi.stubGlobal('fetch', request);
    render(<EmailCodeForm components={components} submitUrl="/verify" onSuccess={() => {}} />);
    expect(screen.queryByRole('button', { name: 'Send a new code' })).toBeNull();
    fireEvent.submit(enterCode().closest('form')!);
    await waitFor(() => expect(request).toHaveBeenCalledOnce());
    expect(body(request)).toEqual({ code: '123456' });
    expect((request.mock.calls[0] as unknown as [string, RequestInit])[1].method).toBe('POST');
  });

  it('resends once, reports the result and lets a caller hide the button', async () => {
    let finish!: (result: Response) => void;
    const request = vi.fn(() => new Promise<Response>((resolve) => { finish = resolve; }));
    const onResend = vi.fn();
    vi.stubGlobal('fetch', request);
    const { rerender } = render(<EmailCodeForm components={components} submitUrl="/verify" resendUrl="/resend"
      buildResendBody={() => ({ purpose: 'synthetic' })} onResend={onResend} />);
    fireEvent.click(screen.getByRole('button', { name: 'Send a new code' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sending...' }));
    expect(request).toHaveBeenCalledOnce();
    expect(body(request)).toEqual({ purpose: 'synthetic' });
    finish(response({ success: true }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('A new verification code has been sent.'));
    expect(onResend).toHaveBeenCalledWith({ success: true });
    rerender(<EmailCodeForm components={components} submitUrl="/verify" resendUrl="/resend" hideResend />);
    expect(screen.queryByRole('button', { name: 'Send a new code' })).toBeNull();
  });

  it('clears the code, explains a 429 with Retry-After, and permits a retry', async () => {
    const request = vi.fn(async () => response({ message: 'Too Many Attempts.' }, false, 429, { 'Retry-After': '90' }));
    const onError = vi.fn();
    vi.stubGlobal('fetch', request);
    render(<EmailCodeForm components={components} submitUrl="/verify" onError={onError} />);
    const input = enterCode();
    fireEvent.submit(input.closest('form')!);
    await waitFor(() => expect(onError).toHaveBeenCalledWith('Too many attempts. Please try again in 2 minutes.'));
    expect((input as HTMLInputElement).value).toBe('');
    enterCode();
    fireEvent.submit(input.closest('form')!);
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  });

  it('renders header, copy, hint and actions, and supports an unwrapped layout', () => {
    const { rerender } = render(<EmailCodeForm components={components} submitUrl="/verify" codeLength={8} idPrefix="step-up"
      header={<span>Synthetic logo</span>} title="Confirm it is you" codeLabel="Code" submitLabel="Continue"
      testCodeHint="Use the fixed test code." actions={({ setMessage }) => <button type="button" onClick={() => setMessage('Custom action ran')}>Custom</button>} />);
    expect(screen.getByText('Synthetic logo')).toBeTruthy();
    expect(screen.getByText('Confirm it is you')).toBeTruthy();
    expect(screen.getByText('Enter the 8-digit code sent to your email address.')).toBeTruthy();
    expect(screen.getByLabelText('Code').getAttribute('id')).toBe('step-up-code');
    expect(screen.getByLabelText('Code').getAttribute('maxlength')).toBe('8');
    expect(screen.getByText('Use the fixed test code.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Custom' }));
    expect(screen.getByRole('status').textContent).toBe('Custom action ran');
    rerender(<EmailCodeForm components={components} submitUrl="/verify" unwrapped title="Hidden title" />);
    expect(screen.queryByText('Hidden title')).toBeNull();
    expect(screen.getByRole('button', { name: 'Verify Code' })).toBeTruthy();
  });
});

describe('TwoFactorForm', () => {
  it('keeps its request shape, sends one verify for two fast submits, and uses a rotated token', async () => {
    const calls: Array<() => void> = [];
    const request = vi.fn((url: string) => new Promise<Response>((resolve) => {
      calls.push(() => resolve(url.endsWith('/resend') ? response({ attempt_token: 'rotated-token', message: 'Sent again.' }) : response({ success: true })));
    }));
    const onSuccess = vi.fn();
    vi.stubGlobal('fetch', request);
    render(<TwoFactorForm components={components} attemptToken="synthetic-token" endpoints={{ csrfToken: 'synthetic-csrf' }} onSuccess={onSuccess} />);
    expect(screen.getByText('Verify Your Login')).toBeTruthy();
    expect(screen.getByLabelText('Verification Code').getAttribute('id')).toBe('two-factor-code');
    fireEvent.click(screen.getByRole('button', { name: 'Send a new code' }));
    expect(request.mock.calls[0]?.[0]).toBe('/api/auth/two-factor/resend');
    expect(body(request, 0)).toEqual({ attempt_token: 'synthetic-token' });
    calls[0]!();
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Sent again.'));
    const input = enterCode();
    fireEvent.submit(input.closest('form')!);
    fireEvent.submit(input.closest('form')!);
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1]?.[0]).toBe('/api/auth/two-factor/verify');
    expect(body(request, 1)).toEqual({ attempt_token: 'rotated-token', code: '123456' });
    calls[1]!();
    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith({ success: true }));
  });

  it('reports suspicious activity once through the injected link-style Button', async () => {
    let finish!: (result: Response) => void;
    const request = vi.fn((_url: string) => new Promise<Response>((resolve) => { finish = resolve; }));
    const onReportSuspicious = vi.fn();
    vi.stubGlobal('fetch', request);
    render(<TwoFactorForm components={components} attemptToken="synthetic/token" onReportSuspicious={onReportSuspicious} />);
    const report = screen.getByRole('button', { name: 'This was not me' });
    expect(report.getAttribute('data-variant')).toBe('link');
    fireEvent.click(report);
    fireEvent.click(report);
    expect(request).toHaveBeenCalledOnce();
    expect(request.mock.calls[0]?.[0]).toBe('/api/auth/two-factor/report/synthetic%2Ftoken');
    finish(response({}));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('This login attempt has been reported.'));
    expect(onReportSuspicious).toHaveBeenCalledWith({});
  });

  it('hides resend and report, and overrides copy and header', () => {
    render(<TwoFactorForm components={components} attemptToken="t" hideResend hideReportSuspicious header={<span>Synthetic logo</span>}
      title="Check your email" description="We sent you a code." codeLabel="Code" submitLabel="Continue" />);
    expect(screen.queryByRole('button', { name: 'Send a new code' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'This was not me' })).toBeNull();
    expect(screen.getByText('Synthetic logo')).toBeTruthy();
    expect(screen.getByText('Check your email')).toBeTruthy();
    expect(screen.getByText('We sent you a code.')).toBeTruthy();
    expect(screen.getByLabelText('Code')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy();
  });

  it('drives the test-code hint from testCodeHint, keeping appEnv as a deprecated fallback', () => {
    const { rerender } = render(<TwoFactorForm components={components} attemptToken="t" appEnv="local" />);
    expect(screen.getByText('Dev mode: use 999999 to bypass 2FA.')).toBeTruthy();
    rerender(<TwoFactorForm components={components} attemptToken="t" appEnv="production" />);
    expect(screen.queryByText('Dev mode: use 999999 to bypass 2FA.')).toBeNull();
    rerender(<TwoFactorForm components={components} attemptToken="t" appEnv="local" testCodeHint={null} />);
    expect(screen.queryByText('Dev mode: use 999999 to bypass 2FA.')).toBeNull();
    rerender(<TwoFactorForm components={components} attemptToken="t" appEnv="production" testCodeHint="Use the configured test code." />);
    expect(screen.getByText('Use the configured test code.')).toBeTruthy();
  });

  it('passes the server message through on 429 unless a formatter is supplied', async () => {
    const request = vi.fn(async () => response({ message: 'Too Many Attempts.' }, false, 429, { 'Retry-After': '5' }));
    const onError = vi.fn();
    vi.stubGlobal('fetch', request);
    const { rerender } = render(<TwoFactorForm components={components} attemptToken="t" onError={onError} />);
    fireEvent.submit(enterCode().closest('form')!);
    await waitFor(() => expect(onError).toHaveBeenLastCalledWith('Too Many Attempts.'));
    rerender(<TwoFactorForm components={components} attemptToken="t" onError={onError} rateLimitMessage={defaultRateLimitMessage} />);
    fireEvent.submit(enterCode().closest('form')!);
    await waitFor(() => expect(onError).toHaveBeenLastCalledWith('Too many attempts. Please try again in 5 seconds.'));
  });
});

describe('request helpers', () => {
  it('reads Retry-After as seconds or an HTTP date', () => {
    const now = Date.parse('2026-01-01T00:00:00Z');
    expect(parseRetryAfter('30', now)).toBe(30);
    expect(parseRetryAfter('Thu, 01 Jan 2026 00:02:00 GMT', now)).toBe(120);
    expect(parseRetryAfter('Wed, 31 Dec 2025 00:00:00 GMT', now)).toBeNull();
    expect(parseRetryAfter('soon', now)).toBeNull();
    expect(parseRetryAfter(null, now)).toBeNull();
    expect(defaultRateLimitMessage(null)).toBe('Too many attempts. Please wait a moment and try again.');
    expect(defaultRateLimitMessage(1)).toBe('Too many attempts. Please try again in 1 second.');
    expect(defaultRateLimitMessage(60)).toBe('Too many attempts. Please try again in 1 minute.');
  });

  it('only follows http(s) redirects', () => {
    expect(safeRedirectUrl('/next', 'https://app.example.test/forgot')).toBe('https://app.example.test/next');
    expect(safeRedirectUrl('https://id.example.test/recover', 'https://app.example.test/')).toBe('https://id.example.test/recover');
    expect(safeRedirectUrl('javascript:alert(1)', 'https://app.example.test/')).toBeNull();
    expect(safeRedirectUrl(' JAVASCRIPT:alert(1)', 'https://app.example.test/')).toBeNull();
    expect(safeRedirectUrl('data:text/html,hi', 'https://app.example.test/')).toBeNull();
    expect(safeRedirectUrl('', 'https://app.example.test/')).toBeNull();
    expect(safeRedirectUrl(42, 'https://app.example.test/')).toBeNull();
  });
});
