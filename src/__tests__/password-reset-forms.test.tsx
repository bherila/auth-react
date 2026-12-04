// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { ChangePasswordForm, PasswordResetRequestForm, ResetPasswordForm } from '../forms';
import type { AuthComponentSet } from '../types';

const components: AuthComponentSet = {
  Button: (props) => <button {...props} />,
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

function response(body: Record<string, unknown>, ok = true) {
  return { ok, json: async () => body } as Response;
}

it('opts into confirmation and minimum length without sending invalid reset requests', () => {
  const request = vi.fn();
  const onError = vi.fn();
  vi.stubGlobal('fetch', request);
  render(<ResetPasswordForm components={components} minPasswordLength={8} validatePasswordConfirmation onError={onError} />);
  const password = screen.getByLabelText('Password');
  const confirmation = screen.getByLabelText('Confirm Password');
  expect(password.getAttribute('minlength')).toBe('8');
  expect(confirmation.getAttribute('autocomplete')).toBe('new-password');
  fireEvent.change(password, { target: { value: 'short' } });
  fireEvent.change(confirmation, { target: { value: 'different' } });
  fireEvent.submit(password.closest('form')!);
  expect(onError).toHaveBeenLastCalledWith('Passwords do not match.');
  fireEvent.change(confirmation, { target: { value: 'short' } });
  fireEvent.submit(password.closest('form')!);
  expect(onError).toHaveBeenLastCalledWith('Password must be at least 8 characters long.');
  expect(request).not.toHaveBeenCalled();
});

it('keeps password policy on the server unless a caller opts into client checks', async () => {
  const request = vi.fn(async () => response({ success: true }));
  vi.stubGlobal('fetch', request);
  render(<ResetPasswordForm components={components} />);
  const password = screen.getByLabelText('Password');
  expect(password.hasAttribute('minlength')).toBe(false);
  fireEvent.change(password, { target: { value: 'short' } });
  fireEvent.submit(password.closest('form')!);
  await waitFor(() => expect(request).toHaveBeenCalledOnce());
});

it('posts bootstrap values and CSRF once, stays busy, then permits a retry after failure', async () => {
  let finish!: (result: Response) => void;
  const request = vi.fn(() => new Promise<Response>((resolve) => { finish = resolve; }));
  const onError = vi.fn();
  const onSubmitStart = vi.fn();
  vi.stubGlobal('fetch', request);
  render(<div id="reset-password"><ResetPasswordForm components={components} idPrefix="new-password" token="synthetic-token" email="person@example.test"
    endpoints={{ resetPassword: '/custom/reset', csrfToken: 'synthetic-csrf' }} onError={onError} onSubmitStart={onSubmitStart}
    passwordLabel="New Password" passwordConfirmationLabel="Confirm New Password" passwordHelpText="Choose a new secret" /></div>);
  const password = screen.getByLabelText('New Password');
  fireEvent.change(password, { target: { value: 'new-password' } });
  fireEvent.change(screen.getByLabelText('Confirm New Password'), { target: { value: 'new-password' } });
  fireEvent.submit(password.closest('form')!);
  fireEvent.submit(password.closest('form')!);
  expect(request).toHaveBeenCalledOnce();
  expect(onSubmitStart).toHaveBeenCalledOnce();
  expect(screen.getByRole('button', { name: 'Resetting...' })).toHaveProperty('disabled', true);
  const [url, options] = request.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe('/custom/reset');
  expect(options.headers).toMatchObject({ 'X-CSRF-TOKEN': 'synthetic-csrf', Accept: 'application/json' });
  expect(JSON.parse(String(options.body))).toEqual({ token: 'synthetic-token', email: 'person@example.test', password: 'new-password', password_confirmation: 'new-password' });
  finish(response({ message: 'Expired token' }, false));
  await waitFor(() => expect(onError).toHaveBeenCalledWith('Expired token'));
  expect(screen.getByRole('button', { name: 'Reset Password' })).toHaveProperty('disabled', false);
  fireEvent.submit(password.closest('form')!);
  expect(request).toHaveBeenCalledTimes(2);
});

it('deduplicates reset-link requests and releases loading state on transport failure', async () => {
  let fail!: (error: Error) => void;
  const request = vi.fn(() => new Promise<Response>((_resolve, reject) => { fail = reject; }));
  const onError = vi.fn();
  vi.stubGlobal('fetch', request);
  render(<PasswordResetRequestForm components={components} onError={onError} endpoints={{ csrfToken: 'synthetic-csrf' }} />);
  const email = screen.getByLabelText('Email');
  fireEvent.change(email, { target: { value: 'person@example.test' } });
  fireEvent.submit(email.closest('form')!);
  fireEvent.submit(email.closest('form')!);
  expect(request).toHaveBeenCalledOnce();
  expect(screen.getByRole('button', { name: 'Sending...' })).toHaveProperty('disabled', true);
  fail(new Error('Offline'));
  await waitFor(() => expect(onError).toHaveBeenCalledWith('Offline'));
  expect(screen.getByRole('button', { name: 'Send Reset Link' })).toHaveProperty('disabled', false);
});

function statusResponse(body: Record<string, unknown>, status: number, headers: Record<string, string> = {}) {
  return { ok: status < 400, status, headers: new Headers(headers), json: async () => body } as Response;
}

function requestResetLink() {
  const email = screen.getByLabelText('Email');
  fireEvent.change(email, { target: { value: 'person@example.test' } });
  fireEvent.submit(email.closest('form')!);
}

it('hands a reset-request redirect to onRedirect after onSuccess, and refuses unsafe schemes', async () => {
  const result = { success: true, redirect: 'https://id.example.test/recover?return=1' };
  const request = vi.fn(async () => statusResponse(result, 200));
  const onSuccess = vi.fn();
  const onRedirect = vi.fn();
  vi.stubGlobal('fetch', request);
  const { rerender } = render(<PasswordResetRequestForm components={components} onSuccess={onSuccess} onRedirect={onRedirect} />);
  requestResetLink();
  await waitFor(() => expect(onRedirect).toHaveBeenCalledWith('https://id.example.test/recover?return=1', result));
  expect(onSuccess).toHaveBeenCalledWith(result);
  expect(onSuccess.mock.invocationCallOrder[0]).toBeLessThan(onRedirect.mock.invocationCallOrder[0]!);

  request.mockImplementation(async () => statusResponse({ success: true, redirect: 'javascript:alert(1)' }, 200));
  rerender(<PasswordResetRequestForm components={components} onSuccess={onSuccess} onRedirect={onRedirect} />);
  requestResetLink();
  await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(2));
  expect(onRedirect).toHaveBeenCalledOnce();
});

