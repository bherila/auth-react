import * as React from "react";
export interface AuthEndpointConfig {
  csrfToken?: string;
  login?: string;
  signup?: string;
  forgotPassword?: string;
  resetPassword?: string;
  changePassword?: string;
  twoFactorVerify?: string;
  twoFactorResend?: string;
  twoFactorReport?: (token: string) => string;
  passkeyList?: string;
  passkeyRegisterOptions?: string;
  passkeyRegister?: string;
  passkeyDelete?: (id: number | string) => string;
  passkeyAuthOptions?: string;
  passkeyAuth?: string;
  confirmPassword?: string;
  passkeyConfirmOptions?: string;
  passkeyConfirm?: string;
}
export type AuthValidationErrors = Record<string, string[]>;
export type AuthSignupValues = Record<string, string | boolean>;
export interface AuthSignupField {
  name: string;
  label: React.ReactNode;
  type?: React.HTMLInputTypeAttribute;
  placeholder?: string;
  required?: boolean;
  autoComplete?: string;
  initialValue?: string | boolean;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  helpText?: React.ReactNode;
  className?: string;
  containerClassName?: string;
  hiddenWhen?: (values: AuthSignupValues) => boolean;
}
export interface Passkey {
  id: number;
  name: string;
  aaguid: string | null;
  created_at: string;
  updated_at: string;
}
export interface AuthJsonResponse {
  success?: boolean;
  message?: string;
  error?: string;
  redirect?: string;
  requires_2fa?: boolean;
  attempt_token?: string;
  [key: string]: unknown;
}
/** HTTP methods the JSON auth forms may send. */
export type AuthFormMethod = 'POST' | 'PUT' | 'PATCH';
export type AuthButtonVariant = 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link';
export type AuthButtonSize = 'default' | 'sm' | 'lg' | 'icon' | 'icon-sm' | 'icon-lg';
export type AuthButtonComponentProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: AuthButtonVariant;
  size?: AuthButtonSize;
};
export type AuthInputComponentProps = React.InputHTMLAttributes<HTMLInputElement>;
export type AuthLabelComponentProps = React.LabelHTMLAttributes<HTMLLabelElement>;
export type AuthContainerComponentProps = React.HTMLAttributes<HTMLDivElement>;
export type AuthTextareaComponentProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>;
/** A controlled checkbox: the app's own, e.g. a design-system `Checkbox` with `onCheckedChange`. */
export interface AuthCheckboxComponentProps {
  id: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** The id of a note about this choice. Pass it to the element with the checkbox role. */
  'aria-describedby'?: string;
}
/** A small inline label, e.g. a design-system `Badge`. */
export type AuthBadgeComponentProps = React.HTMLAttributes<HTMLSpanElement>;
export interface AuthRadioGroupOption {
  value: string;
  label: React.ReactNode;
}
/** A controlled set of radio options, rendered however the app renders radio groups. */
export interface AuthRadioGroupComponentProps {
  name: string;
  value: string;
  onValueChange: (value: string) => void;
  options: AuthRadioGroupOption[];
}
export interface AuthComponentSet {
  Button: React.ComponentType<AuthButtonComponentProps>;
  Card: React.ComponentType<AuthContainerComponentProps>;
  CardContent: React.ComponentType<AuthContainerComponentProps>;
  CardDescription: React.ComponentType<AuthContainerComponentProps>;
  CardHeader: React.ComponentType<AuthContainerComponentProps>;
  CardTitle: React.ComponentType<AuthContainerComponentProps>;
  Input: React.ComponentType<AuthInputComponentProps>;
  Label: React.ComponentType<AuthLabelComponentProps>;
  /** Optional; native elements are rendered when omitted. */
  Textarea?: React.ComponentType<AuthTextareaComponentProps>;
  Checkbox?: React.ComponentType<AuthCheckboxComponentProps>;
  RadioGroup?: React.ComponentType<AuthRadioGroupComponentProps>;
  /** Optional: the "Sensitive" badge in the scope picker. A `<span>` is rendered when omitted. */
  Badge?: React.ComponentType<AuthBadgeComponentProps>;
  /** Optional: the warning shown for a sensitive scope group. A styled `<p>` is rendered when omitted. */
  Alert?: React.ComponentType<AuthContainerComponentProps>;
}
export type AuthComponents = AuthComponentSet;
export type AuthComponentOverrides = Partial<AuthComponentSet>;
export type AuthButtonComponent = AuthComponentSet['Button'];
export type AuthComponentSuperset = AuthComponentSet & Record<string, React.ComponentType<any>>;
export type AuthComponentInput = AuthComponentSet | AuthComponentSuperset;
export type AuthButtonComponentInput = Pick<AuthComponentSet, 'Button'> & Record<string, React.ComponentType<any>>;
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
export declare function EmailCodeForm({ components, submitUrl, buildSubmitBody, method, resendUrl, buildResendBody, csrfToken, codeLength, idPrefix, header, unwrapped, hideResend, testCodeHint, actions, rateLimitMessage, onSubmitStart, onSuccess, onError, onResend, title, description, codeLabel, submitLabel, submittingLabel, resendLabel, resendingLabel, resentMessage }: EmailCodeFormProps): React.JSX.Element;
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
  onTwoFactorRequired?: (result: AuthJsonResponse & {
    attempt_token?: string;
  }) => void;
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
export declare function LoginForm({ endpoints, components, onSuccess, onError, initialEmail, onEmailChange, rememberMeCheckbox: RememberMeCheckbox, rememberMeLabel, rememberMeDataTest, onSubmitStart, onTwoFactorRequired, onPasskeySuccess, unwrapped, passkeySeparator, enablePasskeys, enablePasskeyAutofill }: LoginFormProps): React.JSX.Element;
export declare function SignupForm({ endpoints, components, onSuccess, onError, fields, initialValues, errors, submitMode, title, description, submitLabel, submittingLabel }: SignupFormProps): React.JSX.Element;
export declare function PasswordResetRequestForm({ endpoints, components, onSuccess, onError, onSubmitStart, submitClassName, onRedirect, rateLimitMessage }: PasswordResetRequestFormProps): React.JSX.Element;
export declare function ResetPasswordForm({ endpoints, components, onSuccess, onError, onSubmitStart, submitClassName, token: initialToken, email: initialEmail, idPrefix, minPasswordLength, validatePasswordConfirmation, passwordLabel, passwordConfirmationLabel, passwordHelpText }: ResetPasswordFormProps): React.JSX.Element;
export interface ChangePasswordFormProps extends AuthFormProps {
  /** HTTP method for the change request. Defaults to `POST`. */
  method?: AuthFormMethod;
}
export declare function ChangePasswordForm({ endpoints, components, onSuccess, onError, method }: ChangePasswordFormProps): React.JSX.Element;
export declare function TwoFactorForm({ endpoints, components, attemptToken, appEnv, testCodeHint, header, hideResend, hideReportSuspicious, reportSuspiciousLabel, reportedMessage, rateLimitMessage, onSubmitStart, onSuccess, onError, onReportSuspicious, title, ...copy }: TwoFactorFormProps): React.JSX.Element;
interface PasskeyLoginButtonProps {
  endpoints?: AuthEndpointConfig;
  components: AuthButtonComponentInput;
  className?: string;
  disabled?: boolean;
  remember?: boolean | (() => boolean);
  onSuccess?: (redirectUrl: string, result: AuthJsonResponse) => void;
  onError?: (message: string) => void;
}
export declare function PasskeyLoginButton({ endpoints, components, className, disabled, remember, onSuccess, onError }: PasskeyLoginButtonProps): React.JSX.Element | null;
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
export declare function PasskeySection({ endpoints, components, onSuccess, onError, signInAgain, disabled }: PasskeySectionProps): React.JSX.Element;
/**
 * The sibling applications an identity provider reports for the signed-in person.
 *
 * Every relying party receives this list the same way — server-side, injected per request
 * from the session rather than compiled into a bundle — but each one carries it into the
 * page differently: a `#app-initial-data` script tag, an Inertia shared prop, a Blade loop.
 * What they cannot afford to do differently is decide which entries are safe to render, so
 * that decision lives here and the transport stays the application's business.
 */
