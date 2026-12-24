import * as React from 'react';

import { resolveAuthComponents } from './components';
import { isFocusLost } from './focus';
import { ScopePicker, type ApiCredentialScopeGroup, type ApiCredentialScopePreset } from './scope-picker';
import type { ScopeImplications } from './scope-selection';
import type { AuthComponentInput } from './types';
import { VISUALLY_HIDDEN } from './visually-hidden';
import { getCsrfToken } from './webauthn-utils';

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

export type IssuedApiCredential =
  | { kind: 'token'; name: string; token: string; expires_at?: string }
  | { kind: 'app'; name: string; client_id: string; client_secret: string | null };

export interface ApiCredentialEndpointLink {
  label: string;
  url: string;
}

/**
 * The outcome of one credential request: on success the parsed JSON body
 * (the component reads its `data` when present), on failure the message to show.
 */
export type ApiCredentialRequestResult = { ok: true; status: number; payload: unknown } | { ok: false; status: number; message: string };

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
export function ApiCredentialsSection({ indexUrl, components, links = [], csrfToken, request, onSuccess, onError, layout = 'stacked', headingLevel = 3 }: ApiCredentialsSectionProps) {
  const { Card, CardContent, CardDescription, CardHeader, CardTitle } = resolveAuthComponents(components);
  const [index, setIndex] = React.useState<ApiCredentialIndex | null>(null);
  // Every secret not yet dismissed. A second creation must never replace a
  // first secret the person has not copied: it cannot be shown again.
  const [issued, setIssued] = React.useState<Array<{ key: number; credential: IssuedApiCredential }>>([]);
  const issuedKey = React.useRef(0);
  const addIssued = React.useCallback((credential: IssuedApiCredential) => {
    issuedKey.current += 1;
    const key = issuedKey.current;
    setIssued((current) => [...current, { key, credential }]);
  }, []);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  // Callbacks are read through a ref so an inline function from the parent
  // never re-triggers the index load (which, on failure, could loop).
  const onErrorRef = React.useRef(onError);
  onErrorRef.current = onError;

  // Only the newest request may update the view: after an account or tenant
  // switch, an older response must not bring back another context's
  // credentials (and their action URLs).
  const generation = React.useRef(0);

  // Reloads always target the context shown now: an action that started
  // under a previous account and finishes later must not fetch (and display)
  // that account's index again.
  const context = React.useRef({ indexUrl, csrfToken, request });
  context.current = { indexUrl, csrfToken, request };

  const reload = React.useCallback(async () => {
    generation.current += 1;
    const mine = generation.current;
    const { indexUrl: url, csrfToken: token, request: send } = context.current;
    const result = await credentialRequest<ApiCredentialIndex>('GET', url, undefined, token, send);
    if (mine !== generation.current) {
      return;
    }
    if (result.ok) {
      setIndex(result.data);
      setLoadError(null);
    } else {
      setLoadError(result.message);
      onErrorRef.current?.('api-credentials', result.message);
    }
  }, []);

  React.useEffect(() => {
    setIndex(null);
    void reload();
  }, [indexUrl, csrfToken, reload]);

  // A credential whose DELETE succeeded leaves the view at once, even if the
  // refresh that follows fails - it must never look still live.
  const removeLocally = React.useCallback((list: 'tokens' | 'apps', id: string) => {
    setIndex((current) =>
      current === null
        ? current
        : list === 'tokens'
          ? { ...current, tokens: current.tokens.filter((token) => token.id !== id) }
          : { ...current, apps: current.apps.filter((app) => app.id !== id) },
    );
  }, []);

  const shared = { components, csrfToken, request, onError, onSuccess, removeLocally, headingLevel };

  return (
    <Card>
      <CardHeader>
        <CardTitle>API access</CardTitle>
        <CardDescription>
          Connect apps that use the API. Register an OAuth app for apps that sign you in, or create an API token for apps
          that ask for a key. Each carries only the permissions you choose, and never more than your own access.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div style={{ display: 'grid', gap: '1.5rem', minWidth: 0, overflowWrap: 'anywhere' }}>
          {links.length > 0 && (
            <dl style={{ display: 'grid', gap: '0.5rem', minWidth: 0 }}>
              {links.map((link) => (
                <div key={link.label} style={{ minWidth: 0 }}>
                  <dt>{link.label}</dt>
                  <dd style={{ margin: 0, overflowWrap: 'anywhere' }}>
                    <code>{link.url}</code> <CopyButton text={link.url} label={link.label} components={components} />
                  </dd>
                </div>
              ))}
            </dl>
          )}
          {issued.map(({ key, credential }) => (
            <IssuedNotice
              key={key}
              issued={credential}
              components={components}
              onDismiss={() => setIssued((current) => current.filter((entry) => entry.key !== key))}
            />
          ))}
          {loadError !== null && <p role="alert">{loadError}</p>}
          {index !== null && (
            <>
              {(index.issue_token_href === null || index.register_app_href === null) && (
                <p role="status">Creating new credentials is unavailable right now. You can still revoke existing ones.</p>
              )}
              <div
                data-layout={layout}
                style={
                  layout === 'columns'
                    ? { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 460px), 1fr))', gap: '1.5rem', alignItems: 'start', minWidth: 0 }
                    : { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '1.5rem', minWidth: 0 }
                }
              >
                <TokenSection index={index} {...shared} onIssued={addIssued} reload={reload} />
                <AppSection index={index} {...shared} onIssued={addIssued} reload={reload} />
              </div>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

interface SectionProps {
  index: ApiCredentialIndex;
  removeLocally: (list: 'tokens' | 'apps', id: string) => void;
  headingLevel: 2 | 3 | 4 | 5 | 6;
  components: AuthComponentInput;
  csrfToken?: string;
  request?: ApiCredentialRequest;
  onIssued: (issued: IssuedApiCredential) => void;
  reload: () => Promise<void>;
  onSuccess?: (message: string) => void;
  onError?: (field: string, message: string) => void;
}

function TokenSection({ index, components, csrfToken, request, onIssued, reload, onSuccess, onError, removeLocally, headingLevel }: SectionProps) {
  const Heading = `h${headingLevel}` as const;
  const { Button, Input, Label, RadioGroup } = resolveAuthComponents(components);
  const [name, setName] = React.useState('');
  const [scopes, setScopes] = React.useState<string[]>([]);
  const [lifetime, setLifetime] = React.useState(index.token_lifetimes[0] ?? '');
  const tokenScopes = React.useMemo(
    () => [...(index.token_scopes ?? index.scopes), ...(index.token_connection_scopes ?? [])],
    [index.token_scopes, index.scopes, index.token_connection_scopes],
  );
  // A token carrying a connection scope is held to the shorter list of lifetimes.
  const connectionIds = new Set((index.token_connection_scopes ?? []).map((scope) => scope.id));
  const lifetimes =
    index.connection_token_lifetimes && index.connection_token_lifetimes.length > 0 && scopes.some((id) => connectionIds.has(id))
      ? index.connection_token_lifetimes
      : index.token_lifetimes;
  const effectiveLifetime = lifetimes.includes(lifetime) ? lifetime : (lifetimes[0] ?? '');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (index.issue_token_href === null) {
      return;
    }
    setBusy(true);
    const result = await credentialRequest<IssuedApiCredential>('POST', index.issue_token_href, { name, scopes, lifetime: effectiveLifetime }, csrfToken, request);
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      onError?.('api-tokens', result.message);

      return;
    }
    setError(null);
    setName('');
    setScopes([]);
    onIssued(result.data);
    onSuccess?.('API token created.');
    await reload();
  }

  const [pending, setPending] = React.useState<string[]>([]);
  const [list, keepFocus] = useListFocus(index.tokens);

  async function revoke(token: ApiCredentialToken) {
    if (pending.includes(token.id)) {
      return;
    }
    setPending((current) => [...current, token.id]);
    const result = await credentialRequest('DELETE', token.revoke_href, undefined, csrfToken, request);
    if (!result.ok) {
      // Shown here as well: onError is optional, and a silent failure leaves
      // a credential live that the person believes is gone.
      setPending((current) => current.filter((id) => id !== token.id));
      setError(result.message);
      onError?.('api-tokens', result.message);

      return;
    }
    setError(null);
    keepFocus();
    removeLocally('tokens', token.id);
    onSuccess?.('API token revoked.');
    await reload();
    setPending((current) => current.filter((id) => id !== token.id));
  }

  return (
    <section style={{ display: 'grid', gap: '0.75rem', minWidth: 0 }}>
      <Heading>API tokens</Heading>
      {index.issue_token_href !== null && (
        <form onSubmit={create} style={{ display: 'grid', gap: '0.75rem', minWidth: 0 }}>
          <div style={{ display: 'grid', gap: '0.25rem' }}>
            <Label htmlFor="api-token-name">Token name</Label>
            <Input id="api-token-name" value={name} maxLength={120} onChange={(event) => setName(event.target.value)} />
          </div>
          <ScopePicker
            idPrefix="api-token-scope"
            scopes={tokenScopes}
            groups={index.token_scope_groups ?? index.scope_groups}
            presets={index.token_scope_presets ?? index.scope_presets}
            implications={index.token_scope_implications ?? index.scope_implications}
            selected={scopes}
            onChange={setScopes}
            components={components}
          />
          <fieldset style={{ display: 'grid', gap: '0.25rem', border: 0, padding: 0 }}>
            <legend>Expires after</legend>
            {RadioGroup ? (
              <RadioGroup
                name="api-token-lifetime"
                value={effectiveLifetime}
                onValueChange={setLifetime}
                options={lifetimes.map((spec) => ({ value: spec, label: describeDuration(spec) }))}
              />
            ) : (
              lifetimes.map((spec) => (
                <label key={spec}>
                  <input type="radio" name="api-token-lifetime" checked={effectiveLifetime === spec} onChange={() => setLifetime(spec)} />{' '}
                  {describeDuration(spec)}
                </label>
              ))
            )}
          </fieldset>
          <div>
            <Button type="submit" disabled={busy || name.trim() === '' || scopes.length === 0 || effectiveLifetime === ''}>
              Create API token
            </Button>
          </div>
        </form>
      )}
      {error !== null && <p role="alert">{error}</p>}
      <ul ref={list} tabIndex={-1} role="list" aria-label="API tokens" style={{ display: 'grid', gap: '0.5rem', listStyle: 'none', padding: 0, margin: 0, minWidth: 0 }}>
        {index.tokens.map((token) => (
          <li key={token.id} style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
            <strong>{token.name}</strong> · {token.scopes.join(', ')}
            {token.connection === true && <> · MCP connection</>}
            {token.expires_at !== null && <> · expires {new Date(token.expires_at).toLocaleString()}</>}{' '}
            <Button type="button" aria-label={`Revoke ${token.name}`} disabled={pending.includes(token.id)} onClick={() => void revoke(token)}>
              Revoke
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function AppSection({ index, components, csrfToken, request, onIssued, reload, onSuccess, onError, removeLocally, headingLevel }: SectionProps) {
  const Heading = `h${headingLevel}` as const;
  const { Button, Input, Label, Textarea, RadioGroup } = resolveAuthComponents(components);
  const [name, setName] = React.useState('');
  const [redirects, setRedirects] = React.useState('');
  const [confidential, setConfidential] = React.useState(true);
  const [scopes, setScopes] = React.useState<string[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const redirectUris = redirects
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');

  async function register(event: React.FormEvent) {
    event.preventDefault();
    if (index.register_app_href === null) {
      return;
    }
    setBusy(true);
    const result = await credentialRequest<IssuedApiCredential>(
      'POST',
      index.register_app_href,
      { name, redirect_uris: redirectUris, confidential, scopes },
      csrfToken,
      request,
    );
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      onError?.('oauth-apps', result.message);

      return;
    }
    setError(null);
    setName('');
    setRedirects('');
    setScopes([]);
    onIssued(result.data);
    onSuccess?.('OAuth app registered.');
    await reload();
  }

  const [pending, setPending] = React.useState<string[]>([]);
  const [list, keepFocus] = useListFocus(index.apps);

  async function remove(app: ApiCredentialApp) {
    if (pending.includes(app.id)) {
      return;
    }
    setPending((current) => [...current, app.id]);
    const result = await credentialRequest('DELETE', app.delete_href, undefined, csrfToken, request);
    if (!result.ok) {
      setPending((current) => current.filter((id) => id !== app.id));
      setError(result.message);
      onError?.('oauth-apps', result.message);

      return;
    }
    setError(null);
    keepFocus();
    removeLocally('apps', app.id);
    onSuccess?.('OAuth app deleted and its tokens revoked.');
    await reload();
    setPending((current) => current.filter((id) => id !== app.id));
  }

  return (
    <section style={{ display: 'grid', gap: '0.75rem', minWidth: 0 }}>
      <Heading>OAuth apps</Heading>
      {index.register_app_href !== null && (
        <form onSubmit={register} style={{ display: 'grid', gap: '0.75rem', minWidth: 0 }}>
          <div style={{ display: 'grid', gap: '0.25rem' }}>
            <Label htmlFor="oauth-app-name">App name</Label>
            <Input id="oauth-app-name" value={name} maxLength={120} onChange={(event) => setName(event.target.value)} />
          </div>
          <div style={{ display: 'grid', gap: '0.25rem' }}>
            <Label htmlFor="oauth-app-redirects">Redirect URIs (one per line)</Label>
            {Textarea ? (
              <Textarea id="oauth-app-redirects" rows={3} value={redirects} onChange={(event) => setRedirects(event.target.value)} />
            ) : (
              <textarea id="oauth-app-redirects" rows={3} value={redirects} onChange={(event) => setRedirects(event.target.value)} />
            )}
          </div>
          <fieldset style={{ display: 'grid', gap: '0.25rem', border: 0, padding: 0 }}>
            <legend>Client type</legend>
            {RadioGroup ? (
              <RadioGroup
                name="oauth-app-type"
                value={confidential ? 'confidential' : 'public'}
                onValueChange={(value) => setConfidential(value === 'confidential')}
                options={[
                  { value: 'confidential', label: 'Confidential: the app keeps a client secret on its server' },
                  { value: 'public', label: 'Public: no secret, PKCE only' },
                ]}
              />
            ) : (
              <>
                <label>
                  <input type="radio" name="oauth-app-type" checked={confidential} onChange={() => setConfidential(true)} /> Confidential:
                  the app keeps a client secret on its server
                </label>
                <label>
                  <input type="radio" name="oauth-app-type" checked={!confidential} onChange={() => setConfidential(false)} /> Public:
                  no secret, PKCE only
                </label>
              </>
            )}
          </fieldset>
          <ScopePicker
            idPrefix="oauth-app-scope"
            scopes={index.scopes}
            groups={index.scope_groups}
            presets={index.scope_presets}
            implications={index.scope_implications}
            selected={scopes}
            onChange={setScopes}
            components={components}
          />
          <div>
            <Button type="submit" disabled={busy || name.trim() === '' || redirectUris.length === 0 || scopes.length === 0}>
              Register OAuth app
            </Button>
          </div>
        </form>
      )}
      {error !== null && <p role="alert">{error}</p>}
      <ul ref={list} tabIndex={-1} role="list" aria-label="OAuth apps" style={{ display: 'grid', gap: '0.5rem', listStyle: 'none', padding: 0, margin: 0, minWidth: 0 }}>
        {index.apps.map((app) => (
          <li key={app.id} style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
            <strong>{app.name}</strong> · client ID <code>{app.id}</code> · {app.confidential ? 'confidential' : 'public'}
            <br />
            {app.redirect_uris.join(', ')}
            <br />
            May request: {app.scopes.join(', ')}{' '}
            <Button type="button" aria-label={`Delete ${app.name}`} disabled={pending.includes(app.id)} onClick={() => void remove(app)}>
              Delete
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** After a row is removed with its focused button, moves the focus to the list instead of losing it. */
function useListFocus(rows: readonly unknown[]) {
  const list = React.useRef<HTMLUListElement>(null);
  const removed = React.useRef(false);
  React.useEffect(() => {
    if (!removed.current) return;
    removed.current = false;
    if (isFocusLost()) list.current?.focus();
  }, [rows]);

  return [list, () => { removed.current = true; }] as const;
}

function IssuedNotice({
  issued,
  components,
  onDismiss,
}: {
  issued: IssuedApiCredential;
  components: AuthComponentInput;
  onDismiss: () => void;
}) {
  const { Button } = resolveAuthComponents(components);
  const values: ApiCredentialEndpointLink[] =
    issued.kind === 'token'
      ? [{ label: 'API token', url: issued.token }]
      : [
          { label: 'Client ID', url: issued.client_id },
          ...(issued.client_secret !== null ? [{ label: 'Client secret', url: issued.client_secret }] : []),
        ];

  return (
    <div style={{ display: 'grid', gap: '0.5rem', minWidth: 0 }}>
      <p role="status" style={{ overflowWrap: 'anywhere' }}>
        {issued.kind === 'token' ? `API token “${issued.name}” created.` : `OAuth app “${issued.name}” registered.`} Copy it now: it
        will not be shown again.
      </p>
      {values.map((value) => (
        <div key={value.label} style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
          {value.label}: <code>{value.url}</code> <CopyButton text={value.url} label={value.label} components={components} />
        </div>
      ))}
      <div>
        <Button type="button" onClick={onDismiss}>
          Done
        </Button>
      </div>
    </div>
  );
}

function CopyButton({ text, label, components }: { text: string; label: string; components: AuthComponentInput }) {
  const { Button } = resolveAuthComponents(components);
  const [state, setState] = React.useState<'idle' | 'copied' | 'failed'>('idle');

  return (
    <>
      <Button
        type="button"
        aria-label={`${state === 'copied' ? 'Copied' : 'Copy'} ${label}`}
        onClick={async () => {
          // Emptied first, so that a repeated copy is announced again.
          setState('idle');
          // "Copied" only when the clipboard really took it: a one-time secret
          // dismissed on a false success is gone for good.
          if (typeof navigator === 'undefined' || typeof navigator.clipboard?.writeText !== 'function') {
            setState('failed');

            return;
          }
          try {
            await navigator.clipboard.writeText(text);
            setState('copied');
          } catch {
            setState('failed');
          }
        }}
      >
        {state === 'copied' ? 'Copied' : 'Copy'}
      </Button>
      {/* Always present, so that screen readers announce what is put in it. */}
      <span role="status">
        {state === 'copied' && <span style={VISUALLY_HIDDEN}>{label} copied</span>}
        {state === 'failed' && ' Copying is unavailable here; select the text and copy it manually.'}
      </span>
    </>
  );
}

/** PT4H → "4 hours", P30D → "30 days", P1Y → "1 year". Unknown shapes are shown as given. */
export function describeDuration(spec: string): string {
  const match = /^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(spec);
  if (!match) {
    return spec;
  }
  const units = ['year', 'month', 'week', 'day', 'hour', 'minute'];
  const parts = match
    .slice(1)
    .map((value, position) => (value ? `${Number(value)} ${units[position]}${Number(value) === 1 ? '' : 's'}` : null))
    .filter((part): part is string => part !== null);

  return parts.length > 0 ? parts.join(' ') : spec;
}

type CredentialResult<T> = { ok: true; status: number; data: T } | { ok: false; status: number; message: string };

async function credentialRequest<T = unknown>(
  method: 'GET' | 'POST' | 'DELETE',
  url: string,
  body: object | undefined,
  csrfToken?: string,
  request?: ApiCredentialRequest,
): Promise<CredentialResult<T>> {
  if (request !== undefined) {
    let result: ApiCredentialRequestResult;
    try {
      result = await request(method, url, body);
    } catch {
      return { ok: false, status: 0, message: 'The server could not be reached. Check the connection and try again.' };
    }

    return result.ok ? { ok: true, status: result.status, data: unwrapData<T>(result.payload) } : result;
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(method !== 'GET' ? { 'X-CSRF-TOKEN': getCsrfToken(csrfToken) } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    return { ok: false, status: 0, message: 'The server could not be reached. Check the connection and try again.' };
  }

  const payload: unknown = await response.json().catch(() => null);
  if (response.ok) {
    return { ok: true, status: response.status, data: unwrapData<T>(payload) };
  }

  return { ok: false, status: response.status, message: refusalMessage(response.status, payload) };
}

function unwrapData<T>(payload: unknown): T {
  return typeof payload === 'object' && payload !== null && 'data' in payload ? (payload as { data: T }).data : (payload as T);
}

function refusalMessage(status: number, payload: unknown): string {
  // Before the payload: the framework's own text for these tells nobody what to do.
  if (status === 401 || status === 419) {
    return 'Your session has expired. Reload the page and sign in again.';
  }
  if (typeof payload === 'object' && payload !== null) {
    const errors = (payload as { errors?: Record<string, unknown> }).errors;
    if (errors && typeof errors === 'object') {
      const first = Object.values(errors)[0];
      if (Array.isArray(first) && typeof first[0] === 'string') {
        return first[0];
      }
    }
    const message = (payload as { message?: unknown }).message;
    if (typeof message === 'string' && message !== '') {
      return message;
    }
  }
  if (status === 403) {
    return 'You do not have permission to do that.';
  }
  if (status === 404) {
    return 'That credential no longer exists, or creating credentials is unavailable right now.';
  }

  return 'That action could not be completed.';
}
