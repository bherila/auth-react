import * as React from 'react';

import { AuthRequestError, defaultRateLimitMessage, errorMessage, safeRedirectUrl, sendForm } from './auth-request';
import { resolveAuthComponents } from './components';
import { EmailCodeForm, type EmailCodeFormActions, type EmailCodeFormCopy } from './email-code-form';
import { PasskeyAuthenticationContext, usePasskeyAuthentication } from './passkey-authentication';
import { PasskeyLoginButton } from './passkey-login-button';
import type { AuthComponentInput, AuthEndpointConfig, AuthFormMethod, AuthJsonResponse, AuthSignupField, AuthSignupValues, AuthValidationErrors } from './types';
import { getCsrfToken, isAbortError, isConditionalMediationAvailable } from './webauthn-utils';

interface AuthFormProps {
  endpoints?: AuthEndpointConfig;
  components: AuthComponentInput;
  onSuccess?: (result: AuthJsonResponse) => void;
  onError?: (message: string) => void;
}

export interface LoginRememberMeCheckboxProps {
  id: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  'aria-labelledby'?: string;
  'data-test'?: string;
}

export interface LoginFormProps extends AuthFormProps {
  /** Render only the controls when the consumer owns the card and heading. */
  unwrapped?: boolean;
  passkeySeparator?: React.ReactNode;
  enablePasskeys?: boolean;
  enablePasskeyAutofill?: boolean;
  initialEmail?: string;
  onEmailChange?: (email: string) => void;
  rememberMeCheckbox?: React.ComponentType<LoginRememberMeCheckboxProps>;
  rememberMeLabel?: React.ReactNode;
  rememberMeDataTest?: string;
  onSubmitStart?: () => void;
  onTwoFactorRequired?: (result: AuthJsonResponse & { attempt_token?: string }) => void;
  onPasskeySuccess?: (redirectUrl: string, result: AuthJsonResponse) => void;
}

interface SignupFormProps extends Omit<AuthFormProps, 'onSuccess'> {
  fields?: AuthSignupField[];
  initialValues?: AuthSignupValues;
  errors?: AuthValidationErrors;
  submitMode?: 'fetch' | 'native';
  title?: React.ReactNode;
  description?: React.ReactNode;
  submitLabel?: React.ReactNode;
  submittingLabel?: React.ReactNode;
  onSuccess?: (result: AuthJsonResponse, values: AuthSignupValues) => void | Promise<void>;
}

interface PasswordFormBaseProps extends AuthFormProps {
  onSubmitStart?: () => void;
  submitClassName?: string;
}

export interface PasswordResetRequestFormProps extends PasswordFormBaseProps {
  /**
   * Called instead of navigating when the response carries a `redirect` URL, e.g. when
   * recovery happens at an identity provider. Without it, the browser goes to that URL.
   * Only http(s) URLs (or URLs relative to the page) are followed or passed here.
   */
  onRedirect?: (url: string, result: AuthJsonResponse) => void;
  /** Formats an HTTP 429 using the `Retry-After` seconds (or `null`). `null` passes the server's own message through. */
  rateLimitMessage?: ((retryAfterSeconds: number | null) => string) | null;
}

export interface ResetPasswordFormProps extends PasswordFormBaseProps {
  token?: string;
  email?: string;
  /** Override field IDs when the embedding page already uses the default ID. */
  idPrefix?: string;
  minPasswordLength?: number;
  validatePasswordConfirmation?: boolean;
  passwordLabel?: React.ReactNode;
  passwordConfirmationLabel?: React.ReactNode;
  passwordHelpText?: React.ReactNode;
}