export interface RelyingApplication {
  key: string;
  name: string;
  url: string;
}
/**
 * Reduce a URL from the wire to one that is safe to put in an `href`, or reject it.
 *
 * These arrive as text in the page and end up as a link the browser will follow, so the
 * scheme is what matters: `javascript:` and `data:` both pass a server-side URL validity
 * check but execute rather than navigate. Parsing and allowing only http(s) is stronger
 * than matching a prefix — it normalises away the leading control characters, mixed case,
 * and escapes that a hand-rolled test can be walked past — and it returns the *parsed*
 * form, so what gets rendered is exactly what was validated.
 *
 * Absolute URLs only, deliberately. These point at other origins; a relative one means the
 * provider told us something unexpected, and guessing a base for it would be inventing a
 * destination rather than validating one.
 */
export declare function safeApplicationHref(url: string): string | null;
/**
 * Validate whatever the page handed over into a list that is safe to render.
 *
 * Unrecognised entries are dropped rather than throwing. This is navigation chrome: one
 * malformed entry, or a provider that has grown a field, must not be able to take down the
 * page it appears on. Anything that is not a well-formed list degrades to an empty menu.
 */
export declare function relyingApplicationsFrom(value: unknown): RelyingApplication[];
export declare function getCsrfToken(explicitToken?: string): string;
export declare function base64urlToArrayBuffer(b64: string): ArrayBuffer;
export declare function arrayBufferToBase64url(buffer: ArrayBuffer): string;
export declare function isAbortError(error: unknown): boolean;
interface AuthenticateWithPasskeyOptions {
  endpoints?: AuthEndpointConfig;
  mediation?: CredentialMediationRequirement;
  signal?: AbortSignal;
  /** Read after the browser ceremony, immediately before the sign-in request. */
  remember?: boolean | (() => boolean);
}
interface PasskeyAuthenticationResult {
  redirectUrl: string;
  result: AuthJsonResponse;
}
interface RegisterPasskeyOptions {
  endpoints?: AuthEndpointConfig;
  name?: string;
  signal?: AbortSignal;
}
interface PasskeyRegistrationResult {
  result: AuthJsonResponse;
}
export declare function getDefaultPasskeyName(): string;
export declare function isConditionalMediationAvailable(): Promise<boolean>;
export declare function authenticateWithPasskey({ endpoints, mediation, signal, remember }?: AuthenticateWithPasskeyOptions): Promise<PasskeyAuthenticationResult>;
export declare class PasswordConfirmationRequiredError extends Error {
  constructor();
}
/**
 * The identity provider's shared refusal: HTTP 403 with `{"error":"fresh_sign_in_required"}`.
 * `message` stays the server's `error` code, as for any other refusal; the server's
 * human-readable `message` and `purpose` are kept in `serverMessage` and `purpose`.
 */
