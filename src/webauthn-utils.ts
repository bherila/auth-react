import { throwIfAborted } from './abort-utils';
import { defaultRateLimitMessage, parseRetryAfter, safeRedirectUrl } from './auth-request';
import type { AuthEndpointConfig, AuthJsonResponse } from './types';

export function getCsrfToken(explicitToken?: string): string {
  if (explicitToken) {
    return explicitToken;
  }

  return (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement | null)?.content ?? '';
}

export function base64urlToArrayBuffer(b64: string): ArrayBuffer {
  const base64 = b64.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
  const binary = window.atob(padded);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes.buffer;
}

export function arrayBufferToBase64url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';

  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }

  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

export function isAbortError(error: unknown): boolean {
  return error !== null && typeof error === 'object' && 'name' in error && error.name === 'AbortError';
}

/** Explain a 429 as the other forms do, without reading a body that may not be JSON. */
function assertNotRateLimited(response: Response): void {
  if (response.status === 429) {
    throw new Error(defaultRateLimitMessage(parseRetryAfter(response.headers?.get?.('Retry-After'))));
  }
}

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

interface ConditionalMediationPublicKeyCredentialConstructor {
  isConditionalMediationAvailable?: () => Promise<boolean>;
}

export function getDefaultPasskeyName(): string {
  if (typeof window === 'undefined') return 'Passkey';

  const ua = window.navigator.userAgent;
  let browser = 'Unknown Browser';
  let os = 'Unknown OS';

  if (ua.includes('Firefox')) browser = 'Firefox';
  else if (ua.includes('Edg')) browser = 'Edge';
  else if (ua.includes('Chrome')) browser = 'Chrome';
  else if (ua.includes('Safari')) browser = 'Safari';

  if (ua.includes('Mac OS X')) os = 'macOS';
  else if (ua.includes('Windows')) os = 'Windows';
  else if (ua.includes('Android')) os = 'Android';
  else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';
  else if (ua.includes('Linux')) os = 'Linux';

  return `Passkey (${browser} on ${os})`;
}

export async function isConditionalMediationAvailable(): Promise<boolean> {
  if (typeof window === 'undefined' || !window.PublicKeyCredential) return false;

  const credentialConstructor = window.PublicKeyCredential as typeof PublicKeyCredential & ConditionalMediationPublicKeyCredentialConstructor;
  if (!credentialConstructor.isConditionalMediationAvailable) return false;

  try {
    return await credentialConstructor.isConditionalMediationAvailable();
  } catch {
    return false;
  }
}

export async function authenticateWithPasskey({ endpoints = {}, mediation, signal, remember }: AuthenticateWithPasskeyOptions = {}): Promise<PasskeyAuthenticationResult> {
  const authOptionsUrl = endpoints.passkeyAuthOptions ?? '/api/passkeys/auth/options';
  const authUrl = endpoints.passkeyAuth ?? '/api/passkeys/auth';

  const optRes = await fetch(authOptionsUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-CSRF-TOKEN': getCsrfToken(endpoints.csrfToken),
    },
    signal,
  });

  assertNotRateLimited(optRes);
  if (!optRes.ok) {
    throw new Error('Failed to get authentication options');
  }

  const options = await optRes.json();
  throwIfAborted(signal);
  const publicKey: PublicKeyCredentialRequestOptions = {
    ...options,
    challenge: base64urlToArrayBuffer(options.challenge),
    allowCredentials: (options.allowCredentials || []).map((credential: { type: string; id: string }) => ({
      ...credential,
      id: base64urlToArrayBuffer(credential.id),
    })),
  };

  const credential = await navigator.credentials.get({ publicKey, mediation, signal });
  throwIfAborted(signal);
  if (!credential || credential.type !== 'public-key') {
    throw new Error('No passkey selected');
  }

  const pkCredential = credential as PublicKeyCredential;
  const response = pkCredential.response as AuthenticatorAssertionResponse;
  const credentialData = {
    id: pkCredential.id,
    rawId: arrayBufferToBase64url(pkCredential.rawId),
    type: pkCredential.type,
    response: {
      clientDataJSON: arrayBufferToBase64url(response.clientDataJSON),
      authenticatorData: arrayBufferToBase64url(response.authenticatorData),
      signature: arrayBufferToBase64url(response.signature),
      userHandle: response.userHandle ? arrayBufferToBase64url(response.userHandle) : null,
    },
  };

  const authRes = await fetch(authUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-CSRF-TOKEN': getCsrfToken(endpoints.csrfToken),
    },
    body: JSON.stringify({
      credential: credentialData,
      ...(remember === undefined ? {} : { remember: typeof remember === 'function' ? remember() : remember }),
    }),
    signal,
  });

  assertNotRateLimited(authRes);
  if (!authRes.ok) {
    const refusal = await authRes.json().catch(() => null);
    throwIfAborted(signal);
    throw new Error(refusal?.error || refusal?.message || 'Authentication failed');
  }
  const result = await authRes.json();

  return {
    result,
    // Callers navigate to this. Keep the server's own spelling (a relative path stays relative).
    redirectUrl: safeRedirectUrl(result.redirect) === null ? '/' : result.redirect,
  };
}