export interface TwoFactorFormProps extends AuthFormProps, EmailCodeFormCopy {
  attemptToken: string;
  /**
   * @deprecated Pass `testCodeHint` instead. When `testCodeHint` is undefined, any value other
   * than `production` still shows the fixed test-code hint.
   */
  appEnv?: string;
  /** The hint shown below the actions, e.g. a fixed test code. `null` or `''` shows nothing and overrides `appEnv`. */
  testCodeHint?: string | null;
  /** Content above the title, such as a logo. */
  header?: React.ReactNode;
  /** Hide "Send a new code". */
  hideResend?: boolean;
  /** Hide "This was not me". */
  hideReportSuspicious?: boolean;
  reportSuspiciousLabel?: React.ReactNode;
  /** Shown after a report when the server's response carries no `message`. */
  reportedMessage?: string;
  /**
   * Formats an HTTP 429 using the `Retry-After` seconds (or `null`). By default the server's
   * message is shown unchanged; pass a function (e.g. to match `EmailCodeForm`) to replace it.
   */
  rateLimitMessage?: ((retryAfterSeconds: number | null) => string) | null;
  onSubmitStart?: () => void;
  onReportSuspicious?: (result: AuthJsonResponse) => void;
}

const postForm = sendForm;

function DefaultRememberMeCheckbox({ checked, onCheckedChange, ...props }: LoginRememberMeCheckboxProps) {
  return (
    <input
      {...props}
      type="checkbox"
      checked={checked}
      onChange={(event) => onCheckedChange(event.target.checked)}
    />
  );
}

export function LoginForm({
  endpoints = {},
  components,
  onSuccess,
  onError,
  initialEmail = '',
  onEmailChange,
  rememberMeCheckbox: RememberMeCheckbox = DefaultRememberMeCheckbox,
  rememberMeLabel = 'Keep me signed in',
  rememberMeDataTest,
  onSubmitStart,
  onTwoFactorRequired,
  onPasskeySuccess,
  unwrapped = false,
  passkeySeparator,
  enablePasskeys = false,
  enablePasskeyAutofill = enablePasskeys,
}: LoginFormProps) {
  const { Button, Card, CardContent, CardHeader, CardTitle, Input, Label } = resolveAuthComponents(components);
  const [email, setEmail] = React.useState(initialEmail);
  const [password, setPassword] = React.useState('');
  const [remember, setRemember] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [conditionalPasskeyAvailable, setConditionalPasskeyAvailable] = React.useState(false);
  const passkeyAuthentication = usePasskeyAuthentication();
  const conditionalInterrupted = React.useRef(false);
  const submitting = React.useRef(false);
  const callbacks = React.useRef({ onError, onPasskeySuccess, remember });
  React.useLayoutEffect(() => {
    callbacks.current = { onError, onPasskeySuccess, remember };
  });
  const coordinatedAuthentication = React.useMemo(() => ({
    ...passkeyAuthentication,
    authenticate: (options: Parameters<typeof passkeyAuthentication.authenticate>[0]) => {
      if (options?.mediation !== 'conditional') conditionalInterrupted.current = true;
      return passkeyAuthentication.authenticate(options);
    },
  }), [passkeyAuthentication]);
  const passkeyEndpoints = React.useMemo(() => ({
    csrfToken: endpoints.csrfToken,
    passkeyAuth: endpoints.passkeyAuth,
    passkeyAuthOptions: endpoints.passkeyAuthOptions,
  }), [endpoints.csrfToken, endpoints.passkeyAuth, endpoints.passkeyAuthOptions]);

  React.useEffect(() => {
    setConditionalPasskeyAvailable(false);
    if (!enablePasskeyAutofill || conditionalInterrupted.current) return;
    let active = true;

    async function startConditionalPasskeyLogin() {
      const available = await isConditionalMediationAvailable();
      if (!available || !active || conditionalInterrupted.current) return;

      setConditionalPasskeyAvailable(true);

      try {
        const { redirectUrl, result } = await coordinatedAuthentication.authenticate({
          endpoints: passkeyEndpoints,
          mediation: 'conditional',
          remember: () => callbacks.current.remember,
        });

        if (!active) return;

        if (callbacks.current.onPasskeySuccess) {
          callbacks.current.onPasskeySuccess(redirectUrl, result);
        } else {
          window.location.href = redirectUrl;
        }
      } catch (error: unknown) {
        if (!isAbortError(error) && active) {
          callbacks.current.onError?.(error instanceof Error ? error.message : 'Passkey login failed');
        }
      }
    }

    void startConditionalPasskeyLogin();

    return () => {
      active = false;
      void coordinatedAuthentication.cancel(true);
    };
  }, [enablePasskeyAutofill, coordinatedAuthentication, passkeyEndpoints]);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    conditionalInterrupted.current = true;
    onSubmitStart?.();
    setLoading(true);

    try {
      await passkeyAuthentication.cancel();
      const result = await postForm(endpoints.login ?? '/login', { email, password, remember }, endpoints.csrfToken);
      if (result.requires_2fa) {
        onTwoFactorRequired?.(result);
        if (!onTwoFactorRequired && typeof result.attempt_token === 'string') {
          window.location.href = `/login/two-factor/${encodeURIComponent(result.attempt_token)}`;
        }
        return;
      }

      onSuccess?.(result);
      if (!onSuccess && result.redirect) window.location.href = result.redirect;
    } catch (error: unknown) {
      onError?.(error instanceof Error ? error.message : 'Login failed');
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  }

  const content = (
    <>
      <form className="space-y-4" onSubmit={(event) => void onSubmit(event)}>
        <div className="space-y-1">
          <Label htmlFor="login-email">Email</Label>
          <Input
            id="login-email"
            type="email"
            autoComplete={conditionalPasskeyAvailable ? 'username webauthn' : 'email'}
            required
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              onEmailChange?.(event.target.value);
            }}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="login-password">Password</Label>
          <Input id="login-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
        </div>
        <div className="flex items-center gap-2 text-sm">
          <RememberMeCheckbox
            id="login-remember"
            aria-labelledby="login-remember-label"
            data-test={rememberMeDataTest}
            checked={remember}
            onCheckedChange={setRemember}
          />
          <Label id="login-remember-label" htmlFor="login-remember">{rememberMeLabel}</Label>
        </div>
        <Button type="submit" className="w-full" disabled={loading}>{loading ? 'Signing in...' : 'Sign In'}</Button>
      </form>
      {enablePasskeys ? (
        <div className="mt-4">
          {passkeySeparator}
          <PasskeyAuthenticationContext.Provider value={coordinatedAuthentication}>
            <PasskeyLoginButton
              components={{ Button }}
              endpoints={endpoints}
              disabled={loading}
              remember={() => callbacks.current.remember}
              onSuccess={(redirectUrl, result) => {
                if (onPasskeySuccess) {
                  onPasskeySuccess(redirectUrl, result);
                } else {
                  window.location.href = redirectUrl;
                }
              }}
              onError={onError}
            />
          </PasskeyAuthenticationContext.Provider>
        </div>
      ) : null}
    </>
  );

  return unwrapped ? content : (
    <Card>
      <CardHeader><CardTitle>Sign In</CardTitle></CardHeader>
      <CardContent>{content}</CardContent>
    </Card>
  );
}

