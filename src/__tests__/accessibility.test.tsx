// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiCredentialsSection, type ApiCredentialIndex } from '../api-credentials-section';
import { ResetPasswordForm, SignupForm } from '../forms';
import { PasskeyLoginButton } from '../passkey-login-button';
import { PasskeySection } from '../passkey-section';
import { ScopePicker } from '../scope-picker';
import type { AuthComponentSet } from '../types';

const components: AuthComponentSet = {
  Button: ({ variant: _variant, ...props }) => <button {...props} />,
  Card: (props) => <div {...props} />,
  CardContent: (props) => <div {...props} />,
  CardDescription: (props) => <div {...props} />,
  CardHeader: (props) => <div {...props} />,
  CardTitle: (props) => <div {...props} />,
  Input: (props) => <input {...props} />,
  Label: (props) => <label {...props} />,
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const token = (id: string, name: string) => ({ id, name, scopes: ['items:read'], created_at: null, expires_at: null, revoke_href: `/tokens/${id}` });
const app = (id: string, name: string) => ({ id, name, confidential: true, redirect_uris: ['https://app.example.test'], scopes: ['items:read'], created_at: null, delete_href: `/apps/${id}` });

function described(element: HTMLElement): string {
  return (element.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? `missing #${id}`).join(' ');
}

beforeEach(() => vi.stubGlobal('PublicKeyCredential', class {}));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('ApiCredentialsSection accessibility', () => {
  function serve(tokens = [token('1', 'Laptop'), token('2', 'Server')], apps = [app('9', 'Calendar')]) {
    const state = { tokens, apps };
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') {
        state.tokens = state.tokens.filter((entry) => entry.revoke_href !== url);
        state.apps = state.apps.filter((entry) => entry.delete_href !== url);
        return json(200, {});
      }
      if (init?.method === 'POST') return json(201, { data: { kind: 'token', name: 'New', token: 'synthetic-secret' } });
      const data: ApiCredentialIndex = {
        scopes: [{ id: 'items:read', description: 'Read items' }],
        token_lifetimes: ['P30D'], issue_token_href: '/tokens', register_app_href: '/apps', ...state,
      };
      return json(200, { data });
    }));
  }

  it('names the credential on each revoke and delete button', async () => {
    serve();
    render(<ApiCredentialsSection indexUrl="/i" components={components} />);
    await screen.findByRole('button', { name: 'Revoke Laptop' });
    screen.getByRole('button', { name: 'Revoke Server' });
    screen.getByRole('button', { name: 'Delete Calendar' });
  });

  it('moves the focus to the list when the focused row is removed', async () => {
    serve();
    render(<ApiCredentialsSection indexUrl="/i" components={components} />);
    for (const [name, list] of [['Revoke Laptop', 'API tokens'], ['Delete Calendar', 'OAuth apps']]) {
      const button = await screen.findByRole('button', { name });
      button.focus();
      fireEvent.click(button);
      await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('list', { name: list })));
    }
  });

  it('leaves the focus alone when the person has moved it', async () => {
    serve();
    render(<ApiCredentialsSection indexUrl="/i" components={components} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Revoke Laptop' }));
    screen.getByLabelText('Token name').focus();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Revoke Laptop' })).toBeNull());
    expect(document.activeElement).toBe(screen.getByLabelText('Token name'));
  });

  it('announces a copied secret without repeating the secret', async () => {
    serve();
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn(async () => undefined) } });
    render(<ApiCredentialsSection indexUrl="/i" components={components} />);
    fireEvent.change(await screen.findByLabelText('Token name'), { target: { value: 'New' } });
    fireEvent.click(screen.getAllByRole('checkbox')[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Create API token' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Copy API token' }));
    await screen.findByRole('button', { name: 'Copied API token' });
    const statuses = screen.getAllByRole('status').map((status) => status.textContent);
    expect(statuses).toContain('API token copied');
    expect(statuses.join()).not.toContain('synthetic-secret');

    // A second copy empties the announcement before it is made again.
    const region = screen.getAllByRole('status').find((status) => status.textContent === 'API token copied')!;
    fireEvent.click(screen.getByRole('button', { name: 'Copied API token' }));
    expect(region.textContent).toBe('');
    await waitFor(() => expect(region.textContent).toBe('API token copied'));
  });

  it('sets the heading level', async () => {
    serve();
    const { rerender } = render(<ApiCredentialsSection indexUrl="/i" components={components} />);
    await screen.findByRole('heading', { level: 3, name: 'API tokens' });
    rerender(<ApiCredentialsSection indexUrl="/i" components={components} headingLevel={2} />);
    screen.getByRole('heading', { level: 2, name: 'OAuth apps' });
  });
});