export class PasswordConfirmationRequiredError extends Error {
  constructor() {
    super('Confirm your identity before adding a passkey.');
    this.name = 'PasswordConfirmationRequiredError';
  }
}

/**
 * The identity provider's shared refusal: HTTP 403 with `{"error":"fresh_sign_in_required"}`.
 * `message` stays the server's `error` code, as for any other refusal; the server's
 * human-readable `message` and `purpose` are kept in `serverMessage` and `purpose`.
 */
export class FreshSignInRequiredError extends Error {
  readonly serverMessage: string | null;
  readonly purpose: string | null;

  constructor(serverMessage: string | null = null, purpose: string | null = null) {
    super('fresh_sign_in_required');
    this.name = 'FreshSignInRequiredError';
    this.serverMessage = serverMessage;
    this.purpose = purpose;
  }
}

async function assertPasskeyResponse(response: Response, fallback: string): Promise<void> {
  if (response.ok) return;
  assertNotRateLimited(response);
  const result = await response.json().catch(() => null) as { error?: unknown; message?: unknown; purpose?: unknown } | null;
  if (response.status === 423 && result?.error === 'password_confirmation_required') {
    throw new PasswordConfirmationRequiredError();
  }
  if (response.status === 403 && result?.error === 'fresh_sign_in_required') {
    throw new FreshSignInRequiredError(
      typeof result.message === 'string' && result.message !== '' ? result.message : null,
      typeof result.purpose === 'string' ? result.purpose : null,
    );
  }
  const message = typeof result?.error === 'string' ? result.error : typeof result?.message === 'string' ? result.message : fallback;
  throw new Error(message);
}

export async function confirmPasswordForPasskey({ password, endpoints = {}, signal }: {
  password: string;
  endpoints?: AuthEndpointConfig;
  signal?: AbortSignal;
}): Promise<void> {
  throwIfAborted(signal);
  const response = await fetch(endpoints.confirmPassword ?? '/api/auth/confirm-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-TOKEN': getCsrfToken(endpoints.csrfToken) },
    body: JSON.stringify({ password }),
    signal,
  });
  await assertPasskeyResponse(response, 'Password confirmation failed');
  throwIfAborted(signal);
}