export declare class FreshSignInRequiredError extends Error {
  readonly serverMessage: string | null;
  readonly purpose: string | null;
  constructor(serverMessage?: string | null, purpose?: string | null);
}
export declare function confirmPasswordForPasskey({ password, endpoints, signal }: {
  password: string;
  endpoints?: AuthEndpointConfig;
  signal?: AbortSignal;
}): Promise<void>;
export declare function confirmPasskey({ endpoints, signal }?: {
  endpoints?: AuthEndpointConfig;
  signal?: AbortSignal;
}): Promise<void>;
export declare function registerPasskey({ endpoints, name, signal }?: RegisterPasskeyOptions): Promise<PasskeyRegistrationResult>;
/**
 * Pure selection logic for the scope picker. Implications are a picker-only
 * cascade: the credential still stores exactly the ids that end up selected,
 * and the server never infers one scope from another.
 */
/** scope id => scope ids it needs, e.g. `{ 'billing:write': ['billing:read'] }`. */
export type ScopeImplications = Record<string, string[]>;
/** Transitive closure of `implications`, with self-references and cycles dropped. */
export declare function closeImplications(implications: ScopeImplications): ScopeImplications;
/** Keeps only entries whose key and every requirement are offered; drops entries left empty. */
export declare function restrictImplications(implications: ScopeImplications | undefined, offered: Set<string>): ScopeImplications;
/** Orders `ids` by `catalog`, removing duplicates and ids not in it. */
export declare function inCatalogOrder(ids: Iterable<string>, catalog: string[]): string[];
/** Ticking: adds the ids and everything they need. */
export declare function withScopes(selected: string[], ids: string[], closed: ScopeImplications): Set<string>;
/** Unticking: removes the ids and every selected scope that needs one of them. */
export declare function withoutScopes(selected: string[], ids: string[], closed: ScopeImplications): Set<string>;
/** Selected scopes that need `id`, in catalog order: why `id` is ticked beyond the person's own choice. */
export declare function neededBy(id: string, selected: string[], closed: ScopeImplications): string[];
export declare function sameSelection(a: string[], b: string[]): boolean;
/** A named set of related scopes (`scopes` are ids from the sibling scope list). */
export interface ApiCredentialScopeGroup {
  id: string;
  label: string;
  description: string | null;
  /** A sensitive group is one parent checkbox, with its scopes behind a disclosure. */
  sensitive: boolean;
  scopes: string[];
}
/** A one-click selection: choosing it replaces the selection with exactly `scopes`. */
export interface ApiCredentialScopePreset {
  id: string;
  label: string;
  description: string;
  scopes: string[];
}
export interface ScopePickerProps {
  idPrefix: string;
  scopes: ApiCredentialScope[];
  /** Absent or empty: a flat list, as before groups existed. */
  groups?: ApiCredentialScopeGroup[];
  presets?: ApiCredentialScopePreset[];
  implications?: ScopeImplications;
  selected: string[];
  onChange: (next: string[]) => void;
  components: AuthComponentInput;
}
export declare function ScopePicker({ idPrefix, scopes, groups, presets, implications, selected, onChange, components }: ScopePickerProps): React.JSX.Element;
export interface ApiCredentialScope {
  id: string;
  description: string;
}
export interface ApiCredentialToken {
  id: string;
  name: string;
  scopes: string[];
  created_at: string | null;
  expires_at: string | null;
  revoke_href: string;
  /** True for a token that carries an MCP connection scope. */
  connection?: boolean;
}
export interface ApiCredentialApp {
  id: string;
  name: string;
  confidential: boolean;
  redirect_uris: string[];
  scopes: string[];
  created_at: string | null;
  delete_href: string;
}
/** The server's index response (`data`): every URL is finished; this component assembles none. */
export interface ApiCredentialIndex {
  scopes: ApiCredentialScope[];
  token_lifetimes: string[];
  /** Null while issuing is unavailable (the OAuth server is switched off). Revocation stays available. */
  issue_token_href: string | null;
  register_app_href: string | null;
  tokens: ApiCredentialToken[];
  apps: ApiCredentialApp[];
  /**
   * Grouped picker data, all optional and presentation only: the credential still
   * stores explicit scope ids. `scope_*` serves the OAuth-app form and, unless the
   * matching `token_*` key is present, the token form. Without groups the picker is a flat list.
   */
  scope_groups?: ApiCredentialScopeGroup[];
  scope_presets?: ApiCredentialScopePreset[];
  /** scope id => scope ids it needs: ticking a scope ticks them, unticking one unticks what needs it. */
  scope_implications?: ScopeImplications;
  /** A narrower scope list for personal tokens, when the server offers one. */
  token_scopes?: ApiCredentialScope[];
  token_scope_groups?: ApiCredentialScopeGroup[];
  token_scope_presets?: ApiCredentialScopePreset[];
  token_scope_implications?: ScopeImplications;
  /** Offered to personal tokens only: MCP connection scopes, listed after the token scopes. */
  token_connection_scopes?: ApiCredentialScope[];
  /** The lifetimes a token carrying a connection scope may have; replaces `token_lifetimes` for it. */
  connection_token_lifetimes?: string[];
}
export type IssuedApiCredential = {
  kind: 'token';
  name: string;
  token: string;
  expires_at?: string;
} | {
  kind: 'app';
  name: string;
  client_id: string;
  client_secret: string | null;
};
export interface ApiCredentialEndpointLink {
  label: string;
  url: string;
}
/**
 * The outcome of one credential request: on success the parsed JSON body
 * (the component reads its `data` when present), on failure the message to show.
 */