function defaultSignupFields(): AuthSignupField[] {
  return [
    { name: 'name', label: 'Name', required: true, autoComplete: 'name' },
    { name: 'email', label: 'Email', type: 'email', required: true, autoComplete: 'email' },
    { name: 'password', label: 'Password', type: 'password', required: true, autoComplete: 'new-password' },
    { name: 'password_confirmation', label: 'Confirm Password', type: 'password', required: true, autoComplete: 'new-password' },
  ];
}

function initialSignupValue(field: AuthSignupField, initialValues: AuthSignupValues): string | boolean {
  if (Object.prototype.hasOwnProperty.call(initialValues, field.name)) return initialValues[field.name];
  if (field.initialValue !== undefined) return field.initialValue;
  return field.type === 'checkbox' ? false : '';
}

export function SignupForm({
  endpoints = {},
  components,
  onSuccess,
  onError,
  fields = defaultSignupFields(),
  initialValues = {},
  errors = {},
  submitMode = 'fetch',
  title = 'Create Account',
  description,
  submitLabel = 'Create Account',
  submittingLabel = 'Creating account...',
}: SignupFormProps) {
  const { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label } = resolveAuthComponents(components);
  const [values, setValues] = React.useState<AuthSignupValues>(() => Object.fromEntries(
    fields.map((field) => [field.name, initialSignupValue(field, initialValues)]),
  ));
  const [fieldErrors, setFieldErrors] = React.useState<AuthValidationErrors>(errors);
  const [loading, setLoading] = React.useState(false);
  const noteId = React.useId();
  const form = React.useRef<HTMLFormElement>(null);
  const refused = React.useRef(false);

  React.useEffect(() => {
    if (!refused.current) return;
    refused.current = false;
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]:not([type="hidden"])')?.focus();
  }, [fieldErrors]);

  async function onSubmit(event: React.FormEvent) {
    setLoading(true);

    if (submitMode === 'native') {
      return;
    }

    event.preventDefault();
    setFieldErrors({});

    try {
      const result = await postForm(endpoints.signup ?? '/register', values, endpoints.csrfToken);
      await onSuccess?.(result, values);
      if (!onSuccess && result.redirect) window.location.href = result.redirect;
    } catch (error: unknown) {
      if (error instanceof AuthRequestError && error.result.errors && typeof error.result.errors === 'object') {
        refused.current = true;
        setFieldErrors(error.result.errors as AuthValidationErrors);
      }
      onError?.(error instanceof Error ? error.message : 'Signup failed');
    } finally {
      setLoading(false);
    }
  }

  function setValue(name: string, value: string | boolean) {
    setValues((current) => ({ ...current, [name]: value }));
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent>
        <form ref={form} className="space-y-4" method={submitMode === 'native' ? 'POST' : undefined} action={endpoints.signup ?? '/register'} onSubmit={(event) => void onSubmit(event)}>
          {submitMode === 'native' ? <input type="hidden" name="_token" value={getCsrfToken(endpoints.csrfToken)} /> : null}
          {fields.map((field, position) => {
            if (field.hiddenWhen?.(values)) return null;

            const error = fieldErrors[field.name]?.[0];
            const value = values[field.name];
            const helpId = `${noteId}help-${position}`;
            const errorId = `${noteId}error-${position}`;
            const describedBy = [field.helpText ? helpId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;

            if (field.type === 'checkbox') {
              return (
                <div className={field.containerClassName ?? 'space-y-1'} key={field.name}>
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      id={`signup-${field.name}`}
                      name={field.name}
                      type="checkbox"
                      value="1"
                      checked={Boolean(value)}
                      onChange={(event) => setValue(field.name, event.target.checked)}
                      required={field.required}
                      aria-invalid={Boolean(error)}
                      aria-describedby={describedBy}
                    />
                    <span>{field.label}</span>
                  </label>
                  {field.helpText ? <p id={helpId} className="text-xs text-muted-foreground">{field.helpText}</p> : null}
                  {error ? <p id={errorId} className="text-sm text-destructive">{error}</p> : null}
                </div>
              );
            }

            return (
              <div className={field.containerClassName ?? 'space-y-1'} key={field.name}>
                <Label htmlFor={`signup-${field.name}`}>{field.label}</Label>
                <Input
                  id={`signup-${field.name}`}
                  name={field.name}
                  type={field.type ?? 'text'}
                  placeholder={field.placeholder}
                  required={field.required}
                  autoComplete={field.autoComplete}
                  minLength={field.minLength}
                  maxLength={field.maxLength}
                  pattern={field.pattern}
                  inputMode={field.inputMode}
                  className={field.className}
                  aria-invalid={Boolean(error)}
                  aria-describedby={describedBy}
                  value={String(value ?? '')}
                  onChange={(event) => setValue(field.name, event.target.value)}
                />
                {field.helpText ? <p id={helpId} className="text-xs text-muted-foreground">{field.helpText}</p> : null}
                {error ? <p id={errorId} className="text-sm text-destructive">{error}</p> : null}
              </div>
            );
          })}
          <Button type="submit" className="w-full" disabled={loading}>{loading ? submittingLabel : submitLabel}</Button>
        </form>
      </CardContent>
    </Card>
  );
}

