import * as React from 'react';

import { defaultRateLimitMessage, errorMessage, safeRedirectUrl, sendForm } from './auth-request';
import { resolveAuthComponents } from './components';
import type { AuthComponentInput, AuthFormMethod, AuthJsonResponse } from './types';

/** Overridable copy shared by `EmailCodeForm` and `TwoFactorForm`. */
export interface EmailCodeFormCopy {
  title?: React.ReactNode;
  /** Defaults to "Enter the N-digit code sent to your email address." */
  description?: React.ReactNode;
  codeLabel?: React.ReactNode;
  submitLabel?: React.ReactNode;
  submittingLabel?: React.ReactNode;
  resendLabel?: React.ReactNode;
  resendingLabel?: React.ReactNode;
  /** Shown after a resend when the server's response carries no `message`. */
  resentMessage?: string;
}

/** What the `actions` render function receives, for app-specific actions below the form. */
export interface EmailCodeFormActions {
  /** Replace the status line shown below the actions. */
  setMessage: (message: string) => void;
  /** True while the code or a resend request is in flight. */
  busy: boolean;
}

export interface EmailCodeFormProps extends EmailCodeFormCopy {
  components: AuthComponentInput;
  /** Where the code is sent. */
  submitUrl: string;
  /** Builds the request body from the trimmed code. Defaults to `{ code }`. */
  buildSubmitBody?: (code: string) => Record<string, unknown>;
  /** HTTP method for the code request. Defaults to `POST`. */
  method?: AuthFormMethod;
  /** Where "Send a new code" posts. The resend button is hidden when omitted. */
  resendUrl?: string | null;
  /** Builds the resend request body. Defaults to `{}`. */
  buildResendBody?: () => Record<string, unknown>;
  csrfToken?: string;
  /** Number of digits in the code. Defaults to 6. */
  codeLength?: number;
  /** Prefix for element IDs; the code input is `${idPrefix}-code`. Defaults to `email-code`. */
  idPrefix?: string;
  /** Content above the title, such as a logo or an explanation of why the code is needed. */
  header?: React.ReactNode;
  /** Render only the form and actions, without the card, title and description. */
  unwrapped?: boolean;
  /** Hide the resend button even when `resendUrl` is set. */
  hideResend?: boolean;
  /** A hint shown below the actions, e.g. a fixed test code outside production. Nothing is shown when empty. */
  testCodeHint?: string | null;
  /** App-specific actions rendered after the resend button. */
  actions?: React.ReactNode | ((actions: EmailCodeFormActions) => React.ReactNode);
  /**
   * Formats an HTTP 429 using the `Retry-After` seconds (or `null`). Defaults to a message naming the wait;
   * `null` passes the server's own message through.
   */
  rateLimitMessage?: ((retryAfterSeconds: number | null) => string) | null;
  onSubmitStart?: () => void;
  /** Called with the server's response. Without it, a safe `redirect` in the response is followed. */
  onSuccess?: (result: AuthJsonResponse) => void;
  onError?: (message: string) => void;
  /** Called after a successful resend, e.g. to pick up a rotated token from the response. */
  onResend?: (result: AuthJsonResponse) => void;
}

/**
 * A form for a code sent by email: sign-in verification, step-up before a sensitive
 * action, or re-verifying an address. The endpoint and request body are the caller's;
 * this owns the input, the busy state and a synchronous guard so two fast clicks or
 * Enter presses send one request.
 */
export function EmailCodeForm({
  components,
  submitUrl,
  buildSubmitBody,
  method = 'POST',
  resendUrl,
  buildResendBody,
  csrfToken,
  codeLength = 6,
  idPrefix = 'email-code',
  header,
  unwrapped = false,
  hideResend = false,
  testCodeHint,
  actions,
  rateLimitMessage = defaultRateLimitMessage,
  onSubmitStart,
  onSuccess,
  onError,
  onResend,
  title = 'Enter your verification code',
  description,
  codeLabel = 'Verification Code',
  submitLabel = 'Verify Code',
  submittingLabel = 'Verifying...',
  resendLabel = 'Send a new code',
  resendingLabel = 'Sending...',
  resentMessage = 'A new verification code has been sent.',
}: EmailCodeFormProps) {
  const { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label } = resolveAuthComponents(components);
  const [code, setCode] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [resending, setResending] = React.useState(false);
  const [message, setMessage] = React.useState('');
  const submitting = React.useRef(false);
  const resendInFlight = React.useRef(false);
  const inputId = `${idPrefix}-code`;

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    // Set before anything awaits, so a second submit in the same tick is ignored.
    if (submitting.current) return;
    submitting.current = true;
    onSubmitStart?.();
    setLoading(true);
    setMessage('');

    try {
      const trimmed = code.trim();
      const result = await sendForm(submitUrl, buildSubmitBody ? buildSubmitBody(trimmed) : { code: trimmed }, csrfToken, method);
      onSuccess?.(result);
      if (!onSuccess) {
        const redirect = safeRedirectUrl(result.redirect);
        if (redirect !== null) window.location.href = redirect;
      }
    } catch (error: unknown) {
      setCode('');
      onError?.(errorMessage(error, 'Verification failed', rateLimitMessage));
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  }

  async function resend() {
    if (!resendUrl || resendInFlight.current) return;
    resendInFlight.current = true;
    setResending(true);
    setMessage('');

    try {
      const result = await sendForm(resendUrl, buildResendBody ? buildResendBody() : {}, csrfToken);
      onResend?.(result);
      setMessage(typeof result.message === 'string' && result.message !== '' ? result.message : resentMessage);
    } catch (error: unknown) {
      onError?.(errorMessage(error, 'Could not resend verification code', rateLimitMessage));
    } finally {
      resendInFlight.current = false;
      setResending(false);
    }
  }

  const form = (
    <form className="space-y-4" onSubmit={(event) => void onSubmit(event)}>
      <div className="space-y-1">
        <Label htmlFor={inputId}>{codeLabel}</Label>
        <Input
          id={inputId}
          type="text"
          inputMode="numeric"
          pattern={`[0-9]{${codeLength}}`}
          maxLength={codeLength}
          autoComplete="one-time-code"
          required
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
        />
      </div>
      <Button type="submit" className="w-full" disabled={loading || code.length !== codeLength}>{loading ? submittingLabel : submitLabel}</Button>
    </form>
  );

  const renderedActions = typeof actions === 'function' ? actions({ setMessage, busy: loading || resending }) : actions;

  const footer = (
    <div className="mt-4 space-y-2 text-sm">
      {resendUrl && !hideResend ? (
        <Button type="button" variant="outline" className="w-full" disabled={resending} onClick={() => void resend()}>
          {resending ? resendingLabel : resendLabel}
        </Button>
      ) : null}
      {renderedActions}
      {message ? <p role="status">{message}</p> : null}
      {testCodeHint ? <p>{testCodeHint}</p> : null}
    </div>
  );

  if (unwrapped) {
    return (
      <>
        {header}
        {form}
        {footer}
      </>
    );
  }

  return (
    <Card>
      <CardHeader>
        {header}
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description ?? `Enter the ${codeLength}-digit code sent to your email address.`}</CardDescription>
      </CardHeader>
      <CardContent>
        {form}
        {footer}
      </CardContent>
    </Card>
  );
}
