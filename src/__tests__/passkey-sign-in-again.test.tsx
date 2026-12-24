// @vitest-environment jsdom
import * as React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PasskeySection, type PasskeySectionProps } from '../passkey-section';
import { FreshSignInRequiredError, registerPasskey } from '../webauthn-utils';
import type { AuthComponentSet, AuthEndpointConfig } from '../types';

const components: AuthComponentSet = {
  Button: ({ variant: _variant, ...props }) => <button {...props} />,
  Card: (props) => <div {...props} />, CardContent: (props) => <div {...props} />,
  CardDescription: (props) => <div {...props} />, CardHeader: (props) => <div {...props} />,
  CardTitle: (props) => <div {...props} />, Input: (props) => <input {...props} />,
  Label: (props) => <label {...props} />,
};
const bytes = new Uint8Array([0]).buffer;
const attestation = { id: 'new-passkey', rawId: bytes, type: 'public-key', response: { clientDataJSON: bytes, attestationObject: bytes } } as unknown as PublicKeyCredential;
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
const freshSignIn = { error: 'fresh_sign_in_required', message: 'Sign in again to change your passkeys.', purpose: 'passkeys' };
const signInAgain = { href: 'https://identity.example.test/login?return_to=%2Fsettings' };

type Refusal = 'none' | 'locked' | 'fresh';