export async function confirmPasskey({ endpoints = {}, signal }: {
  endpoints?: AuthEndpointConfig;
  signal?: AbortSignal;
} = {}): Promise<void> {
  throwIfAborted(signal);
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-TOKEN': getCsrfToken(endpoints.csrfToken) };
  const response = await fetch(endpoints.passkeyConfirmOptions ?? '/api/passkeys/confirm/options', { method: 'POST', headers, signal });
  await assertPasskeyResponse(response, 'Failed to get confirmation options');
  const options = await response.json();
  throwIfAborted(signal);
  if (!Array.isArray(options.allowCredentials) || options.allowCredentials.length === 0) {
    throw new Error('No existing passkey is available for this account.');
  }
  const credential = await navigator.credentials.get({
    publicKey: {
      ...options,
      challenge: base64urlToArrayBuffer(options.challenge),
      allowCredentials: options.allowCredentials.map((entry: { type: string; id: string }) => ({ ...entry, id: base64urlToArrayBuffer(entry.id) })),
      userVerification: 'required',
    },
    signal,
  });
  throwIfAborted(signal);
  if (!credential || credential.type !== 'public-key') throw new Error('No passkey selected');
  const key = credential as PublicKeyCredential;
  const assertion = key.response as AuthenticatorAssertionResponse;
  const result = await fetch(endpoints.passkeyConfirm ?? '/api/passkeys/confirm', {
    method: 'POST', headers, signal,
    body: JSON.stringify({ credential: {
      id: key.id, rawId: arrayBufferToBase64url(key.rawId), type: key.type,
      response: {
        clientDataJSON: arrayBufferToBase64url(assertion.clientDataJSON),
        authenticatorData: arrayBufferToBase64url(assertion.authenticatorData),
        signature: arrayBufferToBase64url(assertion.signature),
        userHandle: assertion.userHandle ? arrayBufferToBase64url(assertion.userHandle) : null,
      },
    } }),
  });
  await assertPasskeyResponse(result, 'Passkey confirmation failed');
  throwIfAborted(signal);
}

export async function registerPasskey({ endpoints = {}, name, signal }: RegisterPasskeyOptions = {}): Promise<PasskeyRegistrationResult> {
  const registerOptionsUrl = endpoints.passkeyRegisterOptions ?? '/api/passkeys/register/options';
  const registerUrl = endpoints.passkeyRegister ?? '/api/passkeys/register';
  const passkeyName = name || getDefaultPasskeyName();

  const optRes = await fetch(registerOptionsUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-CSRF-TOKEN': getCsrfToken(endpoints.csrfToken),
    },
    signal,
  });

  await assertPasskeyResponse(optRes, 'Failed to get registration options');
  throwIfAborted(signal);

  const options = await optRes.json();
  throwIfAborted(signal);
  const publicKey: PublicKeyCredentialCreationOptions = {
    ...options,
    challenge: base64urlToArrayBuffer(options.challenge),
    user: {
      ...options.user,
      id: base64urlToArrayBuffer(options.user.id),
    },
    excludeCredentials: (options.excludeCredentials || []).map((credential: { type: string; id: string }) => ({
      ...credential,
      id: base64urlToArrayBuffer(credential.id),
    })),
  };

  const credential = await navigator.credentials.create({ publicKey, signal });
  throwIfAborted(signal);
  if (!credential || credential.type !== 'public-key') {
    throw new Error('Failed to create credential');
  }

  const pkCredential = credential as PublicKeyCredential;
  const response = pkCredential.response as AuthenticatorAttestationResponse;
  const credentialData = {
    id: pkCredential.id,
    rawId: arrayBufferToBase64url(pkCredential.rawId),
    type: pkCredential.type,
    response: {
      clientDataJSON: arrayBufferToBase64url(response.clientDataJSON),
      attestationObject: arrayBufferToBase64url(response.attestationObject),
      transports: response.getTransports ? response.getTransports() : [],
    },
  };

  const verifyRes = await fetch(registerUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-CSRF-TOKEN': getCsrfToken(endpoints.csrfToken),
    },
    body: JSON.stringify({ credential: credentialData, name: passkeyName }),
    signal,
  });

  await assertPasskeyResponse(verifyRes, 'Registration failed');
  throwIfAborted(signal);
  const result = await verifyRes.json();

  return { result };
}