export type ApiCredentialRequestResult = {
  ok: true;
  status: number;
  payload: unknown;
} | {
  ok: false;
  status: number;
  message: string;
};
/**
 * Performs one credential request in place of the built-in `fetch`, so an app
 * can route it through its own client (session-expiry redirect, CSRF, retries).
 */
export type ApiCredentialRequest = (method: 'GET' | 'POST' | 'DELETE', url: string, body?: object) => Promise<ApiCredentialRequestResult>;
export interface ApiCredentialsSectionProps {
  /** The credential service's index URL (GET). */
  indexUrl: string;
  components: AuthComponentInput;
  /** Values a connector needs: the OpenAPI document, API base, OAuth authorize/token URLs, MCP URL. */
  links?: ApiCredentialEndpointLink[];
  csrfToken?: string;
  /** Replaces the built-in `fetch` for every credential request; `csrfToken` is then the app's to send. */
  request?: ApiCredentialRequest;
  onSuccess?: (message: string) => void;
  onError?: (field: string, message: string) => void;
  /**
   * `stacked` (default) puts the token and OAuth-app sections one under the other.
   * `columns` lays them side by side when the container is wide enough (about 960px);
   * narrower containers stack them.
   */
  layout?: 'stacked' | 'columns';
  /** The level of the "API tokens" and "OAuth apps" headings, to fit the page's outline. Defaults to 3. */
  headingLevel?: 2 | 3 | 4 | 5 | 6;
}
/**
 * A person's credentials for apps that use the API: personal API tokens (for
 * connectors that ask for a key) and OAuth apps (for connectors that run the
 * authorization-code flow).
 *
 * Each secret arrives once, in the response that created it, and lives only
 * in this component's memory; afterwards only the lists are reloaded, so it is
 * never part of page props or browser history.
 */