describe('PasskeySection accessibility', () => {
  const passkeys = [{ id: 1, name: 'Phone', created_at: '2026-01-01' }, { id: 2, name: 'Laptop', created_at: '2026-01-01' }];

  function serve(locked: boolean) {
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method !== 'DELETE') return json(200, passkeys);
      return locked ? json(423, { error: 'password_confirmation_required' }) : new Response(null, { status: 204 });
    }));
  }

  async function remove(name: string) {
    const button = await screen.findByRole('button', { name: `Delete passkey “${name}”` });
    button.focus();
    fireEvent.click(button);
    return button;
  }

  it('moves the focus to the list when a passkey is removed', async () => {
    serve(false);
    render(<PasskeySection components={components} />);
    await remove('Phone');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('list', { name: 'Passkeys' })));
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    await remove('Laptop');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByText('No passkeys registered yet.')));
  });

  it('focuses the identity confirmation, and returns to the button when it is cancelled', async () => {
    serve(true);
    render(<PasskeySection components={components} />);
    const button = await remove('Laptop');
    const group = await screen.findByRole('group', { name: 'Confirm your identity' });
    // The focus moves in an effect, which can run just after the group appears.
    await waitFor(() => expect(document.activeElement).toBe(group));
    expect(described(group)).toContain('remove “Laptop”');
    const cancel = within(group).getByRole('button', { name: 'Cancel' });
    cancel.focus();
    fireEvent.click(cancel);
    expect(document.activeElement).toBe(button);
  });

  it('returns to the button that was clicked without being focused, as in Safari', async () => {
    serve(true);
    render(<PasskeySection components={components} />);
    const button = await screen.findByRole('button', { name: 'Delete passkey “Laptop”' });
    fireEvent.click(button);
    await screen.findByRole('group', { name: 'Confirm your identity' });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(document.activeElement).toBe(button);
  });
});

it('announces a failed passkey sign-in', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json(500, { message: 'Try later.' })));
  render(<PasskeyLoginButton components={{ Button: components.Button }} />);
  fireEvent.click(screen.getByRole('button'));
  expect((await screen.findByRole('alert')).textContent).toBe('Failed to get authentication options');
});

it('ties sign-up errors and help to their fields and focuses the first refused one', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => json(422, { message: 'Invalid', errors: { plan: ['Unknown.'], email: ['Already used.'], terms: ['Required.'] } })));
  render(
    <SignupForm
      components={components}
      fields={[
        { name: 'plan', label: 'Plan', type: 'hidden' },
        { name: 'name', label: 'Name' },
        { name: 'email', label: 'Email', helpText: 'We send a code here.' },
        { name: 'terms', label: 'Terms', type: 'checkbox' },
      ]}
    />,
  );
  expect(described(screen.getByLabelText('Email'))).toBe('We send a code here.');
  fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));
  await screen.findByText('Already used.');
  expect(described(screen.getByLabelText('Email'))).toBe('We send a code here. Already used.');
  expect(described(screen.getByLabelText('Terms'))).toBe('Required.');
  expect(screen.getByLabelText('Terms').getAttribute('aria-invalid')).toBe('true');
  expect(screen.getByLabelText('Name').hasAttribute('aria-describedby')).toBe(false);
  await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Email')));
});

it('ties the password help to the reset field', () => {
  render(<ResetPasswordForm components={components} passwordHelpText="At least 12 characters." />);
  expect(described(screen.getByLabelText('Password'))).toBe('At least 12 characters.');
});

it('gives an injected checkbox the "needed by" note', () => {
  render(
    <ScopePicker
      idPrefix="scope"
      scopes={[{ id: 'read-needed', description: 'Similar id' }, { id: 'read', description: 'Read' }, { id: 'write', description: 'Write' }]}
      implications={{ write: ['read'] }}
      selected={['read', 'write']}
      onChange={() => undefined}
      components={{ ...components, Checkbox: ({ onCheckedChange: _change, checked, ...props }) => <span role="checkbox" aria-checked={checked} {...props} /> }}
    />,
  );
  expect(described(screen.getAllByRole('checkbox')[1])).toBe('needed by write');
});
