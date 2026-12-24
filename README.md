# bwh-auth

Shared headless React auth components for BWH applications.

This package owns auth-specific React behavior and browser helpers. It does not import
or bundle a UI kit, Blade page wrappers, or application Vite entrypoints. Consumers must inject their own UI components and mount these components from app-owned pages/entrypoints.

The companion Laravel API package is
[`bherila/auth-laravel`](https://github.com/bherila/auth-laravel).

## Ownership boundary

`bwh-auth` exports React components only. Laravel apps should keep their own Blade files such as `resources/views/auth/login.blade.php` and Vite entrypoints such as `resources/js/auth/login.tsx`; those app files import and mount these shared components.

## Components

- `LoginForm`
- `SignupForm`
- `PasswordResetRequestForm`
- `ResetPasswordForm`
- `ChangePasswordForm`
- `TwoFactorForm`
- `EmailCodeForm`
- `PasskeyLoginButton`
- `PasskeySection`
- `ApiCredentialsSection`
- `AuthBrowserHelp`
- `SignInHistory`
- `ViewAsBanner`
- `AppSwitcher`

Headless helpers: `useListSelection` (multi-select lists), `relyingApplicationsFrom`.

Applications that sign people in through the identity provider
([Auth Manager](https://github.com/bherila/auth-manager), with auth-laravel's relying-party
sign-in) mount none of `LoginForm`, `SignupForm`, `PasswordResetRequestForm`,
`ResetPasswordForm`, `TwoFactorForm`, `ChangePasswordForm` or `PasskeySection`. People sign up,
sign in, reset their password, manage passkeys and redeem invite codes at the provider; the
provider itself mounts `PasskeySection` and uses the passkey helpers. The credential forms stay
for an application that keeps credentials of its own.

## App switcher

Place the grid button at the end of a signed-in header. Inject the application's button
and pass a configuration from the signed-in page or account response. Use `null` for guests
and when viewing as another person.

```tsx
import { AppSwitcher, type AppSwitcherConfig } from 'bwh-auth'
import { Button } from './button'

export function AccountLinks({ switcher }: { switcher: AppSwitcherConfig | null }) {
  return <AppSwitcher components={{ Button }} config={switcher} currentAppKey="notes" />
}
```

The minimum configuration is `{ providerUrl: 'https://identity.example.test' }`.
The panel always links to **All applications** and **Account and security**. It uses
`/applications` and `/settings` under the configured provider base, including any mount
path. Override `launcherPath` or `accountPath` for other routes. With `currentAppKey`, both
links carry `?from=<key>`, so the provider can offer a link back to this application. Use a trusted deployment
setting for the HTTPS base. Loopback HTTP is supported for development.

Pass the provider's sign-in snapshot as `applications` for one-click tiles. Each entry
has a `key`, `name` and absolute `url`. Use only the current user's list from the server.
The full launcher reflects subsequent changes to access. Links navigate normally across
domains. The component needs no provider credentials, iframe or cross-origin fetch.

To match the provider's icons, pass an optional `artwork` map in the configuration.
Index it by the normalized absolute launch URL. Supply the registry key for the
window glyph's tint and a root-relative image path for custom artwork.

```ts
artwork: {
  'https://notes.example.test/start': { key: 'notes', src: '/assets/notes.png' },
}
```

Only include entries for this person's applications. Icons load from the current
site when the panel opens. Missing images fall back to the colored window glyph.
Use `align="start"` for a left-hand trigger, `renderIcon` to override the tile contents,
and `copy` to customize labels. For Tailwind v4, include the package in your
stylesheet scan, adjusting the path relative to that file, e.g.
`@source "../node_modules/bwh-auth/dist/index.js";`.

## Multi-select lists: `useListSelection`

A headless hook for a list where people select several rows, for example to remove them in one
step. It renders nothing: spread its prop getters on your own list and rows.

```tsx
import { useListSelection } from 'bwh-auth';

const selection = useListSelection({
  keys: people.map((person) => person.id),
  onDelete: (ids) => stageRemoval(ids),
});

<ul {...selection.getListProps({ 'aria-label': 'People' })}>
  {people.map((person) => (
    <li key={person.id} {...selection.getOptionProps(person.id)} className="data-[selected]:bg-muted">
      {person.name}
    </li>
  ))}
</ul>
```

It follows the file-manager convention:

| Input | Effect |
| --- | --- |
| Click | Selects only that row |
| Cmd-click (macOS) or Ctrl-click | Adds or removes one row |
| Shift-click | Selects the range from the last row clicked; Cmd/Ctrl+Shift adds the range |
| Up / Down | Moves and selects; with Shift extends the range; with Cmd/Ctrl moves the focus only |
| Space | Adds or removes the focused row; Shift+Space selects the range to it |
| Home / End | Jumps to the first or last row (Shift extends) |
| Cmd/Ctrl+A, Escape | Selects all, clears |
| Enter, Delete/Backspace | Calls `onAction(key)`, `onDelete(selectedKeys)` |

The list is one tab stop (roving `tabIndex`) and is marked up as `role="listbox"` with
`aria-multiselectable`; rows get `role="option"`, `aria-selected` and a `data-selected` attribute
for styling. Clicks and keys on a button, link or field inside a row are left to that control.
Keys that leave `keys` drop out of the selection. `selectedKeys` is always in list order, and
`setSelection`, `selectAll` and `clearSelection` change it from code. The pure
`listSelectionReducer` is exported for lists that keep the state elsewhere.

## Relying-party helpers

`relyingApplicationsFrom(value)` validates the sibling-application list an identity provider
reports into one that is safe to render, and `safeApplicationHref(url)` is the scheme check
behind it. Neither touches the DOM, so an app can feed them a `#app-initial-data` payload, an
Inertia shared prop, or anything else it already has.

```ts
import { relyingApplicationsFrom } from 'bwh-auth';

const applications = relyingApplicationsFrom(initialData.applications);
```

Rendering these entries means putting provider-supplied text into an `href`. `javascript:`
and `data:` URLs pass a server-side URL-validity check but execute rather than navigate, so
the scheme is parsed rather than prefix-matched — a `startsWith` test can be walked past with
leading control characters or unexpected case — and the **parsed** form is returned, so what
is rendered is exactly what was validated. Unrecognised entries are dropped rather than
throwing: this is navigation chrome, and one malformed entry must not take down the page it
appears on.

## Install

Install the published package from npm:

```sh
pnpm add bwh-auth
```

For a deliberately pinned version:

```sh
pnpm add bwh-auth@0.2.0
```

Commit `pnpm-lock.yaml`; consumers do not need a GitHub tarball URL.

When installing locally during package development, a path dependency is still useful:

```sh
pnpm add bwh-auth@file:../auth-react
```

Install peer dependencies in the consuming app:

```sh
pnpm add lucide-react react react-dom
```

React and React DOM are usually already present in Laravel/Vite apps.

## Component Injection

Higher-level components require injected components so each app can use its own
shadcn/Base UI components and Vite can tree-shake cleanly.

```tsx
import { LoginForm, type AuthComponentInput } from "bwh-auth"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export function getShadcnComponents() {
  return {
    Button,
    Card,
    CardContent,
    CardDescription: ({ ...props }) => <div {...props} />,
    CardHeader,
    CardTitle,
    Input,
    Label,
    // Extra keys are allowed so this helper can be shared across features.
    Textarea,
    Dialog,
  } satisfies AuthComponentInput
}

export function LoginPage() {
  return <LoginForm components={getShadcnComponents()} />
}
```

## Custom Signup Fields

`SignupForm` is field-driven so an app that runs its own sign-up can keep app-specific registration concepts, such as invite codes or policy checkboxes, while reusing the shared auth form behavior. An app that signs in through the identity provider sends people to the provider's sign-up page instead, and its invite codes are the provider's.

```tsx
<SignupForm
  components={getShadcnComponents()}
  submitMode="native"
  fields={[
    { name: 'first_name', label: 'First Name', required: true, autoComplete: 'given-name' },
    { name: 'last_name', label: 'Last Name', required: true, autoComplete: 'family-name' },
    { name: 'email', label: 'Email', type: 'email', required: true, autoComplete: 'email' },
    { name: 'password', label: 'Password', type: 'password', required: true, minLength: 8, autoComplete: 'new-password' },
    { name: 'password_confirmation', label: 'Confirm Password', type: 'password', required: true, minLength: 8, autoComplete: 'new-password' },
    { name: 'invite_code', label: 'Invite Code', required: true },
    { name: 'agreement', label: 'I agree to keep this program confidential.', type: 'checkbox', required: true },
  ]}
/>
```

Signup fields can use `hiddenWhen` for flows such as passwordless signup, where the app submits `passwordless=1` and hides password fields:

```tsx
const fields = [
  { name: 'email', label: 'Email', type: 'email', required: true },
  { name: 'passwordless', label: 'Use a passkey instead of a password', type: 'checkbox' },
  { name: 'password', label: 'Password', type: 'password', required: true, hiddenWhen: (values) => Boolean(values.passwordless) },
  { name: 'password_confirmation', label: 'Confirm Password', type: 'password', required: true, hiddenWhen: (values) => Boolean(values.passwordless) },
]
```

For fetch-based signup flows, `onSuccess` receives both the server result and submitted values. That lets apps create the user first, then enroll a passkey through the shared WebAuthn helper:

```tsx
import { SignupForm, registerPasskey } from 'bwh-auth'

<SignupForm
  components={getShadcnComponents()}
  submitMode="fetch"
  fields={fields}
  onSuccess={async (result, values) => {
    if (values.passwordless) {
      await registerPasskey({ endpoints: { csrfToken } })
    }

    window.location.assign(result.redirect || '/')
  }}
/>
```

## Passkey sign-in

`LoginForm` can include an explicit passkey sign-in button and can opt into WebAuthn conditional UI so passkeys appear in the browser autofill menu for the email field. Conditional UI uses `PublicKeyCredential.isConditionalMediationAvailable()`, starts a conditional `navigator.credentials.get()` request, and sets the email input autocomplete to `username webauthn` when supported.

```tsx
<LoginForm
  components={getShadcnComponents()}
  enablePasskeys
  enablePasskeyAutofill
/>
```

Within `LoginForm`, explicit passkey login cancels and waits for conditional autofill before requesting a credential. Password submission and unmount also cancel pending passkey authentication. Autofill pauses after a manual sign-in attempt until the form is remounted. Changing consumer callbacks does not restart autofill.

As of 0.6.2, both passkey paths honor the form's current "Keep me signed in"
choice. Standalone `PasskeyLoginButton` and `authenticateWithPasskey` accept an
optional `remember` boolean or getter. The getter runs after the browser returns
a credential, immediately before posting it, so a long-running autofill request
uses the person's latest choice. Omitted helper options keep the previous
request shape. The server must support the optional `remember` field to issue a
persistent login cookie; older servers continue to authenticate per session.

An HTTP 429 from a passkey sign-in, registration or confirmation request is reported as "Too many
attempts. Please try again in N seconds." from the `Retry-After` header, or without a number when
there is none.

When `PasskeyLoginButton` receives `onError`, the consumer owns error display; without it, the button displays its own error.

Consumers can preserve app-specific login state and design-system checkboxes
without rebuilding the form:

```tsx
<LoginForm
  components={getShadcnComponents()}
  initialEmail={verifiedEmail}
  onEmailChange={setForgotPasswordEmail}
  rememberMeCheckbox={Checkbox}
  rememberMeLabel="Remember me"
  rememberMeDataTest="login-remember-me"
  onSubmitStart={clearLoginMessages}
/>
```

The explicit passkey button and conditional autofill both default to the Laravel package routes:

- `POST /api/passkeys/auth/options`
- `POST /api/passkeys/auth`

## Composing login and password recovery

As of 0.6.3, `LoginForm` accepts `unwrapped` to render its controls without the
built-in card and heading. The consumer can keep its own page shell, notices and
links. `passkeySeparator` supplies optional content before the passkey button;
both props leave the existing layout unchanged when omitted.

`PasswordResetRequestForm` and `ResetPasswordForm` accept `onSubmitStart` to clear
consumer messages and `submitClassName` to style the submit button. Both forms
ignore duplicate submissions and disable that button while a request is pending.

`ResetPasswordForm` keeps server validation authoritative. Consumers may opt into
client confirmation matching and a minimum length:

```tsx
<ResetPasswordForm
  components={getShadcnComponents()}
  token={resetToken}
  email={resetEmail}
  minPasswordLength={8}
  validatePasswordConfirmation
  passwordLabel="New Password"
  passwordConfirmationLabel="Confirm New Password"
  passwordHelpText="Use at least 8 characters"
  idPrefix="account-new-password"
  onError={setError}
/>
```

The policy props are unset by default. Labels retain their existing defaults;
`idPrefix` defaults to `reset-password` and changes the field IDs and associated
labels together, avoiding a collision when the embedding page already uses that
ID. The consumer owns success/error messages, navigation and any generic
reset-request acknowledgement needed to protect account privacy. Endpoint and
CSRF overrides remain available through `endpoints`.

## Password Change

`ChangePasswordForm` is intended for authenticated settings pages or dialogs. The consuming app owns the wrapper and backend endpoint; the form posts to `/api/change-password` by default and accepts `endpoints.changePassword` for apps that use a different route. `method` (`'POST'`, `'PUT'` or `'PATCH'`, default `'POST'`) matches
an app route that expects another verb. Duplicate submissions are ignored while a request is pending.

```tsx
<ChangePasswordForm
  components={getShadcnComponents()}
  endpoints={{ csrfToken }}
  onSuccess={() => setMessage('Password changed successfully.')}
  onError={setError}
/>
```

## Password reset redirects and throttling

When the forgot-password response carries a `redirect` URL — for example an application whose
account recovery happens at an identity provider — `PasswordResetRequestForm` calls `onSuccess` and
then goes there with `window.location.assign`. Pass `onRedirect(url, result)` to navigate yourself
instead. Only http(s) URLs, or URLs relative to the page, are followed or passed to `onRedirect`;
anything else (`javascript:`, `data:`) is ignored. Servers that send no `redirect` behave as before.

An HTTP 429 is reported through `onError` as "Too many attempts. Please try again in N seconds."
using the `Retry-After` header (seconds or an HTTP date), or without a number when there is none.
`rateLimitMessage={(seconds) => ...}` replaces the wording; `rateLimitMessage={null}` passes the
server's own message through.

## Email codes: `TwoFactorForm` and `EmailCodeForm`

`TwoFactorForm` keeps its props, endpoints and request bodies. New optional props:

| Prop | Default | Purpose |
| --- | --- | --- |
| `header` | none | Content above the title, e.g. a logo. |
| `title`, `description`, `codeLabel`, `submitLabel`, `submittingLabel`, `resendLabel`, `resendingLabel`, `resentMessage` | current copy | Override the text. |
| `reportSuspiciousLabel`, `reportedMessage` | current copy | Override the "This was not me" action and its confirmation. |
| `hideResend`, `hideReportSuspicious` | `false` | Hide "Send a new code" or "This was not me". |
| `testCodeHint` | derived from `appEnv` | The fixed-test-code hint; `null` or `''` shows nothing. |
| `rateLimitMessage` | `null` (server message) | Format a 429 from `Retry-After`. |
| `onSubmitStart` | none | Clear app messages when a code is submitted. |

`appEnv` is **deprecated**: it still shows "Dev mode: use 999999 to bypass 2FA." when it is set to
anything but `production` and `testCodeHint` is undefined. Prefer passing the hint explicitly from
the server's configuration, so the page never guesses whether a test code is enabled.

Submitting is guarded synchronously: two fast clicks or Enter presses send one request, as do
repeated resend and report clicks. "This was not me" now renders with your injected `Button`
(`variant="link"`, `size="sm"`) instead of a raw `<button>`.

`EmailCodeForm` is the general form `TwoFactorForm` is built on, for any code sent by email: a step-up
before a sensitive action, re-verifying an address, and so on. It assumes no `attempt_token`; the
endpoint and bodies are yours.

```tsx
import { EmailCodeForm } from 'bwh-auth';

<EmailCodeForm
  components={getShadcnComponents()}
  csrfToken={csrfToken}
  submitUrl="/account/step-up/verify"
  buildSubmitBody={(code) => ({ challenge: challengeId, code })}
  resendUrl="/account/step-up/resend"          // omit to hide the resend button
  buildResendBody={() => ({ challenge: challengeId })}
  title="Confirm it's you"
  header={<ShieldIcon />}
  unwrapped={false}                             // true: render without the card, e.g. inside a dialog
  onSuccess={() => continueSensitiveAction()}
  onError={setError}
/>
```

Other props: `method` (`'POST'`/`'PUT'`/`'PATCH'`), `codeLength` (default 6, digits only), `idPrefix`
(default `email-code`; the input is `${idPrefix}-code`), `hideResend`, `testCodeHint`,
`rateLimitMessage` (defaults to the Retry-After message above), `onSubmitStart`, `onResend(result)`
and `actions` — extra content after the resend button, or a function receiving
`{ setMessage, busy }` to drive the status line. Without `onSuccess`, an http(s) `redirect` in the
response is followed. A failed code clears the input.

## Browser help: `AuthBrowserHelp`

`AuthBrowserHelp` explains conditions that commonly break sign-in links and flows, using your
`Button` and, when given, `Alert` (otherwise a `<div role="status">`):

| Issue | Detected from | Guidance and action |
| --- | --- | --- |
| `automated` | `navigator.webdriver`, or a headless/scanner user agent | The link may have been opened by an email security scanner or preview; request a new one. |
| `framed` | `window.self !== window.top` | The page is in a preview pane or embedded view; **Open in a new tab**. |
| `in-app-browser` | Known in-app user-agent tokens, Android WebView (`; wv)`), or an iOS webview without a `Safari/` token (not when running as an installed web app) | Open the page in the usual browser; **Copy link**. Names the host app when it is recognised. |
| `cookies-disabled` | `navigator.cookieEnabled === false`, or a short-lived test cookie that cannot be set and read | Allow cookies, then **Reload**. |
| `storage-unavailable` | `localStorage` cannot be written | Try a regular browser window. |

```tsx
import { AuthBrowserHelp } from 'bwh-auth';

<AuthBrowserHelp components={{ Button, Alert }} ignore={['storage-unavailable']} />
```

Detection runs after mount, so server rendering and the first client render output nothing and
hydrate identically; nothing renders when no issue applies. It has no dependencies. Props:
`issues` (show these instead of detecting, e.g. from a server-side check), `environment` (detect
from given values), `ignore`, `messages` (per-kind `{ title, body }`), `url` (the address to copy or
open; default the current page), `className` and `onDetect(issues)`.
`detectAuthBrowserIssues(environment?)` and `readAuthBrowserEnvironment()` are exported for apps
that want the signal without the UI — for example, to require a click instead of auto-submitting a
sign-in link when `automated` is detected. These are heuristics: user agents can be spoofed or
change, so use them for guidance, never for access decisions.

## Sign-in history: `SignInHistory`

`SignInHistory` lists the signed-in person's recent sign-in activity from auth-laravel's audit-log
endpoint. The endpoint exists only when the app sets `bherila-auth.audit.routes_enabled` (and the
`database` audit driver, so there is something to read):

- `GET /api/auth/audit-log` (under `bherila-auth.routes.prefix`), behind the `auth` middleware and an
  active account, so the request carries the session cookie.
- Query: `per_page` (1–100, default 20) and `page`.
- Response: Laravel's paginator (`current_page`, `last_page`, `per_page`, `total`, `next_page_url`,
  ..., `data`), newest first. Each row is an `AuthAuditLogEntry`: `id`, `event`, `auth_method`
  (`password`, `passkey`, `two_factor`, `oauth` and others the server records, or `null`),
  `succeeded`, `reason`, `ip_address` (text), `user_agent`, `is_suspicious`, `metadata`,
  `created_at`, and the other audit columns.

```tsx
import { SignInHistory } from 'bwh-auth';

<SignInHistory components={{ Button, Alert, Badge }} />
```

It shows time, activity, method, IP address and result (with a "Flagged" badge for rows marked
suspicious), plus a Location column when a row carries `location` or `metadata.location` — the
package's server sends neither, so that is for apps that add one. By default only sign-in events
(`SIGN_IN_AUDIT_EVENTS`: password, passkey and email-code attempts, blocked attempts and "not me"
reports) are listed; `events="all"` shows everything recorded. It has loading, empty (`emptyMessage`)
and error states; a 401/419 reads "Your session has expired...", a 404 "Sign-in history is not
available.", and **Try again** retries. **Load more** fetches older pages. Other props: `url`,
`perPage`, `formatTime(iso)`, `eventLabels`, `methodLabels`, `label` (the table's accessible name),
`className`, `onError` and `request(url)` to send the GET through your own HTTP client (resolve
`{ ok: true, status, payload }` with the paginator body, or `{ ok: false, status, message }`).
`parseAuthAuditLogPage(payload)` validates a response for apps that render their own view.

## Viewing as: `ViewAsBanner`

When an identity-provider administrator opens the application signed in as someone else (auth-laravel's
provider-issued "view as"), every page should say so. auth-laravel's
`ImpersonationContext::banner($request)` returns the payload, or `null` for an ordinary session; share it
with the page (Inertia props, a JSON script tag) and validate it with `viewAsContextFrom(value)`:

```json
{
  "actor_name": "Synthetic Support",
  "user_name": "Synthetic Member",
  "reason": "Reproducing a reported display problem",
  "expires_at": "2026-12-05T12:15:00Z",
  "read_only": true,
  "sign_out_url": "/logout",
  "sign_out_method": "POST"
}
```

`read_only` comes from auth-laravel's `impersonation.read_only`; older payloads omit it.

```tsx
import { ViewAsBanner, viewAsContextFrom } from 'bwh-auth';

<ViewAsBanner components={{ Button }} viewAs={viewAsContextFrom(props.viewAs)} />
```

It renders nothing for `null`. Otherwise a region labelled "Viewing as another person" shows:

- "You're viewing as …", naming the person viewed as (`personName` when given, otherwise the
  payload's `user_name`; a generic heading when neither is set);
- "Read-only: nothing you do here is saved or sent." when the payload's `read_only` is `true`;
- who opened the view, and the reason (omitted when empty);
- a `role="timer"` countdown to `expires_at` with the deadline in the viewer's time ("Ends in 12:40 ·
  1:15 PM"). It starts after mount, so server rendering and hydration match.

In the last two minutes, and after the deadline, the region carries `data-ending-soon` for the
application to style (red, for instance); the start of that stretch is announced once to screen
readers (`aria-live="polite"`). Once the deadline passes it says so once (`role="status"`) and calls
`onExpire()`; the server ends the session on the next request.

**Stop viewing as** is a native `<form method="post">` to `sign_out_url`, not a `fetch`: the sign-out
answers with a redirect to the identity provider that the browser must follow. It carries `_token`
(`csrfToken`, or `<meta name="csrf-token">` read after mount, as the other forms do) and, for a
`sign_out_method` other than `POST`, Laravel's `_method`. A second submit is ignored. A `sign_out_url`
that is not a same-origin path or an http(s) URL renders no action (and `viewAsContextFrom` rejects it).
Other props: `copy` (`label`, `title(personName)`, `readOnly`, `viewedBy(actorName)`,
`reason(reason)`, `endsIn(remaining, at)`, `endingSoon`, `ended`, `stopLabel`, `stoppingLabel`),
`className`, `now()` (the clock) and `formatTime(deadline)` (the deadline in the viewer's time; the
browser's short time by default). `formatViewAsRemaining(ms)` is the countdown's `m:ss` / `h:mm:ss`
formatter.

## API credentials

`ApiCredentialsSection` lets a signed-in person create credentials for apps that use the API:
- **API tokens**, for connectors that ask for a key;
- **OAuth apps**, for connectors that run the authorization-code flow.

It talks to the auth package's credential service (`oauth_server.credentials`) through its JSON index URL. The server sends every action URL, so the component assembles none.

```tsx
<ApiCredentialsSection
  indexUrl="/account/api-credentials"
  components={components}
  links={[
    { label: 'OpenAPI document', url: openApiUrl },
    { label: 'OAuth authorize URL', url: authorizeUrl },
    { label: 'OAuth token URL', url: tokenUrl },
  ]}
/>
```

- **Each new secret is shown once.** It comes from the creation response and is kept only in component memory. Afterwards only the lists are reloaded, so it never enters page props or history.
- **Requests** send the session cookie and `X-CSRF-TOKEN`. A 401 or 419 response becomes "sign in again".
- **While the server reports issuing unavailable** (OAuth switched off), the create forms are hidden, and revoke and delete still work.
- **Headings:** "API tokens" and "OAuth apps" are `h3`. Pass `headingLevel` (2 to 6) to fit the page's outline.
- **Token lifetimes** are ISO-8601 durations from the server, displayed as text (`PT4H` shows as "4 hours").
- **Your own HTTP client:** pass `request` to send every credential request through it, so it gets the same session-expiry handling as the rest of the app. `request(method, url, body)` resolves with `{ ok: true, status, payload }` (the parsed JSON; the component reads its `data` when present) or `{ ok: false, status, message }`, and the message is shown. With `request`, sending the CSRF token is the client's job; without it, the built-in `fetch` is used as above.
- **Your own form controls:** besides the required components, `components` may include `Textarea`, `Checkbox` (`{ id, checked, onCheckedChange, 'aria-describedby'? }`) and `RadioGroup` (`{ name, value, onValueChange, options: [{ value, label }] }`). Each one you omit is rendered as the native element.

```tsx
<ApiCredentialsSection
  indexUrl="/account/api-credentials"
  components={{ ...components, Textarea, Checkbox: AppCheckbox, RadioGroup: AppRadioGroup }}
  request={(method, url, body) => myClient.send(method, url, body)}
/>
```

### Grouped scope picker

When the index carries scope groups, both forms replace the flat checkbox list with a grouped picker. Every key is optional, and everything here is presentation: the credential stores exactly the scope ids that end up ticked, and the form posts `scopes` as explicit ids only (never a group or preset id).

| Index key | Shape | Used by |
| --- | --- | --- |
| `scope_groups` | `[{ id, label, description \| null, sensitive, scopes: [ids] }]` | OAuth-app form; token form unless `token_scope_groups` is present |
| `scope_presets` | `[{ id, label, description, scopes: [ids] }]` | likewise, with `token_scope_presets` |
| `scope_implications` | `{ "billing:write": ["billing:read"] }` | likewise, with `token_scope_implications` |
| `token_scopes` | `[{ id, description }]` | A narrower scope list for the token form (default: `scopes`) |
| `token_scope_groups`, `token_scope_presets`, `token_scope_implications` | as above | Token form |
| `token_connection_scopes`, `connection_token_lifetimes` | `[{ id, description }]`, ISO-8601 durations | Token form only: connection scopes are listed after the token scopes, and a token carrying one is offered `connection_token_lifetimes` instead of `token_lifetimes` |

- **No groups: nothing changes.** The picker renders the flat list exactly as before (no presets, no summary).
- **Presets** are a row of buttons. Clicking one replaces the selection with exactly that preset's scopes. `aria-pressed` is true only while the selection equals the preset exactly; a line below shows its description, or "Custom selection" otherwise. There is no "select all".
- **Groups** render as one `<fieldset>` each, in an auto-fill grid (`minmax(min(100%, 300px), 1fr)`, so phones get one column) with 44px touch targets. Scopes the groups do not name collect in a final "Other permissions" group. A preset that names a scope the surface does not offer is not shown.
- **Sensitive groups** render as one parent checkbox (checked when all its scopes are ticked, `indeterminate` and `aria-checked="mixed"` when some are), a "Sensitive" badge and the group description as a warning. Clicking the parent ticks or clears every scope in the group. An "Adjust individual ... permissions" button (`aria-expanded`) reveals the group's scopes as ordinary checkboxes.
- **Implications** are a picker-only cascade. Ticking a scope also ticks everything it needs (transitively); unticking a scope also unticks every scope that needs it. Presets and the sensitive parent apply the cascade too. A scope that a ticked scope needs shows a muted "needed by ..." note. The server never infers one scope from another, so existing grants do not widen.
- **Summary:** "This credential will request N permissions:" followed by the explicit ids.

New optional `components` for the picker, each falling back to a native element: `Badge` (the "Sensitive" label) and `Alert` (the sensitive-group warning). Presets and the disclosure use your `Button` (`variant="default"`/`"outline"`/`"ghost"`, `aria-pressed`, `aria-expanded`). Scope checkboxes use `Checkbox` when injected; the sensitive parent is always a native `<input type="checkbox">`, because it needs `indeterminate` and `aria-checked="mixed"`.

`ScopePicker`, the group and preset types, and the pure helpers in `scope-selection` (`closeImplications`, `withScopes`, `withoutScopes`, ...) are exported for apps that build their own forms.

## Endpoint Defaults

Auth forms default to the Laravel package API routes where the Laravel package owns the endpoint:

- `POST /api/auth/forgot-password`
- `POST /api/auth/reset-password`
- `POST /api/change-password`
- `POST /api/auth/two-factor/verify`
- `POST /api/auth/two-factor/resend`
- `POST /api/auth/two-factor/report/:token`
- `GET /api/auth/audit-log` (`SignInHistory`; requires `bherila-auth.audit.routes_enabled`)

Passkey components default to the Laravel package routes:

- `GET /api/passkeys`
- `POST /api/passkeys/register/options`
- `POST /api/passkeys/register`
- `DELETE /api/passkeys/:id`
- `POST /api/passkeys/auth/options`
- `POST /api/passkeys/auth`

When auth-laravel returns HTTP 423 with `password_confirmation_required` on removal,
`PasskeySection` prompts for a password or an existing passkey using the enrollment
confirmation endpoints. Successful confirmation retries removal of the selected key
once. Cancelling leaves the key in place.

### Sign in again instead of the inline confirmation

Pass `signInAgain` to replace that inline password or passkey confirmation with a link
that runs the provider's ordinary sign-in and comes back. Pass `disabled` while the
sign-in is too old to add or remove passkeys.

```tsx
<PasskeySection
  components={components}
  disabled={!recentSignIn}
  signInAgain={{ href: '/login?return_to=%2Fsettings%2Fsecurity' }}
/>
```

- `signInAgain: { href, label?, message? }`. When it is set, a 423
  `password_confirmation_required` on add or remove does not show the password field and
  is not retried. The attempt ends, the buttons work again and the section shows the
  message with a link to `href` in a `role="status"` region. The default label is
  "Sign in again". The default message is "Adding a passkey needs a recent sign-in. You will
  come straight back here." ("Removing …" for removal).
- With `signInAgain`, a 403 `{"error":"fresh_sign_in_required"}` on add or remove shows
  the same notice. The notice uses the response's `message` when it has one. Other 403s
  stay generic errors.
- `disabled` disables the passkey name field, **Add Passkey** and each **Delete passkey**
  button. The list still loads.
- Without either prop, the inline confirmation and error handling are unchanged.
  `registerPasskey`, `confirmPasskey` and `confirmPasswordForPasskey` throw
  `FreshSignInRequiredError` (with `serverMessage` and `purpose`) for that 403. Its
  `message` is still `fresh_sign_in_required`.

## Development toolchain

Use pnpm 12.30.1 and Node 22.22.2+, 24.15.0+, or 26+. The supported Node
ranges match the build/test dependencies; CI covers both minimum versions and
Node 26. Run focused checks locally and use CI for the full tests, typecheck,
build and packed-consumer matrix.

Typechecking and declaration generation use the native TypeScript 7.1.2 compiler.
The build uses exact tsdown 0.23.11 with rolldown-plugin-dts pinned to 0.31.3,
whose `tsgo` generator emits declarations through the TypeScript 7.1 API. Requalify
the build output and packed-consumer matrix before changing any of the three pins.
No classic TypeScript compiler or ESLint engine is installed. `pnpm check:toolchain`
verifies the resolved lock and actual installed package identities, including aliases.

The build retains `dist/index.js`, `dist/index.cjs`, `dist/index.d.ts` and
`dist/index.d.cts`. Conditional exports route ESM and CJS consumers to matching
declarations. Packed consumers also compare runtime exports and declaration type
compatibility against the published 0.6.4 baseline.

CI installs the packed artifact into isolated consumers with React 18.3.1 /
Lucide 0.468.0 and React 19.3.1 / Lucide 1.81.0. It verifies ESM and CommonJS
runtime exports and compiles `.mts` and `.cts` consumers with TypeScript 7.
React 18/19 peer support and the public entrypoints remain unchanged. The release
workflow repeats the packed-consumer check before publishing.

### 0.6.4 dependency refresh

This patch publishes the pnpm 12.18.0, tsup 9 and TypeScript 7 toolchain refresh,
updates the development and packed-consumer Lucide dependency to 1.72.0, and runs
the packed-consumer checks above. The package's Node engine now requires
`^22.22.2 || ^24.15.0 || >=26.0.0`, matching its supported build dependencies.
React 18/19 and Lucide `>=0.468.0 <2.0.0` peer ranges remain unchanged. There are
no authentication API, component-prop or public-export changes.

### 0.6.5 passkey enrollment confirmation

Passkey enrollment reacts to auth-laravel 0.30's JSON 423
`password_confirmation_required` response with an inline password or existing
passkey confirmation step. No extra prompt appears for older servers or a fresh
session. Passwordless accounts can prove their identity with an existing passkey;
that assertion requires user verification and signs nobody in. After confirmation,
enrollment starts with fresh options rather than replaying an old attestation.

`AuthEndpointConfig` adds optional `confirmPassword`, `passkeyConfirmOptions` and
`passkeyConfirm` URLs. Mounted providers should supply their server-generated URLs.
Defaults are `/api/auth/confirm-password`, `/api/passkeys/confirm/options` and
`/api/passkeys/confirm`. `confirmPasswordForPasskey`, `confirmPasskey` and
`PasswordConfirmationRequiredError` are exported for app-owned enrollment flows.
Cancellation, unmount and endpoint/session changes abort pending confirmation and
prevent its continuation. Passwords are sent only to the confirmation endpoint,
are cleared from the input, and are never persisted. The server remains responsible
for account binding, expiry, MFA policy and authorization. Removal policy is unchanged.

CI retains generated tarballs before asserting dist reproducibility, so a source
change can regenerate its committed bundles in hosted CI without relaxing the
required drift or packed-consumer gates.

## Releasing

Prepare a release from this package directory:

```sh
pnpm release
```

The release script:

- requires a clean git working tree
- bumps `package.json` version, defaulting to `patch`
- runs `pnpm install --lockfile-only`
- runs typecheck and build
- creates `release/bwh-auth-VERSION.tgz`
- commits the version bump
- creates and pushes a signed tag like `bwh-auth-v0.1.1`

The release workflow requires a verified signature on the tag and that the tagged
commit is on `main`. One job without write access builds, packs and verifies the
tarball. A second job publishes that same tarball to npm through the trusted publisher,
and a third creates a GitHub Release with it as a secondary artifact. The tag must match
the `package.json` version. If a later job fails, re-run only the failed jobs.

npm's trusted publisher is bound to the workflow filename `release.yml` and the `prod`
environment, so changing either also needs a change on npmjs.com. The publish job pins an
exact Node version for its bundled npm; update both version numbers there together.

Version bump options:

```sh
pnpm release patch
pnpm release minor
pnpm release major
pnpm release --version=0.2.0
pnpm release --dry-run
```

### Invitation tree

Pass `InvitationTree` a `members` array of `{ id, parent, label }` records scoped to the
application and viewer. Use a null parent for a root. An optional `details` callback can show
an allowance or other local metadata. Search filters the display and preserves referral counts.
`invitationRows(members)` provides the same order and counts for custom views. Exclude private
records before rendering. The component never fetches a directory or grants access.