export declare function ApiCredentialsSection({ indexUrl, components, links, csrfToken, request, onSuccess, onError, layout, headingLevel }: ApiCredentialsSectionProps): React.JSX.Element;
/** PT4H → "4 hours", P30D → "30 days", P1Y → "1 year". Unknown shapes are shown as given. */
export declare function describeDuration(spec: string): string;
/**
 * Conditions that commonly break sign-in links and flows.
 *
 * - `automated`: an automated or headless browser, as used by email security scanners and
 *   link previews that open a link before the person does.
 * - `framed`: the page is inside a frame, e.g. an email client's preview pane.
 * - `in-app-browser`: an embedded webview inside another app, which keeps its own cookies
 *   and often cannot complete passkey or redirect-based sign-in.
 * - `cookies-disabled`: cookies cannot be set or read, so no session can be kept.
 * - `storage-unavailable`: site storage is blocked (a restricted or read-only context).
 */
export type AuthBrowserIssueKind = 'automated' | 'framed' | 'in-app-browser' | 'cookies-disabled' | 'storage-unavailable';
export interface AuthBrowserIssue {
  kind: AuthBrowserIssueKind;
  /** For `in-app-browser`: the host app, when recognised from the user agent. */
  app?: string;
}
/** What detection reads. Every field is optional; a missing one is treated as "no problem". */
export interface AuthBrowserEnvironment {
  userAgent?: string;
  /** `navigator.webdriver`. */
  webdriver?: boolean;
  /** The page is not the top-level browsing context. */
  framed?: boolean;
  /** `navigator.cookieEnabled`. */
  cookieEnabled?: boolean;
  /** A short-lived test cookie could be written and read back. */
  cookiesWritable?: boolean;
  /** `localStorage` could be written. */
  storageAvailable?: boolean;
  /** Running as an installed home-screen web app, whose iOS user agent also lacks a "Safari/" token. */
  standalone?: boolean;
}
/** Read the current browser's environment. Returns `{}` during server rendering. */
export declare function readAuthBrowserEnvironment(): AuthBrowserEnvironment;
/** Name the conditions in `environment` that are likely to break sign-in, most fundamental first. */
export declare function detectAuthBrowserIssues(environment?: AuthBrowserEnvironment): AuthBrowserIssue[];
export interface AuthBrowserHelpCopy {
  title?: React.ReactNode;
  body?: React.ReactNode;
}
/** Only `Button` is required; an `Alert` is used when given, otherwise a `<div role="status">`. */
export type AuthBrowserHelpComponents = Pick<AuthComponentSet, 'Button'> & Partial<Pick<AuthComponentSet, 'Alert'>>;
export interface AuthBrowserHelpProps {
  components: AuthBrowserHelpComponents;
  /** Show these instead of detecting, e.g. from a server-side user-agent check. */
  issues?: AuthBrowserIssue[];
  /** Detect from this environment instead of the live browser. */
  environment?: AuthBrowserEnvironment;
  /** Kinds never to show. */
  ignore?: AuthBrowserIssueKind[];
  /** Replace the title and/or body for a kind. */
  messages?: Partial<Record<AuthBrowserIssueKind, AuthBrowserHelpCopy>>;
  /** The address offered by "Copy link" and "Open in a new tab". Defaults to the current page. */
  url?: string;
  className?: string;
  /** Called once detection has run (also with an empty list), e.g. to hold back an auto-submit. */
  onDetect?: (issues: AuthBrowserIssue[]) => void;
}
/**
 * Guidance for browsers and contexts that commonly break sign-in links and flows.
 *
 * Detection runs after mount, so server rendering and the first client render show
 * nothing and hydrate identically. Nothing renders when no issue applies.
 */
