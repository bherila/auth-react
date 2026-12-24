import { Key, Plus, Trash2 } from 'lucide-react';
import * as React from 'react';
import { flushSync } from 'react-dom';

import { throwIfAborted } from './abort-utils';
import { resolveAuthComponents } from './components';
import { isFocusLost } from './focus';
import type { AuthComponentInput, AuthEndpointConfig, Passkey } from './types';
import { confirmPasskey, confirmPasswordForPasskey, FreshSignInRequiredError, getCsrfToken, getDefaultPasskeyName, isAbortError, PasswordConfirmationRequiredError, registerPasskey as createPasskey } from './webauthn-utils';

type Removal = { kind: 'remove'; passkey: Passkey; url: string };
type PasskeyAction = { kind: 'register' } | Removal;

/**
 * Replaces the inline password / existing-passkey confirmation with a link that runs the
 * provider's ordinary sign-in and returns to this page.
 */
export interface PasskeySignInAgain {
  /** Where the link goes, for example `/login?return_to=%2Fsettings`. */
  href: string;
  /** Link text. Default: "Sign in again". */
  label?: string;
  /**
   * Notice shown above the link. Default: "Adding a passkey needs a recent sign-in. You will
   * come straight back here." (or "Removing ..."). A 403 `fresh_sign_in_required` refusal's
   * own `message` takes precedence.
   */
  message?: string;
}

export interface PasskeySectionProps {
  endpoints?: AuthEndpointConfig;
  components: AuthComponentInput;
  onSuccess?: (message: string) => void;
  onError?: (field: string, message: string) => void;
  /**
   * Opt out of the inline confirmation. When given, a 423 `password_confirmation_required`
   * or a 403 `fresh_sign_in_required` on add or remove ends the attempt and shows a notice
   * with this link instead. Omit it to keep the inline confirmation.
   */
  signInAgain?: PasskeySignInAgain;
  /** Disables adding and removing passkeys. The list still loads. */
  disabled?: boolean;
}

const defaultSignInAgainLabel = 'Sign in again';

function defaultSignInAgainMessage(kind: PasskeyAction['kind']): string {
  return `${kind === 'remove' ? 'Removing' : 'Adding'} a passkey needs a recent sign-in. You will come straight back here.`;
}

