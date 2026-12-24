# Changelog

Notable changes to `bwh-auth`. Earlier releases are described in the README's version sections
and on the GitHub releases page.

## Unreleased

Accessibility fixes. Tests that find these buttons by their exact accessible name need the new one;
the visible text is unchanged.

- `ApiCredentialsSection`: "Revoke" and "Delete" name their token or app ("Revoke Laptop"). A copied
  value is announced, and a new secret is no longer part of an announced region. After a removal the
  focus moves to the list instead of being lost. New `headingLevel` prop (default 3).
- `PasskeySection`: "Delete passkey" names the passkey. The focus moves to the identity confirmation
  when it opens, back to the button when it closes, and to the list after a removal.
- `PasskeyLoginButton` announces its own error message (`role="alert"`).
- `SignupForm` and `ResetPasswordForm` tie help text to the field, and `SignupForm` ties errors too
  and focuses the first refused field.
- `ScopePicker` passes `aria-describedby` to an injected `Checkbox` for the "needed by" note. Pass it
  on to the element with the checkbox role. The built-in warning uses the page's text color, because
  its amber was too faint on dark backgrounds; the icon stays amber.

## 0.11.1

- Passkey sign-in ignores a server `redirect` that is not an http(s) URL or relative to the
  page (`javascript:`, `data:`) and goes to `/` instead. This covers `authenticateWithPasskey()`,
  `PasskeyLoginButton` and `LoginForm`'s passkey paths. Other redirects are unchanged, including
  those to another origin.
- Passkey sign-in sends `Accept: application/json`, so Laravel answers refusals as JSON. An HTTP
  429 on sign-in, registration or confirmation reads "Too many attempts. Please try again in N
  seconds.", as in the other forms, and a refusal that is not JSON no longer shows a parse error.

## 0.11.0

- `PasskeySection` accepts `signInAgain` (`{ href, label?, message? }`). With it, a 423
  `password_confirmation_required` or a 403 `fresh_sign_in_required` on add or remove shows
  a "Sign in again" link in a status region instead of the inline password or passkey
  confirmation, and nothing is retried. The 403's `message` is shown when present. A new
  `disabled` prop turns off adding and removing while the list still loads. Without these
  props nothing changes. `PasskeySectionProps` and `PasskeySignInAgain` are now exported,
  and the passkey helpers throw the new `FreshSignInRequiredError` for that 403.
- `AppSwitcher` adds `?from=<currentAppKey>` to its All applications and Account links, so
  the provider can offer "Back to {application}". Only the key is sent, never a URL.

## 0.10.1

- `ViewAsBanner` now reads "You're viewing as …". It says "Read-only: nothing you do here is
  saved or sent." when the payload's new `read_only` is true. The countdown also shows the
  deadline in the viewer's time ("Ends in 12:40 · 1:15 PM"; `formatTime` to change it). In the
  last two minutes the region carries `data-ending-soon` and tells screen readers once.
  `viewAsContextFrom()` accepts and validates `read_only`. A `copy.endsIn` override that takes
  one argument keeps working.

## 0.10.0

- Add a searchable InvitationTree and invitationRows for application-scoped direct and indirect referral counts.

## 0.9.2

- Refresh the build and test dependencies. The public component API and peer requirements are unchanged.

## 0.9.1

- `PasskeySection` now prompts for a password or existing passkey when auth-laravel
  requires recent confirmation for removal, then retries the selected removal once.

## 0.9.0

- Added `useListSelection`, a headless multi-select hook with Shift-range, Cmd/Ctrl-toggle and
  full keyboard selection over an ARIA listbox, and the pure `listSelectionReducer` behind it.

## 0.8.1

- App switcher tiles now support local artwork with color-matched window glyphs
  for missing icons and a fourth column on larger screens.

## 0.8.0