export declare function AuthBrowserHelp({ components, issues: givenIssues, environment, ignore, messages, url, className, onDetect }: AuthBrowserHelpProps): React.JSX.Element | null;
/** Events auth-laravel's audit logger records (`BWH\Auth\Models\AuthAuditLog::EVENT_*`). */
export type AuthAuditEvent = 'login_succeeded' | 'login_failed' | 'login_blocked' | 'logged_out' | 'two_factor_challenge_created' | 'two_factor_succeeded' | 'two_factor_failed' | 'two_factor_reported_suspicious' | 'passkey_registered' | 'passkey_deleted' | 'passkey_login_succeeded' | 'passkey_login_failed' | 'password_reset_requested' | 'password_reset_completed' | 'password_changed';
/** One row of `GET /api/auth/audit-log`: an `auth_audit_log` record as the server serialises it. */
export interface AuthAuditLogEntry {
  id: number;
  user_id: number | null;
  acting_user_id: number | null;
  email: string | null;
  /** A known `AuthAuditEvent`, or an event an application records itself. */
  event: AuthAuditEvent | (string & {});
  /** `password`, `passkey`, `two_factor`, another method an application records, or `null`. */
  auth_method: string | null;
  succeeded: boolean;
  reason: string | null;
  /** Text form (IPv4 or IPv6); the server stores it as binary and converts it back. */
  ip_address: string | null;
  user_agent: string | null;
  session_id: string | null;
  is_suspicious: boolean;
  metadata: Record<string, unknown> | null;
  /** ISO-8601 timestamps. */
  created_at: string | null;
  updated_at: string | null;
  /** Not sent by auth-laravel; shown when an application adds a location to each row. */
  location?: string | null;
}
/** The Laravel length-aware paginator body the endpoint returns. */
export interface AuthAuditLogPage {
  current_page: number;
  data: AuthAuditLogEntry[];
  last_page: number;
  per_page: number;
  total: number;
  from: number | null;
  to: number | null;
  next_page_url: string | null;
  prev_page_url: string | null;
}
/** The events `SignInHistory` shows by default: sign-in attempts and their second factor. */
export declare const SIGN_IN_AUDIT_EVENTS: readonly AuthAuditEvent[];
/**
 * Validate an audit-log response into a page that is safe to render, or `null` if it is not one.
 * Malformed rows are dropped rather than failing the whole page.
 */
export declare function parseAuthAuditLogPage(payload: unknown): AuthAuditLogPage | null;
/**
 * Performs one GET in place of the built-in `fetch`, e.g. through the app's own HTTP client.
 * Resolve with the parsed paginator body as `payload`, or with `{ ok: false, status, message }`.
 */
export type SignInHistoryRequest = (url: string) => Promise<ApiCredentialRequestResult>;
/** Only `Button` is required. `Alert` (errors) and `Badge` (result and flag labels) fall back to native elements. */
export type SignInHistoryComponents = Pick<AuthComponentSet, 'Button'> & Partial<Pick<AuthComponentSet, 'Alert' | 'Badge'>>;
export interface SignInHistoryProps {
  components: SignInHistoryComponents;
  /** The audit-log endpoint. Defaults to auth-laravel's `/api/auth/audit-log`. */
  url?: string;
  /** Rows per request, 1 to 100 (the server's limit). Defaults to 20. */
  perPage?: number;
  /** Events to show. Defaults to `SIGN_IN_AUDIT_EVENTS`; `'all'` shows every recorded event. */
  events?: readonly string[] | 'all';
  /** Replaces the built-in `fetch`. */
  request?: SignInHistoryRequest;
  /** Formats `created_at`. Defaults to the browser's locale date and time. */
  formatTime?: (iso: string) => string;
  eventLabels?: Partial<Record<string, React.ReactNode>>;
  methodLabels?: Partial<Record<string, React.ReactNode>>;
  emptyMessage?: React.ReactNode;
  /** Accessible name for the table. */
  label?: string;
  className?: string;
  onError?: (message: string) => void;
}
/**
 * The signed-in person's recent sign-in activity, read from auth-laravel's audit-log
 * endpoint (`GET /api/auth/audit-log`, enabled by `bherila-auth.audit.routes_enabled`,
 * session-authenticated). Newest first, with "Load more" for older pages.
 */
export declare function SignInHistory({ components, url, perPage, events, request, formatTime, eventLabels, methodLabels, emptyMessage, label, className, onError }: SignInHistoryProps): React.JSX.Element;
/**
 * A provider-issued "view as" the page runs under: what auth-laravel's
 * `ImpersonationContext::banner($request)` returns, shared with the page by the application.
 */
export interface ViewAsContext {
  /** Who is really viewing: the provider administrator. */
  actor_name: string;
  /**
   * The person viewed as (the signed-in account's name), or `null` when it has none. Sent by
   * auth-laravel since its `user_name` addition; absent from older payloads.
   */
  user_name?: string | null;
  /** Why, as the administrator gave it to the provider. May be empty. */
  reason: string;
  /** The deadline, an RFC 3339 instant (`2026-12-05T12:15:00Z`). */
  expires_at: string;
  /**
   * Whether writes are refused while viewing as (auth-laravel's `impersonation.read_only`). Sent by
   * auth-laravel since its `read_only` addition; absent from older payloads, when the banner says
   * nothing about it.
   */
  read_only?: boolean;
  /** Where "Stop viewing as" submits: the application's sign-out route. */
  sign_out_url: string;
  /** `POST` unless the server says otherwise; anything else is sent as Laravel's `_method`. */
  sign_out_method?: string;
}
/**
 * Validate a server-sent view-as payload, or `null` when it is absent or not one. Use it on the
 * value the application shares with the page (Inertia props, a JSON script tag) before rendering.
 */