export function PasskeySection({ endpoints = {}, components, onSuccess, onError, signInAgain, disabled = false }: PasskeySectionProps) {
  const { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label } = resolveAuthComponents(components);
  const [passkeys, setPasskeys] = React.useState<Passkey[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState<PasskeyAction['kind'] | null>(null);
  const [pendingName, setPendingName] = React.useState('');
  const [pending, setPending] = React.useState<PasskeyAction | null>(null);
  const [password, setPassword] = React.useState('');
  const [confirmationError, setConfirmationError] = React.useState('');
  const [signInNotice, setSignInNotice] = React.useState<string | null>(null);
  const operation = React.useRef<AbortController | null>(null);
  const passwordId = React.useId();
  const confirmationTextId = React.useId();
  const confirmation = React.useRef<HTMLDivElement>(null);
  const list = React.useRef<HTMLDivElement & HTMLParagraphElement>(null);
  const trigger = React.useRef<HTMLElement | null>(null);
  const restoreFocus = React.useRef(false);

  // The confirmation opens below the list, away from the button that asked for it.
  React.useEffect(() => {
    if (!pending) return;
    restoreFocus.current = true;
    confirmation.current?.focus();
  }, [pending]);

  // Closing it, or removing a passkey, takes the focused button away. Focus the person has
  // moved elsewhere meanwhile is left alone.
  React.useEffect(() => {
    if (pending || busy || !restoreFocus.current) return;
    restoreFocus.current = false;
    if (!isFocusLost()) return;
    if (trigger.current?.isConnected) trigger.current.focus();
    if (isFocusLost()) list.current?.focus();
  }, [pending, busy, passkeys]);

  React.useEffect(() => {
    operation.current = null;
    setBusy(null);
    setPending(null);
    setPassword('');
    setConfirmationError('');
    setPendingName('');
    setSignInNotice(null);
    return () => { operation.current?.abort(); operation.current = null; };
  }, [endpoints.passkeyList, endpoints.confirmPassword, endpoints.passkeyConfirmOptions, endpoints.passkeyConfirm, endpoints.passkeyRegisterOptions, endpoints.passkeyRegister, endpoints.csrfToken]);

  const listUrl = endpoints.passkeyList ?? '/api/passkeys';
  const registerOptionsUrl = endpoints.passkeyRegisterOptions ?? '/api/passkeys/register/options';
  const registerUrl = endpoints.passkeyRegister ?? '/api/passkeys/register';
  const deleteUrl = endpoints.passkeyDelete ?? ((id: number | string) => `/api/passkeys/${id}`);

  // Hosts often create a new delete callback on render. Compare its destination.
  React.useEffect(() => {
    if (pending?.kind === 'remove' && pending.url !== deleteUrl(pending.passkey.id)) cancelConfirmation();
  }, [pending, deleteUrl]);

  const fetchPasskeys = React.useCallback(async () => {
    try {
      const res = await fetch(listUrl);
      if (res.ok) {
        setPasskeys(await res.json());
      }
    } catch {
      onError?.('passkeys', 'Failed to load passkeys');
    } finally {
      setLoading(false);
    }
  }, [listUrl, onError]);

  React.useEffect(() => {
    void fetchPasskeys();
  }, [fetchPasskeys]);

  function showSignInAgain(kind: PasskeyAction['kind'], serverMessage?: string | null) {
    setSignInNotice(serverMessage || signInAgain?.message || defaultSignInAgainMessage(kind));
  }

  async function runAction(action: PasskeyAction, method?: 'password' | 'passkey', activated?: HTMLElement) {
    if (disabled) return;
    if (operation.current && !operation.current.signal.aborted) return;
    const controller = new AbortController();
    operation.current = controller;
    // Not document.activeElement: Safari does not focus a button that is clicked.
    if (activated) trigger.current = activated;
    const submittedPassword = password;
    setPassword('');
    setConfirmationError('');
    if (signInAgain) setSignInNotice(null);
    setBusy(action.kind);

    try {
      if (method === 'password') await confirmPasswordForPasskey({ password: submittedPassword, endpoints, signal: controller.signal });
      if (method === 'passkey') await confirmPasskey({ endpoints, signal: controller.signal });
      throwIfAborted(controller.signal);
      if (action.kind === 'remove') {
        setPending(null);
        await deletePasskey(action, controller.signal, !method);
        return;
      }

      const name = pendingName || getDefaultPasskeyName();
      flushSync(() => setPendingName(name));
      await createPasskey({ endpoints: { ...endpoints, passkeyRegisterOptions: registerOptionsUrl, passkeyRegister: registerUrl }, name, signal: controller.signal });
      throwIfAborted(controller.signal);
      setPending(null);
      setPendingName('');
      onSuccess?.('Passkey registered successfully.');
      await fetchPasskeys();
    } catch (caughtError: unknown) {
      if (!controller.signal.aborted && !isAbortError(caughtError)) {
        if (signInAgain && (caughtError instanceof PasswordConfirmationRequiredError || caughtError instanceof FreshSignInRequiredError)) {
          setPending(null);
          showSignInAgain(action.kind, caughtError instanceof FreshSignInRequiredError ? caughtError.serverMessage : null);
        } else if (caughtError instanceof PasswordConfirmationRequiredError) {
          setPending(action);
          if (method) setConfirmationError('Confirmation is still required. Try again or sign in again.');
        } else {
          const message = caughtError instanceof Error ? caughtError.message : 'Passkey registration failed';
          if (method) setConfirmationError(message);
          onError?.('passkeys', message);
        }
      }
    } finally {
      if (operation.current === controller) {
        operation.current = null;
        if (!controller.signal.aborted) setBusy(null);
      }
    }
  }

  function cancelConfirmation() {
    operation.current?.abort();
    operation.current = null;
    setBusy(null);
    setPassword('');
    setConfirmationError('');
    setPending(null);
  }

  async function deletePasskey(action: Removal, signal: AbortSignal, allowConfirmation: boolean) {
    try {
      const res = await fetch(action.url, {
        method: 'DELETE',
        headers: { Accept: 'application/json', 'X-CSRF-TOKEN': getCsrfToken(endpoints.csrfToken) },
        signal,
      });

      if (signInAgain && (res.status === 423 || res.status === 403)) {
        const refusal = await res.json().catch(() => null) as { error?: unknown; message?: unknown } | null;
        const stale = res.status === 423
          ? refusal?.error === 'password_confirmation_required'
          : refusal?.error === 'fresh_sign_in_required';
        if (!stale) throw new Error('Delete failed');
        if (!signal.aborted) showSignInAgain('remove', res.status === 403 && typeof refusal?.message === 'string' ? refusal.message : null);
        return;
      }
      if (allowConfirmation && res.status === 423 && (await res.json())?.error === 'password_confirmation_required') {
        if (!signal.aborted) setPending(action);
        return;
      }
      if (!res.ok) throw new Error('Delete failed');
    } catch {
      if (!signal.aborted) onError?.('passkeys', 'Failed to delete passkey');
      return;
    }

    throwIfAborted(signal);
    restoreFocus.current = true;
    setPasskeys((current) => current.filter((item) => item.id !== action.passkey.id));
    onSuccess?.('Passkey removed.');
  }

  const isWebAuthnSupported = typeof window !== 'undefined' && !!window.PublicKeyCredential;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Key aria-hidden="true" className="h-5 w-5" />
          Passkeys
        </CardTitle>
        <CardDescription>Manage passkeys for passwordless login.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!isWebAuthnSupported ? <p className="text-sm text-muted-foreground">Your browser does not support passkeys.</p> : null}

        {loading ? (
          <p className="text-sm text-muted-foreground">Loading passkeys...</p>
        ) : passkeys.length === 0 ? (
          <p ref={list} tabIndex={-1} className="text-sm text-muted-foreground">No passkeys registered yet.</p>
        ) : (
          <div ref={list} tabIndex={-1} role="list" aria-label="Passkeys" className="divide-y rounded-md border">
            {passkeys.map((passkey) => (
              <div key={passkey.id} role="listitem" className="flex items-center justify-between gap-3 p-3">
                <div>
                  <div className="font-medium">{passkey.name}</div>
                  <div className="text-sm text-muted-foreground">{new Date(passkey.created_at).toLocaleDateString()}</div>
                </div>
                <Button type="button" variant="ghost" size="icon" aria-label={`Delete passkey “${passkey.name}”`} disabled={disabled || !!busy || !!pending} onClick={(event) => void runAction({ kind: 'remove', passkey, url: deleteUrl(passkey.id) }, undefined, event.currentTarget)}>
                  <Trash2 aria-hidden="true" />
                </Button>
              </div>
            ))}
          </div>
        )}

        {isWebAuthnSupported ? (
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="flex-1 space-y-1">
              <Label htmlFor="passkey-name">Passkey name</Label>
              <Input id="passkey-name" value={pendingName} disabled={disabled} onChange={(event) => setPendingName(event.target.value)} placeholder={getDefaultPasskeyName()} />
            </div>
            <Button type="button" className="self-end" variant="outline" disabled={disabled || !!busy || !!pending} onClick={(event) => void runAction({ kind: 'register' }, undefined, event.currentTarget)}>
              <Plus aria-hidden="true" />
              {busy === 'register' ? 'Registering...' : 'Add Passkey'}
            </Button>
          </div>
        ) : null}
        {signInAgain ? (
          <div role="status" aria-live="polite" className="space-y-1">
            {signInNotice ? (
              <>
                <p className="text-sm">{signInNotice}</p>
                <a href={signInAgain.href} className="text-sm font-medium underline underline-offset-4">{signInAgain.label || defaultSignInAgainLabel}</a>
              </>
            ) : null}
          </div>
        ) : null}
        {pending ? (
          <div ref={confirmation} tabIndex={-1} role="group" aria-label="Confirm your identity" aria-describedby={confirmationTextId} className="space-y-3">
            <p id={confirmationTextId}>Confirm your identity to {pending.kind === 'remove' ? `remove “${pending.passkey.name}”` : 'add a passkey'}. Use your password or an existing passkey.</p>
            <div className="space-y-1">
              <Label htmlFor={passwordId}>Current password</Label>
              <Input id={passwordId} type="password" autoComplete="current-password" value={password} disabled={disabled || !!busy} onChange={(event) => setPassword(event.target.value)} />
            </div>
            {confirmationError ? <p role="alert">{confirmationError}</p> : null}
            <div className="flex flex-wrap gap-2">
              <Button type="button" disabled={disabled || !!busy || password.length === 0} onClick={() => void runAction(pending, 'password')}>Confirm password and continue</Button>
              <Button type="button" variant="outline" disabled={disabled || !!busy} onClick={() => void runAction(pending, 'passkey')}>Use existing passkey</Button>
              <Button type="button" variant="ghost" onClick={cancelConfirmation}>Cancel</Button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