- Added `AppSwitcher`, `AppSwitcherProps` and `AppSwitcherConfig` for signed-in navigation.
  A configured identity provider supplies the full launcher and account destinations.
  An optional application list adds direct links to the panel.
- The view-as banner can use the person's display name from the page payload.

## Earlier changes

All changes are additive: new optional props and new exports. Omitted props keep the current
behaviour, apart from the fixes listed under "Changed".

### Added

- `EmailCodeForm`: a general form for a code sent by email (step-up, re-verification) with a
  configurable `submitUrl`, `buildSubmitBody`, `method`, optional `resendUrl`/`buildResendBody`,
  overridable copy, `header`, `actions`, `unwrapped`, `codeLength`, `idPrefix`, `testCodeHint`,
  `rateLimitMessage`, `onSubmitStart`, `onSuccess`, `onError` and `onResend`. Types
  `EmailCodeFormProps`, `EmailCodeFormCopy` and `EmailCodeFormActions`.
- `TwoFactorForm`: optional `header`, copy overrides (`title`, `description`, `codeLabel`,
  `submitLabel`, `submittingLabel`, `resendLabel`, `resendingLabel`, `resentMessage`,
  `reportSuspiciousLabel`, `reportedMessage`), `hideResend`, `hideReportSuspicious`,
  `testCodeHint`, `rateLimitMessage` and `onSubmitStart`. `TwoFactorFormProps` is now exported.
- `PasswordResetRequestForm`: follows an http(s) `redirect` in the response, or calls the new
  `onRedirect(url, result)`; explains HTTP 429 using `Retry-After` (`rateLimitMessage` to reword,
  `null` for the server's message).
- `ChangePasswordForm`: `method` (`'POST' | 'PUT' | 'PATCH'`, default `'POST'`).
  `ChangePasswordFormProps` and `AuthFormMethod` are exported.
- `AuthBrowserHelp`, `detectAuthBrowserIssues` and `readAuthBrowserEnvironment`: SSR-safe
  guidance for automated/scanner browsers, framed previews, in-app browsers, blocked cookies and
  blocked storage. Types `AuthBrowserIssue`, `AuthBrowserIssueKind`, `AuthBrowserEnvironment`,
  `AuthBrowserHelpProps`, `AuthBrowserHelpCopy` and `AuthBrowserHelpComponents`.
- `SignInHistory`, `parseAuthAuditLogPage` and `SIGN_IN_AUDIT_EVENTS` for auth-laravel's
  `GET /api/auth/audit-log`. Types `AuthAuditEvent`, `AuthAuditLogEntry`, `AuthAuditLogPage`,
  `SignInHistoryProps`, `SignInHistoryComponents` and `SignInHistoryRequest`.
- `ViewAsBanner`, `viewAsContextFrom` and `formatViewAsRemaining` for auth-laravel's provider-issued
  "view as" (bherila/auth-laravel#173): who is viewing, why, a live countdown to the deadline, and a
  **Stop viewing as** form that posts to the sign-out URL with the CSRF token. Types `ViewAsContext`,
  `ViewAsBannerProps`, `ViewAsBannerCopy` and `ViewAsBannerComponents`. The heading names the person
  viewed as from the payload's optional `user_name` (auth-laravel sends it, or `null`), unless a
  `personName` prop overrides it; `viewAsContextFrom` keeps `user_name`, turns a blank one into `null`
  and rejects a non-string.

### Changed

- `TwoFactorForm` ignores a second submit, resend or "This was not me" click while one is pending,
  and renders "This was not me" with the injected `Button` (`variant="link"`) instead of a raw
  `<button>`. The status line has `role="status"`.
- `ChangePasswordForm` ignores a second submit while one is pending.
- `TwoFactorForm` follows a response `redirect` only when it is an http(s) URL or relative to the
  page.

### Deprecated

- `TwoFactorForm`'s `appEnv`. Pass `testCodeHint` instead; `appEnv` keeps working when
  `testCodeHint` is undefined.