export declare function viewAsContextFrom(value: unknown): ViewAsContext | null;
export interface ViewAsBannerCopy {
  /** The banner's accessible name. */
  label: string;
  /** The heading, given the person viewed as when `personName` is set. */
  title: (personName: string | undefined) => string;
  /** Who is viewing. */
  viewedBy: (actorName: string) => string;
  /** The reason line; not shown for an empty reason. */
  reason: (reason: string) => string;
  /** Shown when the payload says writes are refused (`read_only`). */
  readOnly?: string;
  /** The countdown and the deadline in the viewer's time, e.g. "Ends in 4:59 · 1:15 PM". */
  endsIn: (remaining: string, at?: string) => string;
  /** Announced once to screen readers when the last two minutes begin. */
  endingSoon?: string;
  /** Shown, and announced once, when the deadline has passed. */
  ended: string;
  stopLabel: string;
  stoppingLabel: string;
}
export type ViewAsBannerComponents = Pick<AuthComponentSet, 'Button'>;
export interface ViewAsBannerProps {
  components: ViewAsBannerComponents;
  /** The view-as payload; nothing renders when it is `null` or `undefined`. */
  viewAs: ViewAsContext | null | undefined;
  /**
   * The person viewed as (the signed-in account), for the heading. Defaults to the payload's
   * `user_name`; pass it to override.
   */
  personName?: string;
  /** The CSRF token; read from `<meta name="csrf-token">` after mount when omitted. */
  csrfToken?: string;
  copy?: Partial<ViewAsBannerCopy>;
  className?: string;
  /** Called once when the deadline passes while the page is open. */
  onExpire?: () => void;
  /** The clock, in milliseconds since the epoch. Defaults to `Date.now`. */
  now?: () => number;
  /** The deadline in the viewer's time, for the countdown. Defaults to the browser's short time. */
  formatTime?: (deadline: Date) => string;
}
/** `m:ss`, or `h:mm:ss` from an hour up. */
export declare function formatViewAsRemaining(milliseconds: number): string;
/**
 * The banner a page shows while a provider administrator views it as someone else: who is
 * viewing, why, whether it is read-only, a live countdown to the deadline, and **Stop viewing as**.
 *
 * In the last two minutes, and once the deadline has passed, the region carries
 * `data-ending-soon` for the application to style (red, for instance); the start of that stretch
 * is announced once to screen readers.
 *
 * "Stop viewing as" submits an ordinary form (not `fetch`) to `sign_out_url` with the CSRF token,
 * because the sign-out answers with a redirect to the identity provider that the browser must
 * follow. The countdown starts after mount, so server rendering and the first client render match.
 */
export declare function ViewAsBanner({ components, viewAs, personName, csrfToken, copy, className, onExpire, now, formatTime }: ViewAsBannerProps): React.JSX.Element | null;
export interface AppSwitcherConfig {
  /** Trusted deployment setting, including the mount path for an embedded provider. */
  providerUrl: string;
  /** Optional sign-in snapshot, in provider display order. */
  applications?: unknown;
  /** Local artwork by normalized launch URL. The registry key also determines the fallback tint. */
  artwork?: Record<string, {
    key: string;
    src?: string;
  }>;
  launcherPath?: string;
  accountPath?: string;
}
export interface AppSwitcherProps {
  /** Pass null for guests and while viewing as someone else. */
  config: AppSwitcherConfig | null | undefined;
  components: AuthButtonComponentInput;
  currentAppKey?: string;
  align?: 'start' | 'end';
  className?: string;
  /** Override the configured artwork and fallback glyph. */
  renderIcon?: (application: RelyingApplication) => React.ReactNode;
  copy?: Partial<{
    trigger: string;
    title: string;
    all: string;
    account: string;
  }>;
}
/** A disclosure of ordinary links. Navigation lets each destination handle its own sign-in. */
export declare function AppSwitcher({ config, ...props }: AppSwitcherProps): React.JSX.Element | null;
/**
 * Pure selection model for a multi-select list, following the platform file-manager convention:
 * a plain click or arrow key replaces the selection, Cmd/Ctrl toggles one item, and Shift selects
 * the range from the anchor. The hook in `use-list-selection` adds the DOM wiring.
 */