export function PasswordResetRequestForm({
  endpoints = {}, components, onSuccess, onError, onSubmitStart, submitClassName, onRedirect,
  rateLimitMessage = defaultRateLimitMessage,
}: PasswordResetRequestFormProps) {
  const { Button, Input, Label } = resolveAuthComponents(components);
  const [email, setEmail] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const submitting = React.useRef(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    onSubmitStart?.();
    setLoading(true);

    try {
      const result = await postForm(endpoints.forgotPassword ?? '/api/auth/forgot-password', { email }, endpoints.csrfToken);
      onSuccess?.(result);
      const redirect = safeRedirectUrl(result.redirect);
      if (redirect !== null) {
        if (onRedirect) {
          onRedirect(redirect, result);
        } else {
          window.location.assign(redirect);
        }
      }
    } catch (error: unknown) {
      onError?.(errorMessage(error, 'Password reset request failed', rateLimitMessage));
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={(event) => void onSubmit(event)}>
      <div className="space-y-1">
        <Label htmlFor="reset-email">Email</Label>
        <Input id="reset-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
      </div>
      <Button type="submit" className={submitClassName} disabled={loading}>{loading ? 'Sending...' : 'Send Reset Link'}</Button>
    </form>
  );
}

export function ResetPasswordForm({
  endpoints = {}, components, onSuccess, onError, onSubmitStart, submitClassName,
  token: initialToken = '', email: initialEmail = '', idPrefix = 'reset-password', minPasswordLength,
  validatePasswordConfirmation = false, passwordLabel = 'Password',
  passwordConfirmationLabel = 'Confirm Password', passwordHelpText,
}: ResetPasswordFormProps) {
  const { Button, Input, Label } = resolveAuthComponents(components);
  const helpId = React.useId();
  const [email, setEmail] = React.useState(initialEmail);
  const [token, setToken] = React.useState(initialToken);
  const [password, setPassword] = React.useState('');
  const [passwordConfirmation, setPasswordConfirmation] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const submitting = React.useRef(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting.current) return;
    onSubmitStart?.();
    if (validatePasswordConfirmation && password !== passwordConfirmation) {
      onError?.('Passwords do not match.');
      return;
    }
    if (minPasswordLength !== undefined && password.length < minPasswordLength) {
      onError?.(`Password must be at least ${minPasswordLength} characters long.`);
      return;
    }
    submitting.current = true;
    setLoading(true);

    try {
      const result = await postForm(endpoints.resetPassword ?? '/api/auth/reset-password', {
        email,
        token,
        password,
        password_confirmation: passwordConfirmation,
      }, endpoints.csrfToken);
      onSuccess?.(result);
    } catch (error: unknown) {
      onError?.(error instanceof Error ? error.message : 'Password reset failed');
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={(event) => void onSubmit(event)}>
      <Input type="hidden" value={token} onChange={(event) => setToken(event.target.value)} />
      <div className="space-y-1">
        <Label htmlFor={`${idPrefix}-email`}>Email</Label>
        <Input id={`${idPrefix}-email`} type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
      </div>
      <div className="space-y-1">
        <Label htmlFor={idPrefix}>{passwordLabel}</Label>
        <Input id={idPrefix} aria-describedby={passwordHelpText ? helpId : undefined} type="password" autoComplete="new-password" minLength={minPasswordLength} required value={password} onChange={(event) => setPassword(event.target.value)} />
        {passwordHelpText ? <p id={helpId} className="text-xs text-muted-foreground">{passwordHelpText}</p> : null}
      </div>
      <div className="space-y-1">
        <Label htmlFor={`${idPrefix}-confirmation`}>{passwordConfirmationLabel}</Label>
        <Input id={`${idPrefix}-confirmation`} type="password" autoComplete="new-password" minLength={minPasswordLength} required value={passwordConfirmation} onChange={(event) => setPasswordConfirmation(event.target.value)} />
      </div>
      <Button type="submit" className={submitClassName} disabled={loading}>{loading ? 'Resetting...' : 'Reset Password'}</Button>
    </form>
  );
}

export interface ChangePasswordFormProps extends AuthFormProps {
  /** HTTP method for the change request. Defaults to `POST`. */
  method?: AuthFormMethod;
}

export function ChangePasswordForm({ endpoints = {}, components, onSuccess, onError, method = 'POST' }: ChangePasswordFormProps) {
  const { Button, Input, Label } = resolveAuthComponents(components);
  const [currentPassword, setCurrentPassword] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [passwordConfirmation, setPasswordConfirmation] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const submitting = React.useRef(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting.current) return;

    if (password !== passwordConfirmation) {
      onError?.('New passwords do not match.');
      return;
    }

    submitting.current = true;
    setLoading(true);

    try {
      const result = await postForm(endpoints.changePassword ?? '/api/change-password', {
        current_password: currentPassword,
        password,
        password_confirmation: passwordConfirmation,
      }, endpoints.csrfToken, method);
      setCurrentPassword('');
      setPassword('');
      setPasswordConfirmation('');
      onSuccess?.(result);
    } catch (error: unknown) {
      onError?.(error instanceof Error ? error.message : 'Password change failed');
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={(event) => void onSubmit(event)}>
      <div className="space-y-1">
        <Label htmlFor="current-password">Current Password</Label>
        <Input id="current-password" type="password" autoComplete="current-password" required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
      </div>
      <div className="space-y-1">
        <Label htmlFor="new-password">New Password</Label>
        <Input id="new-password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
      </div>
      <div className="space-y-1">
        <Label htmlFor="confirm-password">Confirm New Password</Label>
        <Input id="confirm-password" type="password" autoComplete="new-password" minLength={8} required value={passwordConfirmation} onChange={(event) => setPasswordConfirmation(event.target.value)} />
      </div>
      <Button type="submit" disabled={loading}>{loading ? 'Changing...' : 'Change Password'}</Button>
    </form>
  );
}

export function TwoFactorForm({
  endpoints = {},
  components,
  attemptToken,
  appEnv,
  testCodeHint,
  header,
  hideResend = false,
  hideReportSuspicious = false,
  reportSuspiciousLabel = 'This was not me',
  reportedMessage = 'This login attempt has been reported.',
  rateLimitMessage = null,
  onSubmitStart,
  onSuccess,
  onError,
  onReportSuspicious,
  title = 'Verify Your Login',
  ...copy
}: TwoFactorFormProps) {
  const { Button } = resolveAuthComponents(components);
  const [currentAttemptToken, setCurrentAttemptToken] = React.useState(attemptToken);
  const reporting = React.useRef(false);
  const [reportPending, setReportPending] = React.useState(false);

  React.useEffect(() => setCurrentAttemptToken(attemptToken), [attemptToken]);

  const hint = testCodeHint !== undefined
    ? testCodeHint
    : appEnv && appEnv !== 'production' ? 'Dev mode: use 999999 to bypass 2FA.' : null;

  async function reportSuspicious({ setMessage }: EmailCodeFormActions) {
    if (reporting.current) return;
    reporting.current = true;
    setReportPending(true);
    const url = endpoints.twoFactorReport?.(currentAttemptToken) ?? `/api/auth/two-factor/report/${encodeURIComponent(currentAttemptToken)}`;
    try {
      const result = await postForm(url, {}, endpoints.csrfToken);
      setMessage(typeof result.message === 'string' && result.message !== '' ? result.message : reportedMessage);
      onReportSuspicious?.(result);
    } catch (error: unknown) {
      onError?.(errorMessage(error, 'Could not report the login attempt', rateLimitMessage));
    } finally {
      reporting.current = false;
      setReportPending(false);
    }
  }

  return (
    <EmailCodeForm
      {...copy}
      title={title}
      components={components}
      idPrefix="two-factor"
      csrfToken={endpoints.csrfToken}
      submitUrl={endpoints.twoFactorVerify ?? '/api/auth/two-factor/verify'}
      buildSubmitBody={(code) => ({ attempt_token: currentAttemptToken, code })}
      resendUrl={endpoints.twoFactorResend ?? '/api/auth/two-factor/resend'}
      buildResendBody={() => ({ attempt_token: currentAttemptToken })}
      onResend={(result) => {
        if (typeof result.attempt_token === 'string') setCurrentAttemptToken(result.attempt_token);
      }}
      header={header}
      hideResend={hideResend}
      testCodeHint={hint}
      rateLimitMessage={rateLimitMessage}
      onSubmitStart={onSubmitStart}
      onSuccess={onSuccess}
      onError={onError}
      actions={hideReportSuspicious ? undefined : (actions) => (
        <Button type="button" variant="link" size="sm" className="h-auto px-0 text-sm" disabled={reportPending} onClick={() => void reportSuspicious(actions)}>
          {reportSuspiciousLabel}
        </Button>
      )}
    />
  );
}