it('navigates to a reset-request redirect when no onRedirect is given', async () => {
  const assign = vi.fn();
  vi.stubGlobal('location', { ...window.location, href: 'https://app.example.test/forgot-password', assign });
  vi.stubGlobal('fetch', vi.fn(async () => statusResponse({ redirect: '/recover-at-provider' }, 200)));
  render(<PasswordResetRequestForm components={components} />);
  requestResetLink();
  await waitFor(() => expect(assign).toHaveBeenCalledWith('https://app.example.test/recover-at-provider'));
});

it('explains a throttled reset request using Retry-After, with an overridable message', async () => {
  const onError = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async () => statusResponse({ message: 'Too Many Attempts.' }, 429, { 'Retry-After': '45' })));
  const { rerender } = render(<PasswordResetRequestForm components={components} onError={onError} />);
  requestResetLink();
  await waitFor(() => expect(onError).toHaveBeenLastCalledWith('Too many attempts. Please try again in 45 seconds.'));
  rerender(<PasswordResetRequestForm components={components} onError={onError} rateLimitMessage={(seconds) => `Wait ${seconds}s.`} />);
  requestResetLink();
  await waitFor(() => expect(onError).toHaveBeenLastCalledWith('Wait 45s.'));
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 429, headers: new Headers(), json: async () => { throw new SyntaxError('html'); } }) as unknown as Response));
  rerender(<PasswordResetRequestForm components={components} onError={onError} />);
  requestResetLink();
  await waitFor(() => expect(onError).toHaveBeenLastCalledWith('Too many attempts. Please wait a moment and try again.'));
});

it('sends a password change with the configured method, once per submit', async () => {
  let finish!: (result: Response) => void;
  const request = vi.fn(() => new Promise<Response>((resolve) => { finish = resolve; }));
  const onSuccess = vi.fn();
  vi.stubGlobal('fetch', request);
  render(<ChangePasswordForm components={components} method="PUT" endpoints={{ changePassword: '/account/password' }} onSuccess={onSuccess} />);
  fireEvent.change(screen.getByLabelText('Current Password'), { target: { value: 'old-secret' } });
  fireEvent.change(screen.getByLabelText('New Password'), { target: { value: 'new-secret' } });
  fireEvent.change(screen.getByLabelText('Confirm New Password'), { target: { value: 'new-secret' } });
  const form = screen.getByLabelText('New Password').closest('form')!;
  fireEvent.submit(form);
  fireEvent.submit(form);
  expect(request).toHaveBeenCalledOnce();
  const [url, options] = request.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe('/account/password');
  expect(options.method).toBe('PUT');
  finish(statusResponse({ success: true }, 200));
  await waitFor(() => expect(onSuccess).toHaveBeenCalledOnce());
});

it('posts a password change by default', async () => {
  const request = vi.fn(async () => statusResponse({ success: true }, 200));
  vi.stubGlobal('fetch', request);
  render(<ChangePasswordForm components={components} />);
  fireEvent.change(screen.getByLabelText('Current Password'), { target: { value: 'old-secret' } });
  fireEvent.change(screen.getByLabelText('New Password'), { target: { value: 'new-secret' } });
  fireEvent.change(screen.getByLabelText('Confirm New Password'), { target: { value: 'new-secret' } });
  fireEvent.submit(screen.getByLabelText('New Password').closest('form')!);
  await waitFor(() => expect(request).toHaveBeenCalledOnce());
  const [url, options] = request.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe('/api/change-password');
  expect(options.method).toBe('POST');
});