function setup({ register = 'none', remove = 'none' }: { register?: Refusal; remove?: Refusal } = {}) {
  const get = vi.fn();
  const create = vi.fn(async (_options: CredentialCreationOptions) => attestation);
  vi.stubGlobal('PublicKeyCredential', class {});
  const browser = Object.create(navigator);
  Object.defineProperty(browser, 'userAgent', { value: navigator.userAgent });
  Object.defineProperty(browser, 'credentials', { value: { get, create } });
  vi.stubGlobal('navigator', browser);
  const refuse = (refusal: Refusal) => refusal === 'locked' ? json({ error: 'password_confirmation_required' }, 423) : json(freshSignIn, 403);
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === '/api/passkeys') return json([{ id: 22, name: 'Old key', created_at: '2026-01-01' }]);
    if (url === '/api/passkeys/22' && init?.method === 'DELETE') return remove === 'none' ? new Response(null, { status: 204 }) : refuse(remove);
    if (url === '/api/passkeys/register/options') {
      if (register !== 'none') return refuse(register);
      return json({ challenge: 'AA', user: { id: 'AA', name: 'synthetic@example.test', displayName: 'Synthetic' }, rp: { name: 'Synthetic' }, pubKeyCredParams: [] });
    }
    if (url === '/api/passkeys/register') return json({ success: true });
    throw new Error(`Unexpected synthetic URL: ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  const endpoints: AuthEndpointConfig = { csrfToken: 'synthetic-csrf' };
  const success = vi.fn(); const error = vi.fn();
  const calls = (suffix: string) => fetchMock.mock.calls.filter(([input]) => String(input).endsWith(suffix)).length;
  async function page(props: Partial<PasskeySectionProps> = {}) {
    const view = render(<PasskeySection components={components} endpoints={endpoints} onSuccess={success} onError={error} {...props} />);
    await screen.findByText('Old key');
    return view;
  }
  return { create, fetchMock, success, error, calls, page };
}

const addButton = () => screen.getByRole('button', { name: 'Add Passkey' }) as HTMLButtonElement;
const deleteButton = () => screen.getByRole('button', { name: /^Delete passkey/ }) as HTMLButtonElement;

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('PasskeySection sign-in-again link', () => {
  it('shows the link on a 423 during enrollment instead of the inline confirmation, without retrying', async () => {
    const fixture = setup({ register: 'locked' });
    await fixture.page({ signInAgain });
    fireEvent.click(addButton());
    const link = await screen.findByRole('link', { name: 'Sign in again' });
    expect(link.getAttribute('href')).toBe(signInAgain.href);
    expect(screen.getByRole('status').textContent).toContain('Adding a passkey needs a recent sign-in. You will come straight back here.');
    expect(screen.queryByLabelText('Current password')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Confirm your identity' })).toBeNull();
    await waitFor(() => expect(addButton().disabled).toBe(false));
    expect(deleteButton().disabled).toBe(false);
    expect(fixture.calls('/register/options')).toBe(1);
    expect(fixture.calls('/confirm-password') + fixture.calls('/confirm/options') + fixture.calls('/passkeys/confirm')).toBe(0);
    expect(fixture.fetchMock).toHaveBeenCalledTimes(2);
    expect(fixture.create).not.toHaveBeenCalled();
    expect(fixture.success).not.toHaveBeenCalled();
    expect(fixture.error).not.toHaveBeenCalled();
  });

  it('uses the consumer label and message', async () => {
    const fixture = setup({ register: 'locked' });
    await fixture.page({ signInAgain: { ...signInAgain, label: 'Reauthenticate', message: 'Synthetic: sign in first.' } });
    fireEvent.click(addButton());
    expect((await screen.findByRole('link', { name: 'Reauthenticate' })).getAttribute('href')).toBe(signInAgain.href);
    expect(screen.getByText('Synthetic: sign in first.')).toBeTruthy();
    expect(fixture.calls('/register/options')).toBe(1);
  });

  it('shows the link with the server message on a 403 fresh_sign_in_required during removal', async () => {
    const fixture = setup({ remove: 'fresh' });
    await fixture.page({ signInAgain });
    fireEvent.click(deleteButton());
    expect((await screen.findByRole('link', { name: 'Sign in again' })).getAttribute('href')).toBe(signInAgain.href);
    expect(screen.getByRole('status').textContent).toContain(freshSignIn.message);
    expect(screen.queryByLabelText('Current password')).toBeNull();
    expect(screen.getByText('Old key')).toBeTruthy();
    await waitFor(() => expect(deleteButton().disabled).toBe(false));
    expect(fixture.fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE')).toHaveLength(1);
    expect(fixture.success).not.toHaveBeenCalled();
    expect(fixture.error).not.toHaveBeenCalled();
  });

  it('shows the link on a 423 during removal without retrying', async () => {
    const fixture = setup({ remove: 'locked' });
    await fixture.page({ signInAgain });
    fireEvent.click(deleteButton());
    await screen.findByRole('link', { name: 'Sign in again' });
    expect(screen.getByRole('status').textContent).toContain('Removing a passkey needs a recent sign-in.');
    expect(screen.queryByRole('group', { name: 'Confirm your identity' })).toBeNull();
    expect(fixture.fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE')).toHaveLength(1);
  });

  it('shows the link with the server message on a 403 fresh_sign_in_required during enrollment', async () => {
    const fixture = setup({ register: 'fresh' });
    await fixture.page({ signInAgain });
    fireEvent.click(addButton());
    await screen.findByRole('link', { name: 'Sign in again' });
    expect(screen.getByRole('status').textContent).toContain(freshSignIn.message);
    expect(fixture.calls('/register/options')).toBe(1);
    expect(fixture.error).not.toHaveBeenCalled();
  });

  it('clears the notice when the next attempt succeeds', async () => {
    const fixture = setup({ register: 'locked' });
    await fixture.page({ signInAgain });
    fireEvent.click(addButton());
    await screen.findByRole('link', { name: 'Sign in again' });
    fixture.fetchMock.mockImplementationOnce(async () => json({ challenge: 'AA', user: { id: 'AA', name: 'synthetic@example.test', displayName: 'Synthetic' }, rp: { name: 'Synthetic' }, pubKeyCredParams: [] }));
    await waitFor(() => expect(addButton().disabled).toBe(false));
    fireEvent.click(addButton());
    await waitFor(() => expect(fixture.success).toHaveBeenCalledWith('Passkey registered successfully.'));
    expect(screen.queryByRole('link', { name: 'Sign in again' })).toBeNull();
  });

  it('keeps other 403s generic', async () => {
    const fixture = setup();
    await fixture.page({ signInAgain });
    fixture.fetchMock.mockResolvedValueOnce(json({ error: 'forbidden' }, 403));
    fireEvent.click(deleteButton());
    await waitFor(() => expect(fixture.error).toHaveBeenCalledWith('passkeys', 'Failed to delete passkey'));
    expect(screen.queryByRole('link', { name: 'Sign in again' })).toBeNull();
  });

  it('without the prop, a 403 fresh_sign_in_required on removal stays a generic failure', async () => {
    const fixture = setup({ remove: 'fresh' });
    await fixture.page();
    fireEvent.click(deleteButton());
    await waitFor(() => expect(fixture.error).toHaveBeenCalledWith('passkeys', 'Failed to delete passkey'));
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('without the prop, a 403 fresh_sign_in_required on enrollment reports the error code as before', async () => {
    const fixture = setup({ register: 'fresh' });
    await fixture.page();
    fireEvent.click(addButton());
    await waitFor(() => expect(fixture.error).toHaveBeenCalledWith('passkeys', 'fresh_sign_in_required'));
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('registerPasskey throws FreshSignInRequiredError carrying the server message and purpose', async () => {
    setup({ register: 'fresh' });
    const failure = await registerPasskey().catch((caught: unknown) => caught);
    expect(failure).toBeInstanceOf(FreshSignInRequiredError);
    expect(failure).toMatchObject({ message: 'fresh_sign_in_required', serverMessage: freshSignIn.message, purpose: 'passkeys' });
  });
});

describe('PasskeySection disabled', () => {
  it('lists passkeys but disables adding, naming and removing', async () => {
    const fixture = setup();
    await fixture.page({ disabled: true, signInAgain });
    expect(addButton().disabled).toBe(true);
    expect(deleteButton().disabled).toBe(true);
    expect((screen.getByLabelText('Passkey name') as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(addButton());
    fireEvent.click(deleteButton());
    expect(fixture.fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('link', { name: 'Sign in again' })).toBeNull();
  });

  it('re-enables the controls when disabled is lifted', async () => {
    const fixture = setup();
    const view = await fixture.page({ disabled: true });
    view.rerender(<PasskeySection components={components} endpoints={{ csrfToken: 'synthetic-csrf' }} />);
    expect(addButton().disabled).toBe(false);
    expect(deleteButton().disabled).toBe(false);
  });
});