export interface ListSelectionState {
  /** Selected keys. Order carries no meaning: read them in list order through `orderedSelection`. */
  selected: ReadonlySet<string>;
  /** Where a Shift range starts: the last item clicked or toggled without Shift. */
  anchor: string | null;
  /** The item that holds the roving tab stop. */
  focused: string | null;
}
export interface ListSelectionModifiers {
  /** Shift: select the range from the anchor. */
  shift?: boolean;
  /** Cmd on macOS, Ctrl elsewhere: toggle one item, or add a range to the selection. */
  toggle?: boolean;
}
export type ListSelectionAction = ({
  type: 'click';
  key: string;
} & ListSelectionModifiers) | ({
  type: 'move';
  key: string;
} & ListSelectionModifiers) | ({
  type: 'space';
  key: string;
} & ListSelectionModifiers) | {
  type: 'selectAll';
} | {
  type: 'clear';
} | {
  type: 'set';
  keys: Iterable<string>;
  focus?: string | null;
} |
/**
 * Drop keys that left the list. With `previous`, the list before the change, a focused item that
 * left passes the focus to its nearest surviving neighbour, the next one first.
 */
{
  type: 'prune';
  previous?: readonly string[];
};
export declare const emptyListSelection: ListSelectionState;
/** The keys between `from` and `to` inclusive, in list order. */
export declare function selectionRange(keys: readonly string[], from: string | null, to: string): string[];
/** The selected keys in list order, dropping any that are no longer listed. */
export declare function orderedSelection(keys: readonly string[], selected: ReadonlySet<string>): string[];
/**
 * Applies one action. `keys` is the list as currently rendered, in display order; an action on a
 * key that is not listed changes nothing.
 */
export declare function listSelectionReducer(state: ListSelectionState, action: ListSelectionAction, keys: readonly string[]): ListSelectionState;
export interface UseListSelectionOptions {
  /** Item keys in display order. Selected keys that leave the list are dropped. */
  keys: readonly string[];
  /** Selection for the first render. */
  defaultSelectedKeys?: Iterable<string>;
  /** Called with the selected keys, in list order, whenever the selection changes. */
  onSelectionChange?: (keys: string[]) => void;
  /** Enter on the focused item. */
  onAction?: (key: string) => void;
  /** Delete or Backspace while items are selected, with those keys in list order. */
  onDelete?: (keys: string[]) => void;
}
type ListProps = React.HTMLAttributes<HTMLElement>;
type OptionProps = React.HTMLAttributes<HTMLElement> & {
  ref: (element: HTMLElement | null) => void;
};
export interface UseListSelectionResult {
  /** Selected keys in list order. */
  selectedKeys: string[];
  /** The item holding the tab stop, if any. */
  focusedKey: string | null;
  isSelected: (key: string) => boolean;
  /** Replace the selection. The focus moves to `focus`, or else to the first selected key. */
  setSelection: (keys: Iterable<string>, focus?: string | null) => void;
  selectAll: () => void;
  clearSelection: () => void;
  dispatch: (action: ListSelectionAction) => void;
  /** Spread on the list element (for example a `ul`). Pass your own handlers to have them merged. */
  getListProps: (props?: ListProps) => ListProps;
  /** Spread on each item. Pass your own handlers to have them merged. */
  getOptionProps: (key: string, props?: React.HTMLAttributes<HTMLElement>) => OptionProps;
}
/**
 * Headless multi-select for a list, with no UI of its own.
 *
 * Mouse: click selects one item, Cmd/Ctrl-click toggles one, Shift-click selects a range from the
 * last item clicked, and Cmd/Ctrl+Shift-click adds that range.
 * Keyboard: arrows move and select, Shift+arrow extends, Cmd/Ctrl+arrow moves the focus only,
 * Space toggles the focused item (Shift+Space selects the range to it), Home/End jump to the ends,
 * Cmd/Ctrl+A selects all, Escape clears, Enter calls `onAction`, Delete/Backspace call `onDelete`.
 * The list is one tab stop (roving tabindex), marked up as an ARIA multi-select listbox.
 */
export declare function useListSelection({ keys, defaultSelectedKeys, onSelectionChange, onAction, onDelete }: UseListSelectionOptions): UseListSelectionResult;
export interface InvitationMember {
  id: string | number;
  parent: string | number | null;
  label: string;
}
/** Build a flat display order. Keep missing parents and malformed cycles visible without recursion. */
export declare function invitationRows<T extends InvitationMember>(members: readonly T[]): {
  member: T;
  depth: number;
  direct: number;
  descendants: number;
}[];
/** Pass only members visible to this viewer. No remote requests or inline styles. */
export declare function InvitationTree<T extends InvitationMember>({ members, details }: {
  members: readonly T[];
  details?: (member: T) => React.ReactNode;
}): React.JSX.Element;
export {};