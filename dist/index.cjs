Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
// \0rolldown/runtime.js
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
	if (from && typeof from === "object" || typeof from === "function") {
		for (let key of __getOwnPropNames(from)) if (!__hasOwnProp.call(to, key) && key !== except) {
			desc = __getOwnPropDesc(from, key);
			__defProp(to, key, {
				get: desc && desc.get && !desc.configurable ? desc.get : () => from[key],
				enumerable: !desc || desc.enumerable
			});
		}
	}
	return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(isNodeMode || !mod || !mod.__esModule || !__hasOwnProp.call(mod, "default") ? __defProp(target, "default", {
	value: mod,
	enumerable: true
}) : target, mod));
let react = require("react");
let react_jsx_runtime = require("react/jsx-runtime");
let lucide_react = require("lucide-react");
let react_dom = require("react-dom");
react = __toESM(react, 1);
// src/abort-utils.ts
function throwIfAborted(signal) {
	if (!signal?.aborted) return;
	const error = /* @__PURE__ */ new Error("Passkey authentication was cancelled");
	error.name = "AbortError";
	throw error;
}
// src/webauthn-utils.ts
function getCsrfToken(explicitToken) {
	if (explicitToken) return explicitToken;
	return document.querySelector("meta[name=\"csrf-token\"]")?.content ?? "";
}
function base64urlToArrayBuffer(b64) {
	const base64 = b64.replace(/-/g, "+").replace(/_/g, "/");
	const padded = base64.padEnd(base64.length + (4 - base64.length % 4) % 4, "=");
	const binary = window.atob(padded);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
	return bytes.buffer;
}
function arrayBufferToBase64url(buffer) {
	const bytes = new Uint8Array(buffer);
	let binary = "";
	for (let i = 0; i < bytes.byteLength; i += 1) binary += String.fromCharCode(bytes[i] ?? 0);
	return window.btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}
function isAbortError(error) {
	return error !== null && typeof error === "object" && "name" in error && error.name === "AbortError";
}
/** Explain a 429 as the other forms do, without reading a body that may not be JSON. */
function assertNotRateLimited(response) {
	if (response.status === 429) throw new Error(defaultRateLimitMessage(parseRetryAfter(response.headers?.get?.("Retry-After"))));
}
function getDefaultPasskeyName() {
	if (typeof window === "undefined") return "Passkey";
	const ua = window.navigator.userAgent;
	let browser = "Unknown Browser";
	let os = "Unknown OS";
	if (ua.includes("Firefox")) browser = "Firefox";
	else if (ua.includes("Edg")) browser = "Edge";
	else if (ua.includes("Chrome")) browser = "Chrome";
	else if (ua.includes("Safari")) browser = "Safari";
	if (ua.includes("Mac OS X")) os = "macOS";
	else if (ua.includes("Windows")) os = "Windows";
	else if (ua.includes("Android")) os = "Android";
	else if (ua.includes("iPhone") || ua.includes("iPad")) os = "iOS";
	else if (ua.includes("Linux")) os = "Linux";
	return `Passkey (${browser} on ${os})`;
}
async function isConditionalMediationAvailable() {
	if (typeof window === "undefined" || !window.PublicKeyCredential) return false;
	const credentialConstructor = window.PublicKeyCredential;
	if (!credentialConstructor.isConditionalMediationAvailable) return false;
	try {
		return await credentialConstructor.isConditionalMediationAvailable();
	} catch {
		return false;
	}
}
async function authenticateWithPasskey({ endpoints = {}, mediation, signal, remember } = {}) {
	const authOptionsUrl = endpoints.passkeyAuthOptions ?? "/api/passkeys/auth/options";
	const authUrl = endpoints.passkeyAuth ?? "/api/passkeys/auth";
	const optRes = await fetch(authOptionsUrl, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Accept: "application/json",
			"X-CSRF-TOKEN": getCsrfToken(endpoints.csrfToken)
		},
		signal
	});
	assertNotRateLimited(optRes);
	if (!optRes.ok) throw new Error("Failed to get authentication options");
	const options = await optRes.json();
	throwIfAborted(signal);
	const publicKey = {
		...options,
		challenge: base64urlToArrayBuffer(options.challenge),
		allowCredentials: (options.allowCredentials || []).map((credential) => ({
			...credential,
			id: base64urlToArrayBuffer(credential.id)
		}))
	};
	const credential = await navigator.credentials.get({
		publicKey,
		mediation,
		signal
	});
	throwIfAborted(signal);
	if (!credential || credential.type !== "public-key") throw new Error("No passkey selected");
	const pkCredential = credential;
	const response = pkCredential.response;
	const credentialData = {
		id: pkCredential.id,
		rawId: arrayBufferToBase64url(pkCredential.rawId),
		type: pkCredential.type,
		response: {
			clientDataJSON: arrayBufferToBase64url(response.clientDataJSON),
			authenticatorData: arrayBufferToBase64url(response.authenticatorData),
			signature: arrayBufferToBase64url(response.signature),
			userHandle: response.userHandle ? arrayBufferToBase64url(response.userHandle) : null
		}
	};
	const authRes = await fetch(authUrl, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Accept: "application/json",
			"X-CSRF-TOKEN": getCsrfToken(endpoints.csrfToken)
		},
		body: JSON.stringify({
			credential: credentialData,
			...remember === void 0 ? {} : { remember: typeof remember === "function" ? remember() : remember }
		}),
		signal
	});
	assertNotRateLimited(authRes);
	if (!authRes.ok) {
		const refusal = await authRes.json().catch(() => null);
		throwIfAborted(signal);
		throw new Error(refusal?.error || refusal?.message || "Authentication failed");
	}
	const result = await authRes.json();
	return {
		result,
		redirectUrl: safeRedirectUrl(result.redirect) === null ? "/" : result.redirect
	};
}
var PasswordConfirmationRequiredError = class extends Error {
	constructor() {
		super("Confirm your identity before adding a passkey.");
		this.name = "PasswordConfirmationRequiredError";
	}
};
/**
* The identity provider's shared refusal: HTTP 403 with `{"error":"fresh_sign_in_required"}`.
* `message` stays the server's `error` code, as for any other refusal; the server's
* human-readable `message` and `purpose` are kept in `serverMessage` and `purpose`.
*/
var FreshSignInRequiredError = class extends Error {
	serverMessage;
	purpose;
	constructor(serverMessage = null, purpose = null) {
		super("fresh_sign_in_required");
		this.name = "FreshSignInRequiredError";
		this.serverMessage = serverMessage;
		this.purpose = purpose;
	}
};
async function assertPasskeyResponse(response, fallback) {
	if (response.ok) return;
	assertNotRateLimited(response);
	const result = await response.json().catch(() => null);
	if (response.status === 423 && result?.error === "password_confirmation_required") throw new PasswordConfirmationRequiredError();
	if (response.status === 403 && result?.error === "fresh_sign_in_required") throw new FreshSignInRequiredError(typeof result.message === "string" && result.message !== "" ? result.message : null, typeof result.purpose === "string" ? result.purpose : null);
	const message = typeof result?.error === "string" ? result.error : typeof result?.message === "string" ? result.message : fallback;
	throw new Error(message);
}
async function confirmPasswordForPasskey({ password, endpoints = {}, signal }) {
	throwIfAborted(signal);
	await assertPasskeyResponse(await fetch(endpoints.confirmPassword ?? "/api/auth/confirm-password", {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Accept: "application/json",
			"X-CSRF-TOKEN": getCsrfToken(endpoints.csrfToken)
		},
		body: JSON.stringify({ password }),
		signal
	}), "Password confirmation failed");
	throwIfAborted(signal);
}
async function confirmPasskey({ endpoints = {}, signal } = {}) {
	throwIfAborted(signal);
	const headers = {
		"Content-Type": "application/json",
		Accept: "application/json",
		"X-CSRF-TOKEN": getCsrfToken(endpoints.csrfToken)
	};
	const response = await fetch(endpoints.passkeyConfirmOptions ?? "/api/passkeys/confirm/options", {
		method: "POST",
		headers,
		signal
	});
	await assertPasskeyResponse(response, "Failed to get confirmation options");
	const options = await response.json();
	throwIfAborted(signal);
	if (!Array.isArray(options.allowCredentials) || options.allowCredentials.length === 0) throw new Error("No existing passkey is available for this account.");
	const credential = await navigator.credentials.get({
		publicKey: {
			...options,
			challenge: base64urlToArrayBuffer(options.challenge),
			allowCredentials: options.allowCredentials.map((entry) => ({
				...entry,
				id: base64urlToArrayBuffer(entry.id)
			})),
			userVerification: "required"
		},
		signal
	});
	throwIfAborted(signal);
	if (!credential || credential.type !== "public-key") throw new Error("No passkey selected");
	const key = credential;
	const assertion = key.response;
	await assertPasskeyResponse(await fetch(endpoints.passkeyConfirm ?? "/api/passkeys/confirm", {
		method: "POST",
		headers,
		signal,
		body: JSON.stringify({ credential: {
			id: key.id,
			rawId: arrayBufferToBase64url(key.rawId),
			type: key.type,
			response: {
				clientDataJSON: arrayBufferToBase64url(assertion.clientDataJSON),
				authenticatorData: arrayBufferToBase64url(assertion.authenticatorData),
				signature: arrayBufferToBase64url(assertion.signature),
				userHandle: assertion.userHandle ? arrayBufferToBase64url(assertion.userHandle) : null
			}
		} })
	}), "Passkey confirmation failed");
	throwIfAborted(signal);
}
async function registerPasskey({ endpoints = {}, name, signal } = {}) {
	const registerOptionsUrl = endpoints.passkeyRegisterOptions ?? "/api/passkeys/register/options";
	const registerUrl = endpoints.passkeyRegister ?? "/api/passkeys/register";
	const passkeyName = name || getDefaultPasskeyName();
	const optRes = await fetch(registerOptionsUrl, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Accept: "application/json",
			"X-CSRF-TOKEN": getCsrfToken(endpoints.csrfToken)
		},
		signal
	});
	await assertPasskeyResponse(optRes, "Failed to get registration options");
	throwIfAborted(signal);
	const options = await optRes.json();
	throwIfAborted(signal);
	const publicKey = {
		...options,
		challenge: base64urlToArrayBuffer(options.challenge),
		user: {
			...options.user,
			id: base64urlToArrayBuffer(options.user.id)
		},
		excludeCredentials: (options.excludeCredentials || []).map((credential) => ({
			...credential,
			id: base64urlToArrayBuffer(credential.id)
		}))
	};
	const credential = await navigator.credentials.create({
		publicKey,
		signal
	});
	throwIfAborted(signal);
	if (!credential || credential.type !== "public-key") throw new Error("Failed to create credential");
	const pkCredential = credential;
	const response = pkCredential.response;
	const credentialData = {
		id: pkCredential.id,
		rawId: arrayBufferToBase64url(pkCredential.rawId),
		type: pkCredential.type,
		response: {
			clientDataJSON: arrayBufferToBase64url(response.clientDataJSON),
			attestationObject: arrayBufferToBase64url(response.attestationObject),
			transports: response.getTransports ? response.getTransports() : []
		}
	};
	const verifyRes = await fetch(registerUrl, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			Accept: "application/json",
			"X-CSRF-TOKEN": getCsrfToken(endpoints.csrfToken)
		},
		body: JSON.stringify({
			credential: credentialData,
			name: passkeyName
		}),
		signal
	});
	await assertPasskeyResponse(verifyRes, "Registration failed");
	throwIfAborted(signal);
	return { result: await verifyRes.json() };
}
// src/auth-request.ts
/** A failed auth request, carrying what the form needs to explain it. Internal to the package. */
var AuthRequestError = class extends Error {
	result;
	status;
	retryAfterSeconds;
	constructor(message, result, status = null, retryAfterSeconds = null) {
		super(message);
		this.result = result;
		this.status = status;
		this.retryAfterSeconds = retryAfterSeconds;
		this.name = "AuthRequestError";
	}
};
/**
* Read a `Retry-After` header as whole seconds from now.
*
* The header is either a delay in seconds or an HTTP date. Anything unreadable, or a
* date already in the past, yields `null` so the caller falls back to wording without
* a number rather than showing a wrong one.
*/
function parseRetryAfter(value, now = Date.now()) {
	if (value === null || value === void 0) return null;
	const trimmed = value.trim();
	if (trimmed === "") return null;
	if (/^\d+$/.test(trimmed)) return Number(trimmed);
	const at = Date.parse(trimmed);
	if (Number.isNaN(at)) return null;
	const seconds = Math.ceil((at - now) / 1e3);
	return seconds > 0 ? seconds : null;
}
/** The default text for an HTTP 429, naming the wait when the server sent one. */
function defaultRateLimitMessage(retryAfterSeconds) {
	if (retryAfterSeconds === null) return "Too many attempts. Please wait a moment and try again.";
	if (retryAfterSeconds < 60) return `Too many attempts. Please try again in ${retryAfterSeconds} second${retryAfterSeconds === 1 ? "" : "s"}.`;
	const minutes = Math.ceil(retryAfterSeconds / 60);
	return `Too many attempts. Please try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`;
}
/** Replace a 429's message with `format(retryAfter)`; any other error keeps its own message. */
function errorMessage(error, fallback, format = null) {
	if (format && error instanceof AuthRequestError && error.status === 429) return format(error.retryAfterSeconds);
	return error instanceof Error ? error.message : fallback;
}
async function sendForm(url, body, csrfToken, method = "POST") {
	const response = await fetch(url, {
		method,
		headers: {
			"Content-Type": "application/json",
			"Accept": "application/json",
			"X-CSRF-TOKEN": getCsrfToken(csrfToken)
		},
		body: JSON.stringify(body)
	});
	const status = typeof response.status === "number" ? response.status : null;
	const retryAfter = status === 429 ? parseRetryAfter(response.headers?.get?.("Retry-After")) : null;
	let decoded;
	try {
		decoded = await response.json();
	} catch {
		if (status === 429) throw new AuthRequestError("Too Many Attempts.", {}, status, retryAfter);
		throw new AuthRequestError("The server returned an unexpected response. Please try again.", {}, status);
	}
	if (decoded === null || typeof decoded !== "object" || Array.isArray(decoded)) throw new AuthRequestError("The server returned an unexpected response. Please try again.", {}, status);
	const result = decoded;
	if (!response.ok) throw new AuthRequestError(result.message || result.error || "Request failed", result, status, retryAfter);
	return result;
}
/**
* Resolve a server-sent redirect into an http(s) URL that is safe to navigate to, or `null`.
*
* Relative URLs resolve against the current page; `javascript:`, `data:` and any other
* scheme are refused, because a navigation to them executes rather than navigates.
*/
function safeRedirectUrl(url, base) {
	if (typeof url !== "string" || url.trim() === "") return null;
	const resolvedBase = base ?? (typeof window !== "undefined" ? window.location.href : void 0);
	try {
		const parsed = resolvedBase === void 0 ? new URL(url) : new URL(url, resolvedBase);
		return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
	} catch {
		return null;
	}
}
// src/components.ts
const requiredComponentKeys = [
	"Button",
	"Card",
	"CardContent",
	"CardDescription",
	"CardHeader",
	"CardTitle",
	"Input",
	"Label"
];
function resolveAuthComponents(components) {
	const missing = requiredComponentKeys.filter((key) => !components?.[key]);
	if (missing.length > 0) throw new Error(`bwh-auth requires injected components: ${missing.join(", ")}`);
	return components;
}
function resolveAuthButtonComponent(components) {
	if (!components?.Button) throw new Error("bwh-auth requires an injected Button component");
	return { Button: components.Button };
}
// src/email-code-form.tsx
/**
* A form for a code sent by email: sign-in verification, step-up before a sensitive
* action, or re-verifying an address. The endpoint and request body are the caller's;
* this owns the input, the busy state and a synchronous guard so two fast clicks or
* Enter presses send one request.
*/
function EmailCodeForm({ components, submitUrl, buildSubmitBody, method = "POST", resendUrl, buildResendBody, csrfToken, codeLength = 6, idPrefix = "email-code", header, unwrapped = false, hideResend = false, testCodeHint, actions, rateLimitMessage = defaultRateLimitMessage, onSubmitStart, onSuccess, onError, onResend, title = "Enter your verification code", description, codeLabel = "Verification Code", submitLabel = "Verify Code", submittingLabel = "Verifying...", resendLabel = "Send a new code", resendingLabel = "Sending...", resentMessage = "A new verification code has been sent." }) {
	const { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label } = resolveAuthComponents(components);
	const [code, setCode] = react.useState("");
	const [loading, setLoading] = react.useState(false);
	const [resending, setResending] = react.useState(false);
	const [message, setMessage] = react.useState("");
	const submitting = react.useRef(false);
	const resendInFlight = react.useRef(false);
	const inputId = `${idPrefix}-code`;
	async function onSubmit(event) {
		event.preventDefault();
		if (submitting.current) return;
		submitting.current = true;
		onSubmitStart?.();
		setLoading(true);
		setMessage("");
		try {
			const trimmed = code.trim();
			const result = await sendForm(submitUrl, buildSubmitBody ? buildSubmitBody(trimmed) : { code: trimmed }, csrfToken, method);
			onSuccess?.(result);
			if (!onSuccess) {
				const redirect = safeRedirectUrl(result.redirect);
				if (redirect !== null) window.location.href = redirect;
			}
		} catch (error) {
			setCode("");
			onError?.(errorMessage(error, "Verification failed", rateLimitMessage));
		} finally {
			submitting.current = false;
			setLoading(false);
		}
	}
	async function resend() {
		if (!resendUrl || resendInFlight.current) return;
		resendInFlight.current = true;
		setResending(true);
		setMessage("");
		try {
			const result = await sendForm(resendUrl, buildResendBody ? buildResendBody() : {}, csrfToken);
			onResend?.(result);
			setMessage(typeof result.message === "string" && result.message !== "" ? result.message : resentMessage);
		} catch (error) {
			onError?.(errorMessage(error, "Could not resend verification code", rateLimitMessage));
		} finally {
			resendInFlight.current = false;
			setResending(false);
		}
	}
	const form = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
		className: "space-y-4",
		onSubmit: (event) => void onSubmit(event),
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "space-y-1",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Label, {
				htmlFor: inputId,
				children: codeLabel
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Input, {
				id: inputId,
				type: "text",
				inputMode: "numeric",
				pattern: `[0-9]{${codeLength}}`,
				maxLength: codeLength,
				autoComplete: "one-time-code",
				required: true,
				value: code,
				onChange: (event) => setCode(event.target.value.replace(/\D/g, ""))
			})]
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
			type: "submit",
			className: "w-full",
			disabled: loading || code.length !== codeLength,
			children: loading ? submittingLabel : submitLabel
		})]
	});
	const renderedActions = typeof actions === "function" ? actions({
		setMessage,
		busy: loading || resending
	}) : actions;
	const footer = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "mt-4 space-y-2 text-sm",
		children: [
			resendUrl && !hideResend ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
				type: "button",
				variant: "outline",
				className: "w-full",
				disabled: resending,
				onClick: () => void resend(),
				children: resending ? resendingLabel : resendLabel
			}) : null,
			renderedActions,
			message ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				role: "status",
				children: message
			}) : null,
			testCodeHint ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: testCodeHint }) : null
		]
	});
	if (unwrapped) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
		header,
		form,
		footer
	] });
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Card, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)(CardHeader, { children: [
		header,
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(CardTitle, { children: title }),
		/* @__PURE__ */ (0, react_jsx_runtime.jsx)(CardDescription, { children: description ?? `Enter the ${codeLength}-digit code sent to your email address.` })
	] }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(CardContent, { children: [form, footer] })] });
}
// src/passkey-authentication.ts
const PasskeyAuthenticationContext = react.createContext(null);
function usePasskeyAuthentication() {
	const pending = react.useRef(null);
	const cancel = react.useCallback(async (conditionalOnly = false) => {
		const request = pending.current;
		if (!request || conditionalOnly && !request.conditional) return;
		request.controller.abort();
		await request.promise.catch(() => void 0);
	}, []);
	const authenticate = react.useCallback(async (options = {}) => {
		const previous = pending.current;
		const controller = new AbortController();
		previous?.controller.abort();
		const promise = (async () => {
			if (previous) await previous.promise.catch(() => void 0);
			throwIfAborted(controller.signal);
			const result = await authenticateWithPasskey({
				...options,
				signal: controller.signal
			});
			throwIfAborted(controller.signal);
			return result;
		})();
		const request = {
			controller,
			promise,
			conditional: options.mediation === "conditional"
		};
		pending.current = request;
		try {
			return await promise;
		} finally {
			if (pending.current === request) pending.current = null;
		}
	}, []);
	react.useEffect(() => () => {
		cancel();
	}, [cancel]);
	return react.useMemo(() => ({
		authenticate,
		cancel
	}), [authenticate, cancel]);
}
// src/passkey-login-button.tsx
function PasskeyLoginButton({ endpoints = {}, components, className, disabled = false, remember, onSuccess, onError }) {
	const { Button } = resolveAuthButtonComponent(components);
	const [loading, setLoading] = react.useState(false);
	const [error, setError] = react.useState(null);
	const localAuthentication = usePasskeyAuthentication();
	const authentication = react.useContext(PasskeyAuthenticationContext) ?? localAuthentication;
	const inFlight = react.useRef(false);
	const mounted = react.useRef(true);
	const callbacks = react.useRef({
		onSuccess,
		onError,
		remember
	});
	react.useLayoutEffect(() => {
		callbacks.current = {
			onSuccess,
			onError,
			remember
		};
	});
	react.useEffect(() => {
		mounted.current = true;
		return () => {
			mounted.current = false;
			if (inFlight.current) authentication.cancel();
		};
	}, [authentication]);
	async function handlePasskeyLogin() {
		if (disabled || inFlight.current) return;
		inFlight.current = true;
		setError(null);
		setLoading(true);
		try {
			const { redirectUrl, result } = await authentication.authenticate({
				endpoints,
				remember: () => {
					const choice = callbacks.current.remember;
					return typeof choice === "function" ? choice() : choice ?? false;
				}
			});
			if (!mounted.current) return;
			if (callbacks.current.onSuccess) callbacks.current.onSuccess(redirectUrl, result);
			else window.location.href = redirectUrl;
		} catch (caughtError) {
			if (!mounted.current || isAbortError(caughtError)) return;
			const message = caughtError instanceof Error ? caughtError.message : "Passkey login failed";
			if (callbacks.current.onError) callbacks.current.onError(message);
			else setError(message);
		} finally {
			inFlight.current = false;
			if (mounted.current) setLoading(false);
		}
	}
	if (typeof window === "undefined" || !window.PublicKeyCredential) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className,
		children: [error ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
			role: "alert",
			className: "mb-2 text-sm text-destructive",
			children: error
		}) : null, /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Button, {
			type: "button",
			variant: "outline",
			className: "w-full",
			disabled: disabled || loading,
			onClick: handlePasskeyLogin,
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(lucide_react.KeyRound, { "aria-hidden": "true" }), loading ? "Verifying..." : "Sign in with Passkey"]
		})]
	});
}
// src/forms.tsx
const postForm = sendForm;
function DefaultRememberMeCheckbox({ checked, onCheckedChange, ...props }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
		...props,
		type: "checkbox",
		checked,
		onChange: (event) => onCheckedChange(event.target.checked)
	});
}
function LoginForm({ endpoints = {}, components, onSuccess, onError, initialEmail = "", onEmailChange, rememberMeCheckbox: RememberMeCheckbox = DefaultRememberMeCheckbox, rememberMeLabel = "Keep me signed in", rememberMeDataTest, onSubmitStart, onTwoFactorRequired, onPasskeySuccess, unwrapped = false, passkeySeparator, enablePasskeys = false, enablePasskeyAutofill = enablePasskeys }) {
	const { Button, Card, CardContent, CardHeader, CardTitle, Input, Label } = resolveAuthComponents(components);
	const [email, setEmail] = react.useState(initialEmail);
	const [password, setPassword] = react.useState("");
	const [remember, setRemember] = react.useState(false);
	const [loading, setLoading] = react.useState(false);
	const [conditionalPasskeyAvailable, setConditionalPasskeyAvailable] = react.useState(false);
	const passkeyAuthentication = usePasskeyAuthentication();
	const conditionalInterrupted = react.useRef(false);
	const submitting = react.useRef(false);
	const callbacks = react.useRef({
		onError,
		onPasskeySuccess,
		remember
	});
	react.useLayoutEffect(() => {
		callbacks.current = {
			onError,
			onPasskeySuccess,
			remember
		};
	});
	const coordinatedAuthentication = react.useMemo(() => ({
		...passkeyAuthentication,
		authenticate: (options) => {
			if (options?.mediation !== "conditional") conditionalInterrupted.current = true;
			return passkeyAuthentication.authenticate(options);
		}
	}), [passkeyAuthentication]);
	const passkeyEndpoints = react.useMemo(() => ({
		csrfToken: endpoints.csrfToken,
		passkeyAuth: endpoints.passkeyAuth,
		passkeyAuthOptions: endpoints.passkeyAuthOptions
	}), [
		endpoints.csrfToken,
		endpoints.passkeyAuth,
		endpoints.passkeyAuthOptions
	]);
	react.useEffect(() => {
		setConditionalPasskeyAvailable(false);
		if (!enablePasskeyAutofill || conditionalInterrupted.current) return;
		let active = true;
		async function startConditionalPasskeyLogin() {
			if (!await isConditionalMediationAvailable() || !active || conditionalInterrupted.current) return;
			setConditionalPasskeyAvailable(true);
			try {
				const { redirectUrl, result } = await coordinatedAuthentication.authenticate({
					endpoints: passkeyEndpoints,
					mediation: "conditional",
					remember: () => callbacks.current.remember
				});
				if (!active) return;
				if (callbacks.current.onPasskeySuccess) callbacks.current.onPasskeySuccess(redirectUrl, result);
				else window.location.href = redirectUrl;
			} catch (error) {
				if (!isAbortError(error) && active) callbacks.current.onError?.(error instanceof Error ? error.message : "Passkey login failed");
			}
		}
		startConditionalPasskeyLogin();
		return () => {
			active = false;
			coordinatedAuthentication.cancel(true);
		};
	}, [
		enablePasskeyAutofill,
		coordinatedAuthentication,
		passkeyEndpoints
	]);
	async function onSubmit(event) {
		event.preventDefault();
		if (submitting.current) return;
		submitting.current = true;
		conditionalInterrupted.current = true;
		onSubmitStart?.();
		setLoading(true);
		try {
			await passkeyAuthentication.cancel();
			const result = await postForm(endpoints.login ?? "/login", {
				email,
				password,
				remember
			}, endpoints.csrfToken);
			if (result.requires_2fa) {
				onTwoFactorRequired?.(result);
				if (!onTwoFactorRequired && typeof result.attempt_token === "string") window.location.href = `/login/two-factor/${encodeURIComponent(result.attempt_token)}`;
				return;
			}
			onSuccess?.(result);
			if (!onSuccess && result.redirect) window.location.href = result.redirect;
		} catch (error) {
			onError?.(error instanceof Error ? error.message : "Login failed");
		} finally {
			submitting.current = false;
			setLoading(false);
		}
	}
	const content = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
		className: "space-y-4",
		onSubmit: (event) => void onSubmit(event),
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "space-y-1",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Label, {
					htmlFor: "login-email",
					children: "Email"
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Input, {
					id: "login-email",
					type: "email",
					autoComplete: conditionalPasskeyAvailable ? "username webauthn" : "email",
					required: true,
					value: email,
					onChange: (event) => {
						setEmail(event.target.value);
						onEmailChange?.(event.target.value);
					}
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "space-y-1",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Label, {
					htmlFor: "login-password",
					children: "Password"
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Input, {
					id: "login-password",
					type: "password",
					autoComplete: "current-password",
					required: true,
					value: password,
					onChange: (event) => setPassword(event.target.value)
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "flex items-center gap-2 text-sm",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(RememberMeCheckbox, {
					id: "login-remember",
					"aria-labelledby": "login-remember-label",
					"data-test": rememberMeDataTest,
					checked: remember,
					onCheckedChange: setRemember
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Label, {
					id: "login-remember-label",
					htmlFor: "login-remember",
					children: rememberMeLabel
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
				type: "submit",
				className: "w-full",
				disabled: loading,
				children: loading ? "Signing in..." : "Sign In"
			})
		]
	}), enablePasskeys ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "mt-4",
		children: [passkeySeparator, /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PasskeyAuthenticationContext.Provider, {
			value: coordinatedAuthentication,
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(PasskeyLoginButton, {
				components: { Button },
				endpoints,
				disabled: loading,
				remember: () => callbacks.current.remember,
				onSuccess: (redirectUrl, result) => {
					if (onPasskeySuccess) onPasskeySuccess(redirectUrl, result);
					else window.location.href = redirectUrl;
				},
				onError
			})
		})]
	}) : null] });
	return unwrapped ? content : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Card, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(CardHeader, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CardTitle, { children: "Sign In" }) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CardContent, { children: content })] });
}
function defaultSignupFields() {
	return [
		{
			name: "name",
			label: "Name",
			required: true,
			autoComplete: "name"
		},
		{
			name: "email",
			label: "Email",
			type: "email",
			required: true,
			autoComplete: "email"
		},
		{
			name: "password",
			label: "Password",
			type: "password",
			required: true,
			autoComplete: "new-password"
		},
		{
			name: "password_confirmation",
			label: "Confirm Password",
			type: "password",
			required: true,
			autoComplete: "new-password"
		}
	];
}
function initialSignupValue(field, initialValues) {
	if (Object.prototype.hasOwnProperty.call(initialValues, field.name)) return initialValues[field.name];
	if (field.initialValue !== void 0) return field.initialValue;
	return field.type === "checkbox" ? false : "";
}
function SignupForm({ endpoints = {}, components, onSuccess, onError, fields = defaultSignupFields(), initialValues = {}, errors = {}, submitMode = "fetch", title = "Create Account", description, submitLabel = "Create Account", submittingLabel = "Creating account..." }) {
	const { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label } = resolveAuthComponents(components);
	const [values, setValues] = react.useState(() => Object.fromEntries(fields.map((field) => [field.name, initialSignupValue(field, initialValues)])));
	const [fieldErrors, setFieldErrors] = react.useState(errors);
	const [loading, setLoading] = react.useState(false);
	const noteId = react.useId();
	const form = react.useRef(null);
	const refused = react.useRef(false);
	react.useEffect(() => {
		if (!refused.current) return;
		refused.current = false;
		form.current?.querySelector("[aria-invalid=\"true\"]:not([type=\"hidden\"])")?.focus();
	}, [fieldErrors]);
	async function onSubmit(event) {
		setLoading(true);
		if (submitMode === "native") return;
		event.preventDefault();
		setFieldErrors({});
		try {
			const result = await postForm(endpoints.signup ?? "/register", values, endpoints.csrfToken);
			await onSuccess?.(result, values);
			if (!onSuccess && result.redirect) window.location.href = result.redirect;
		} catch (error) {
			if (error instanceof AuthRequestError && error.result.errors && typeof error.result.errors === "object") {
				refused.current = true;
				setFieldErrors(error.result.errors);
			}
			onError?.(error instanceof Error ? error.message : "Signup failed");
		} finally {
			setLoading(false);
		}
	}
	function setValue(name, value) {
		setValues((current) => ({
			...current,
			[name]: value
		}));
	}
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Card, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)(CardHeader, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(CardTitle, { children: title }), description ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CardDescription, { children: description }) : null] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CardContent, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
		ref: form,
		className: "space-y-4",
		method: submitMode === "native" ? "POST" : void 0,
		action: endpoints.signup ?? "/register",
		onSubmit: (event) => void onSubmit(event),
		children: [
			submitMode === "native" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
				type: "hidden",
				name: "_token",
				value: getCsrfToken(endpoints.csrfToken)
			}) : null,
			fields.map((field, position) => {
				if (field.hiddenWhen?.(values)) return null;
				const error = fieldErrors[field.name]?.[0];
				const value = values[field.name];
				const helpId = `${noteId}help-${position}`;
				const errorId = `${noteId}error-${position}`;
				const describedBy = [field.helpText ? helpId : null, error ? errorId : null].filter(Boolean).join(" ") || void 0;
				if (field.type === "checkbox") return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: field.containerClassName ?? "space-y-1",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
							className: "flex items-start gap-2 text-sm",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								id: `signup-${field.name}`,
								name: field.name,
								type: "checkbox",
								value: "1",
								checked: Boolean(value),
								onChange: (event) => setValue(field.name, event.target.checked),
								required: field.required,
								"aria-invalid": Boolean(error),
								"aria-describedby": describedBy
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: field.label })]
						}),
						field.helpText ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							id: helpId,
							className: "text-xs text-muted-foreground",
							children: field.helpText
						}) : null,
						error ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							id: errorId,
							className: "text-sm text-destructive",
							children: error
						}) : null
					]
				}, field.name);
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: field.containerClassName ?? "space-y-1",
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Label, {
							htmlFor: `signup-${field.name}`,
							children: field.label
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Input, {
							id: `signup-${field.name}`,
							name: field.name,
							type: field.type ?? "text",
							placeholder: field.placeholder,
							required: field.required,
							autoComplete: field.autoComplete,
							minLength: field.minLength,
							maxLength: field.maxLength,
							pattern: field.pattern,
							inputMode: field.inputMode,
							className: field.className,
							"aria-invalid": Boolean(error),
							"aria-describedby": describedBy,
							value: String(value ?? ""),
							onChange: (event) => setValue(field.name, event.target.value)
						}),
						field.helpText ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							id: helpId,
							className: "text-xs text-muted-foreground",
							children: field.helpText
						}) : null,
						error ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							id: errorId,
							className: "text-sm text-destructive",
							children: error
						}) : null
					]
				}, field.name);
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
				type: "submit",
				className: "w-full",
				disabled: loading,
				children: loading ? submittingLabel : submitLabel
			})
		]
	}) })] });
}
function PasswordResetRequestForm({ endpoints = {}, components, onSuccess, onError, onSubmitStart, submitClassName, onRedirect, rateLimitMessage = defaultRateLimitMessage }) {
	const { Button, Input, Label } = resolveAuthComponents(components);
	const [email, setEmail] = react.useState("");
	const [loading, setLoading] = react.useState(false);
	const submitting = react.useRef(false);
	async function onSubmit(event) {
		event.preventDefault();
		if (submitting.current) return;
		submitting.current = true;
		onSubmitStart?.();
		setLoading(true);
		try {
			const result = await postForm(endpoints.forgotPassword ?? "/api/auth/forgot-password", { email }, endpoints.csrfToken);
			onSuccess?.(result);
			const redirect = safeRedirectUrl(result.redirect);
			if (redirect !== null) {
				if (onRedirect) onRedirect(redirect, result);
				else window.location.assign(redirect);
			}
		} catch (error) {
			onError?.(errorMessage(error, "Password reset request failed", rateLimitMessage));
		} finally {
			submitting.current = false;
			setLoading(false);
		}
	}
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
		className: "space-y-4",
		onSubmit: (event) => void onSubmit(event),
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "space-y-1",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Label, {
				htmlFor: "reset-email",
				children: "Email"
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Input, {
				id: "reset-email",
				type: "email",
				autoComplete: "email",
				required: true,
				value: email,
				onChange: (event) => setEmail(event.target.value)
			})]
		}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
			type: "submit",
			className: submitClassName,
			disabled: loading,
			children: loading ? "Sending..." : "Send Reset Link"
		})]
	});
}
function ResetPasswordForm({ endpoints = {}, components, onSuccess, onError, onSubmitStart, submitClassName, token: initialToken = "", email: initialEmail = "", idPrefix = "reset-password", minPasswordLength, validatePasswordConfirmation = false, passwordLabel = "Password", passwordConfirmationLabel = "Confirm Password", passwordHelpText }) {
	const { Button, Input, Label } = resolveAuthComponents(components);
	const helpId = react.useId();
	const [email, setEmail] = react.useState(initialEmail);
	const [token, setToken] = react.useState(initialToken);
	const [password, setPassword] = react.useState("");
	const [passwordConfirmation, setPasswordConfirmation] = react.useState("");
	const [loading, setLoading] = react.useState(false);
	const submitting = react.useRef(false);
	async function onSubmit(event) {
		event.preventDefault();
		if (submitting.current) return;
		onSubmitStart?.();
		if (validatePasswordConfirmation && password !== passwordConfirmation) {
			onError?.("Passwords do not match.");
			return;
		}
		if (minPasswordLength !== void 0 && password.length < minPasswordLength) {
			onError?.(`Password must be at least ${minPasswordLength} characters long.`);
			return;
		}
		submitting.current = true;
		setLoading(true);
		try {
			const result = await postForm(endpoints.resetPassword ?? "/api/auth/reset-password", {
				email,
				token,
				password,
				password_confirmation: passwordConfirmation
			}, endpoints.csrfToken);
			onSuccess?.(result);
		} catch (error) {
			onError?.(error instanceof Error ? error.message : "Password reset failed");
		} finally {
			submitting.current = false;
			setLoading(false);
		}
	}
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
		className: "space-y-4",
		onSubmit: (event) => void onSubmit(event),
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Input, {
				type: "hidden",
				value: token,
				onChange: (event) => setToken(event.target.value)
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "space-y-1",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Label, {
					htmlFor: `${idPrefix}-email`,
					children: "Email"
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Input, {
					id: `${idPrefix}-email`,
					type: "email",
					autoComplete: "email",
					required: true,
					value: email,
					onChange: (event) => setEmail(event.target.value)
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "space-y-1",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Label, {
						htmlFor: idPrefix,
						children: passwordLabel
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Input, {
						id: idPrefix,
						"aria-describedby": passwordHelpText ? helpId : void 0,
						type: "password",
						autoComplete: "new-password",
						minLength: minPasswordLength,
						required: true,
						value: password,
						onChange: (event) => setPassword(event.target.value)
					}),
					passwordHelpText ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						id: helpId,
						className: "text-xs text-muted-foreground",
						children: passwordHelpText
					}) : null
				]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "space-y-1",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Label, {
					htmlFor: `${idPrefix}-confirmation`,
					children: passwordConfirmationLabel
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Input, {
					id: `${idPrefix}-confirmation`,
					type: "password",
					autoComplete: "new-password",
					minLength: minPasswordLength,
					required: true,
					value: passwordConfirmation,
					onChange: (event) => setPasswordConfirmation(event.target.value)
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
				type: "submit",
				className: submitClassName,
				disabled: loading,
				children: loading ? "Resetting..." : "Reset Password"
			})
		]
	});
}
function ChangePasswordForm({ endpoints = {}, components, onSuccess, onError, method = "POST" }) {
	const { Button, Input, Label } = resolveAuthComponents(components);
	const [currentPassword, setCurrentPassword] = react.useState("");
	const [password, setPassword] = react.useState("");
	const [passwordConfirmation, setPasswordConfirmation] = react.useState("");
	const [loading, setLoading] = react.useState(false);
	const submitting = react.useRef(false);
	async function onSubmit(event) {
		event.preventDefault();
		if (submitting.current) return;
		if (password !== passwordConfirmation) {
			onError?.("New passwords do not match.");
			return;
		}
		submitting.current = true;
		setLoading(true);
		try {
			const result = await postForm(endpoints.changePassword ?? "/api/change-password", {
				current_password: currentPassword,
				password,
				password_confirmation: passwordConfirmation
			}, endpoints.csrfToken, method);
			setCurrentPassword("");
			setPassword("");
			setPasswordConfirmation("");
			onSuccess?.(result);
		} catch (error) {
			onError?.(error instanceof Error ? error.message : "Password change failed");
		} finally {
			submitting.current = false;
			setLoading(false);
		}
	}
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
		className: "space-y-4",
		onSubmit: (event) => void onSubmit(event),
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "space-y-1",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Label, {
					htmlFor: "current-password",
					children: "Current Password"
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Input, {
					id: "current-password",
					type: "password",
					autoComplete: "current-password",
					required: true,
					value: currentPassword,
					onChange: (event) => setCurrentPassword(event.target.value)
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "space-y-1",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Label, {
					htmlFor: "new-password",
					children: "New Password"
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Input, {
					id: "new-password",
					type: "password",
					autoComplete: "new-password",
					minLength: 8,
					required: true,
					value: password,
					onChange: (event) => setPassword(event.target.value)
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "space-y-1",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Label, {
					htmlFor: "confirm-password",
					children: "Confirm New Password"
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Input, {
					id: "confirm-password",
					type: "password",
					autoComplete: "new-password",
					minLength: 8,
					required: true,
					value: passwordConfirmation,
					onChange: (event) => setPasswordConfirmation(event.target.value)
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
				type: "submit",
				disabled: loading,
				children: loading ? "Changing..." : "Change Password"
			})
		]
	});
}
function TwoFactorForm({ endpoints = {}, components, attemptToken, appEnv, testCodeHint, header, hideResend = false, hideReportSuspicious = false, reportSuspiciousLabel = "This was not me", reportedMessage = "This login attempt has been reported.", rateLimitMessage = null, onSubmitStart, onSuccess, onError, onReportSuspicious, title = "Verify Your Login", ...copy }) {
	const { Button } = resolveAuthComponents(components);
	const [currentAttemptToken, setCurrentAttemptToken] = react.useState(attemptToken);
	const reporting = react.useRef(false);
	const [reportPending, setReportPending] = react.useState(false);
	react.useEffect(() => setCurrentAttemptToken(attemptToken), [attemptToken]);
	const hint = testCodeHint !== void 0 ? testCodeHint : appEnv && appEnv !== "production" ? "Dev mode: use 999999 to bypass 2FA." : null;
	async function reportSuspicious({ setMessage }) {
		if (reporting.current) return;
		reporting.current = true;
		setReportPending(true);
		const url = endpoints.twoFactorReport?.(currentAttemptToken) ?? `/api/auth/two-factor/report/${encodeURIComponent(currentAttemptToken)}`;
		try {
			const result = await postForm(url, {}, endpoints.csrfToken);
			setMessage(typeof result.message === "string" && result.message !== "" ? result.message : reportedMessage);
			onReportSuspicious?.(result);
		} catch (error) {
			onError?.(errorMessage(error, "Could not report the login attempt", rateLimitMessage));
		} finally {
			reporting.current = false;
			setReportPending(false);
		}
	}
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(EmailCodeForm, {
		...copy,
		title,
		components,
		idPrefix: "two-factor",
		csrfToken: endpoints.csrfToken,
		submitUrl: endpoints.twoFactorVerify ?? "/api/auth/two-factor/verify",
		buildSubmitBody: (code) => ({
			attempt_token: currentAttemptToken,
			code
		}),
		resendUrl: endpoints.twoFactorResend ?? "/api/auth/two-factor/resend",
		buildResendBody: () => ({ attempt_token: currentAttemptToken }),
		onResend: (result) => {
			if (typeof result.attempt_token === "string") setCurrentAttemptToken(result.attempt_token);
		},
		header,
		hideResend,
		testCodeHint: hint,
		rateLimitMessage,
		onSubmitStart,
		onSuccess,
		onError,
		actions: hideReportSuspicious ? void 0 : (actions) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
			type: "button",
			variant: "link",
			size: "sm",
			className: "h-auto px-0 text-sm",
			disabled: reportPending,
			onClick: () => void reportSuspicious(actions),
			children: reportSuspiciousLabel
		})
	});
}
// src/focus.ts
/** True when no element holds the focus, as after the focused one was removed. */
function isFocusLost() {
	const active = document.activeElement;
	return active === null || active === document.body;
}
// src/passkey-section.tsx
const defaultSignInAgainLabel = "Sign in again";
function defaultSignInAgainMessage(kind) {
	return `${kind === "remove" ? "Removing" : "Adding"} a passkey needs a recent sign-in. You will come straight back here.`;
}
function PasskeySection({ endpoints = {}, components, onSuccess, onError, signInAgain, disabled = false }) {
	const { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label } = resolveAuthComponents(components);
	const [passkeys, setPasskeys] = react.useState([]);
	const [loading, setLoading] = react.useState(true);
	const [busy, setBusy] = react.useState(null);
	const [pendingName, setPendingName] = react.useState("");
	const [pending, setPending] = react.useState(null);
	const [password, setPassword] = react.useState("");
	const [confirmationError, setConfirmationError] = react.useState("");
	const [signInNotice, setSignInNotice] = react.useState(null);
	const operation = react.useRef(null);
	const passwordId = react.useId();
	const confirmationTextId = react.useId();
	const confirmation = react.useRef(null);
	const list = react.useRef(null);
	const trigger = react.useRef(null);
	const restoreFocus = react.useRef(false);
	react.useEffect(() => {
		if (!pending) return;
		restoreFocus.current = true;
		confirmation.current?.focus();
	}, [pending]);
	react.useEffect(() => {
		if (pending || busy || !restoreFocus.current) return;
		restoreFocus.current = false;
		if (!isFocusLost()) return;
		if (trigger.current?.isConnected) trigger.current.focus();
		if (isFocusLost()) list.current?.focus();
	}, [
		pending,
		busy,
		passkeys
	]);
	react.useEffect(() => {
		operation.current = null;
		setBusy(null);
		setPending(null);
		setPassword("");
		setConfirmationError("");
		setPendingName("");
		setSignInNotice(null);
		return () => {
			operation.current?.abort();
			operation.current = null;
		};
	}, [
		endpoints.passkeyList,
		endpoints.confirmPassword,
		endpoints.passkeyConfirmOptions,
		endpoints.passkeyConfirm,
		endpoints.passkeyRegisterOptions,
		endpoints.passkeyRegister,
		endpoints.csrfToken
	]);
	const listUrl = endpoints.passkeyList ?? "/api/passkeys";
	const registerOptionsUrl = endpoints.passkeyRegisterOptions ?? "/api/passkeys/register/options";
	const registerUrl = endpoints.passkeyRegister ?? "/api/passkeys/register";
	const deleteUrl = endpoints.passkeyDelete ?? ((id) => `/api/passkeys/${id}`);
	react.useEffect(() => {
		if (pending?.kind === "remove" && pending.url !== deleteUrl(pending.passkey.id)) cancelConfirmation();
	}, [pending, deleteUrl]);
	const fetchPasskeys = react.useCallback(async () => {
		try {
			const res = await fetch(listUrl);
			if (res.ok) setPasskeys(await res.json());
		} catch {
			onError?.("passkeys", "Failed to load passkeys");
		} finally {
			setLoading(false);
		}
	}, [listUrl, onError]);
	react.useEffect(() => {
		fetchPasskeys();
	}, [fetchPasskeys]);
	function showSignInAgain(kind, serverMessage) {
		setSignInNotice(serverMessage || signInAgain?.message || defaultSignInAgainMessage(kind));
	}
	async function runAction(action, method, activated) {
		if (disabled) return;
		if (operation.current && !operation.current.signal.aborted) return;
		const controller = new AbortController();
		operation.current = controller;
		if (activated) trigger.current = activated;
		const submittedPassword = password;
		setPassword("");
		setConfirmationError("");
		if (signInAgain) setSignInNotice(null);
		setBusy(action.kind);
		try {
			if (method === "password") await confirmPasswordForPasskey({
				password: submittedPassword,
				endpoints,
				signal: controller.signal
			});
			if (method === "passkey") await confirmPasskey({
				endpoints,
				signal: controller.signal
			});
			throwIfAborted(controller.signal);
			if (action.kind === "remove") {
				setPending(null);
				await deletePasskey(action, controller.signal, !method);
				return;
			}
			const name = pendingName || getDefaultPasskeyName();
			(0, react_dom.flushSync)(() => setPendingName(name));
			await registerPasskey({
				endpoints: {
					...endpoints,
					passkeyRegisterOptions: registerOptionsUrl,
					passkeyRegister: registerUrl
				},
				name,
				signal: controller.signal
			});
			throwIfAborted(controller.signal);
			setPending(null);
			setPendingName("");
			onSuccess?.("Passkey registered successfully.");
			await fetchPasskeys();
		} catch (caughtError) {
			if (!controller.signal.aborted && !isAbortError(caughtError)) {
				if (signInAgain && (caughtError instanceof PasswordConfirmationRequiredError || caughtError instanceof FreshSignInRequiredError)) {
					setPending(null);
					showSignInAgain(action.kind, caughtError instanceof FreshSignInRequiredError ? caughtError.serverMessage : null);
				} else if (caughtError instanceof PasswordConfirmationRequiredError) {
					setPending(action);
					if (method) setConfirmationError("Confirmation is still required. Try again or sign in again.");
				} else {
					const message = caughtError instanceof Error ? caughtError.message : "Passkey registration failed";
					if (method) setConfirmationError(message);
					onError?.("passkeys", message);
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
		setPassword("");
		setConfirmationError("");
		setPending(null);
	}
	async function deletePasskey(action, signal, allowConfirmation) {
		try {
			const res = await fetch(action.url, {
				method: "DELETE",
				headers: {
					Accept: "application/json",
					"X-CSRF-TOKEN": getCsrfToken(endpoints.csrfToken)
				},
				signal
			});
			if (signInAgain && (res.status === 423 || res.status === 403)) {
				const refusal = await res.json().catch(() => null);
				if (!(res.status === 423 ? refusal?.error === "password_confirmation_required" : refusal?.error === "fresh_sign_in_required")) throw new Error("Delete failed");
				if (!signal.aborted) showSignInAgain("remove", res.status === 403 && typeof refusal?.message === "string" ? refusal.message : null);
				return;
			}
			if (allowConfirmation && res.status === 423 && (await res.json())?.error === "password_confirmation_required") {
				if (!signal.aborted) setPending(action);
				return;
			}
			if (!res.ok) throw new Error("Delete failed");
		} catch {
			if (!signal.aborted) onError?.("passkeys", "Failed to delete passkey");
			return;
		}
		throwIfAborted(signal);
		restoreFocus.current = true;
		setPasskeys((current) => current.filter((item) => item.id !== action.passkey.id));
		onSuccess?.("Passkey removed.");
	}
	const isWebAuthnSupported = typeof window !== "undefined" && !!window.PublicKeyCredential;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Card, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)(CardHeader, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)(CardTitle, {
		className: "flex items-center gap-2",
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(lucide_react.Key, {
			"aria-hidden": "true",
			className: "h-5 w-5"
		}), "Passkeys"]
	}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CardDescription, { children: "Manage passkeys for passwordless login." })] }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(CardContent, {
		className: "space-y-4",
		children: [
			!isWebAuthnSupported ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: "text-sm text-muted-foreground",
				children: "Your browser does not support passkeys."
			}) : null,
			loading ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: "text-sm text-muted-foreground",
				children: "Loading passkeys..."
			}) : passkeys.length === 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				ref: list,
				tabIndex: -1,
				className: "text-sm text-muted-foreground",
				children: "No passkeys registered yet."
			}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				ref: list,
				tabIndex: -1,
				role: "list",
				"aria-label": "Passkeys",
				className: "divide-y rounded-md border",
				children: passkeys.map((passkey) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					role: "listitem",
					className: "flex items-center justify-between gap-3 p-3",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "font-medium",
						children: passkey.name
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "text-sm text-muted-foreground",
						children: new Date(passkey.created_at).toLocaleDateString()
					})] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
						type: "button",
						variant: "ghost",
						size: "icon",
						"aria-label": `Delete passkey “${passkey.name}”`,
						disabled: disabled || !!busy || !!pending,
						onClick: (event) => void runAction({
							kind: "remove",
							passkey,
							url: deleteUrl(passkey.id)
						}, void 0, event.currentTarget),
						children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(lucide_react.Trash2, { "aria-hidden": "true" })
					})]
				}, passkey.id))
			}),
			isWebAuthnSupported ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "flex flex-col gap-2 sm:flex-row",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "flex-1 space-y-1",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Label, {
						htmlFor: "passkey-name",
						children: "Passkey name"
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Input, {
						id: "passkey-name",
						value: pendingName,
						disabled,
						onChange: (event) => setPendingName(event.target.value),
						placeholder: getDefaultPasskeyName()
					})]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Button, {
					type: "button",
					className: "self-end",
					variant: "outline",
					disabled: disabled || !!busy || !!pending,
					onClick: (event) => void runAction({ kind: "register" }, void 0, event.currentTarget),
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(lucide_react.Plus, { "aria-hidden": "true" }), busy === "register" ? "Registering..." : "Add Passkey"]
				})]
			}) : null,
			signInAgain ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				role: "status",
				"aria-live": "polite",
				className: "space-y-1",
				children: signInNotice ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "text-sm",
					children: signInNotice
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("a", {
					href: signInAgain.href,
					className: "text-sm font-medium underline underline-offset-4",
					children: signInAgain.label || defaultSignInAgainLabel
				})] }) : null
			}) : null,
			pending ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				ref: confirmation,
				tabIndex: -1,
				role: "group",
				"aria-label": "Confirm your identity",
				"aria-describedby": confirmationTextId,
				className: "space-y-3",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
						id: confirmationTextId,
						children: [
							"Confirm your identity to ",
							pending.kind === "remove" ? `remove “${pending.passkey.name}”` : "add a passkey",
							". Use your password or an existing passkey."
						]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "space-y-1",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Label, {
							htmlFor: passwordId,
							children: "Current password"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Input, {
							id: passwordId,
							type: "password",
							autoComplete: "current-password",
							value: password,
							disabled: disabled || !!busy,
							onChange: (event) => setPassword(event.target.value)
						})]
					}),
					confirmationError ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						role: "alert",
						children: confirmationError
					}) : null,
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap gap-2",
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
								type: "button",
								disabled: disabled || !!busy || password.length === 0,
								onClick: () => void runAction(pending, "password"),
								children: "Confirm password and continue"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
								type: "button",
								variant: "outline",
								disabled: disabled || !!busy,
								onClick: () => void runAction(pending, "passkey"),
								children: "Use existing passkey"
							}),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
								type: "button",
								variant: "ghost",
								onClick: cancelConfirmation,
								children: "Cancel"
							})
						]
					})
				]
			}) : null
		]
	})] });
}
// src/relying-applications.ts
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
function safeApplicationHref(url) {
	try {
		const parsed = new URL(url);
		return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
	} catch {
		return null;
	}
}
/**
* Validate whatever the page handed over into a list that is safe to render.
*
* Unrecognised entries are dropped rather than throwing. This is navigation chrome: one
* malformed entry, or a provider that has grown a field, must not be able to take down the
* page it appears on. Anything that is not a well-formed list degrades to an empty menu.
*/
function relyingApplicationsFrom(value) {
	if (!Array.isArray(value)) return [];
	return value.flatMap((entry) => {
		if (typeof entry !== "object" || entry === null) return [];
		const { key, name, url } = entry;
		if (typeof key !== "string" || typeof name !== "string" || typeof url !== "string") return [];
		if (key === "" || name.trim() === "") return [];
		const href = safeApplicationHref(url);
		return href === null ? [] : [{
			key,
			name: name.trim(),
			url: href
		}];
	});
}
// src/scope-selection.ts
/** Transitive closure of `implications`, with self-references and cycles dropped. */
function closeImplications(implications) {
	const closed = {};
	for (const key of Object.keys(implications)) {
		const seen = /* @__PURE__ */ new Set();
		const walk = (id) => {
			for (const needed of implications[id] ?? []) if (needed !== key && !seen.has(needed)) {
				seen.add(needed);
				walk(needed);
			}
		};
		walk(key);
		if (seen.size > 0) closed[key] = [...seen];
	}
	return closed;
}
/** Keeps only entries whose key and every requirement are offered; drops entries left empty. */
function restrictImplications(implications, offered) {
	const result = {};
	for (const [key, needed] of Object.entries(implications ?? {})) {
		if (!offered.has(key) || !Array.isArray(needed)) continue;
		const kept = needed.filter((id) => offered.has(id));
		if (kept.length > 0) result[key] = kept;
	}
	return result;
}
/** Orders `ids` by `catalog`, removing duplicates and ids not in it. */
function inCatalogOrder(ids, catalog) {
	const wanted = new Set(ids);
	return catalog.filter((id) => wanted.has(id));
}
/** Ticking: adds the ids and everything they need. */
function withScopes(selected, ids, closed) {
	const next = new Set(selected);
	for (const id of ids) {
		next.add(id);
		for (const needed of closed[id] ?? []) next.add(needed);
	}
	return next;
}
/** Unticking: removes the ids and every selected scope that needs one of them. */
function withoutScopes(selected, ids, closed) {
	const removed = new Set(ids);
	const next = new Set(selected);
	for (const id of ids) next.delete(id);
	for (const [scope, needed] of Object.entries(closed)) if (needed.some((id) => removed.has(id))) next.delete(scope);
	return next;
}
/** Selected scopes that need `id`, in catalog order: why `id` is ticked beyond the person's own choice. */
function neededBy(id, selected, closed) {
	return selected.filter((scope) => scope !== id && (closed[scope] ?? []).includes(id));
}
function sameSelection(a, b) {
	if (a.length !== b.length) return false;
	const set = new Set(a);
	return b.every((id) => set.has(id));
}
// src/scope-picker.tsx
/** Groups limited to offered scopes (first group wins), with the leftovers collected in a final "Other" group. */
function resolveGroups(scopes, groups) {
	if (!Array.isArray(groups) || groups.length === 0) return null;
	const byId = new Map(scopes.map((scope) => [scope.id, scope]));
	const placed = /* @__PURE__ */ new Set();
	const resolved = [];
	for (const group of groups) {
		const members = [];
		for (const id of group.scopes ?? []) {
			const scope = byId.get(id);
			if (scope && !placed.has(id)) {
				placed.add(id);
				members.push(scope);
			}
		}
		if (members.length > 0) resolved.push({
			id: group.id,
			label: group.label,
			description: group.description ?? null,
			sensitive: group.sensitive === true,
			scopes: members
		});
	}
	const rest = scopes.filter((scope) => !placed.has(scope.id));
	if (rest.length > 0) resolved.push({
		id: "other",
		label: "Other permissions",
		description: null,
		sensitive: false,
		scopes: rest
	});
	return resolved.length > 0 ? resolved : null;
}
function DefaultBadge(props) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { ...props });
}
const touchRow = {
	display: "flex",
	gap: "0.625rem",
	alignItems: "flex-start",
	minHeight: 44,
	padding: "0.5rem 0",
	boxSizing: "border-box",
	overflowWrap: "anywhere"
};
const wrapStyle = {
	minWidth: 0,
	overflowWrap: "anywhere"
};
const mutedStyle = { opacity: .7 };
const gridStyle = {
	display: "grid",
	gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 300px), 1fr))",
	gap: "1rem",
	alignItems: "start"
};
const boxStyle = {
	margin: 0,
	minWidth: 0,
	border: "1px solid rgba(128, 128, 128, 0.35)",
	borderRadius: 10,
	padding: "0.25rem 1rem 0.75rem"
};
function ScopePicker({ idPrefix, scopes, groups, presets, implications, selected, onChange, components }) {
	const { Checkbox, Button, Badge, Alert } = resolveAuthComponents(components);
	const [open, setOpen] = react.useState({});
	const notes = react.useId();
	const catalog = react.useMemo(() => scopes.map((scope) => scope.id), [scopes]);
	const closed = react.useMemo(() => closeImplications(restrictImplications(implications, new Set(catalog))), [implications, catalog]);
	const layout = react.useMemo(() => resolveGroups(scopes, groups), [scopes, groups]);
	const offeredPresets = react.useMemo(() => (presets ?? []).filter((preset) => preset.scopes.length > 0 && preset.scopes.every((id) => catalog.includes(id))), [presets, catalog]);
	const cascades = Object.keys(closed).length > 0;
	const chosen = new Set(selected);
	const commit = (next) => onChange(inCatalogOrder(next, catalog));
	const toggle = (id, checked) => {
		if (layout === null && !cascades) {
			onChange(checked ? [...selected, id] : selected.filter((value) => value !== id));
			return;
		}
		commit(checked ? withScopes(selected, [id], closed) : withoutScopes(selected, [id], closed));
	};
	const renderRow = (scope, grouped) => {
		const id = `${idPrefix}-${scope.id}`;
		const needers = neededBy(scope.id, selected, closed);
		const noteId = `${notes}${scope.id}`;
		const row = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
			htmlFor: id,
			style: grouped ? {
				...touchRow,
				cursor: "pointer"
			} : { overflowWrap: "anywhere" },
			children: [
				Checkbox ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Checkbox, {
					id,
					checked: chosen.has(scope.id),
					onCheckedChange: (checked) => toggle(scope.id, checked),
					"aria-describedby": needers.length > 0 ? noteId : void 0
				}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
					id,
					type: "checkbox",
					checked: chosen.has(scope.id),
					"aria-describedby": needers.length > 0 ? noteId : void 0,
					onChange: (event) => toggle(scope.id, event.target.checked),
					style: grouped ? {
						flex: "none",
						width: 16,
						height: 16,
						margin: "2px 0 0"
					} : void 0
				}),
				" ",
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					style: {
						minWidth: 0,
						overflowWrap: "anywhere"
					},
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", {
							style: wrapStyle,
							children: scope.id
						}),
						" ",
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							style: mutedStyle,
							children: scope.description
						})
					]
				})
			]
		}, scope.id);
		if (needers.length === 0) return row;
		return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			style: { minWidth: 0 },
			children: [row, /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("small", {
				id: noteId,
				style: {
					...mutedStyle,
					display: "block",
					paddingLeft: grouped ? 26 : 0,
					overflowWrap: "anywhere"
				},
				children: ["needed by ", needers.join(", ")]
			})]
		}, scope.id);
	};
	if (layout === null) return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("fieldset", {
		style: {
			display: "grid",
			gap: "0.25rem",
			border: 0,
			padding: 0,
			minWidth: 0,
			overflowWrap: "anywhere"
		},
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("legend", { children: "Permissions" }), scopes.map((scope) => renderRow(scope, false))]
	});
	const pressed = offeredPresets.find((preset) => sameSelection(selected, preset.scopes));
	const plain = layout.filter((group) => !group.sensitive);
	const sensitive = layout.filter((group) => group.sensitive);
	const Chip = Badge ?? DefaultBadge;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		style: {
			display: "grid",
			gap: "1rem",
			minWidth: 0,
			overflowWrap: "anywhere"
		},
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: {
					display: "grid",
					gap: "0.25rem",
					minWidth: 0,
					overflowWrap: "anywhere"
				},
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: "Permissions" }), offeredPresets.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
					style: mutedStyle,
					children: "Start from a preset, then adjust any permission below. The credential stores exactly the permissions you tick."
				})]
			}),
			offeredPresets.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: {
					display: "grid",
					gap: "0.625rem",
					minWidth: 0
				},
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
					role: "group",
					"aria-label": "Presets",
					style: {
						display: "flex",
						flexWrap: "wrap",
						gap: "0.5rem"
					},
					children: offeredPresets.map((preset) => {
						const isPressed = pressed?.id === preset.id;
						return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
							type: "button",
							variant: isPressed ? "default" : "outline",
							"aria-pressed": isPressed,
							style: {
								height: "auto",
								minHeight: 44,
								minWidth: 0,
								maxWidth: "100%",
								overflowWrap: "anywhere",
								whiteSpace: "normal",
								textAlign: "left"
							},
							onClick: () => commit(withScopes([], preset.scopes, closed)),
							children: preset.label
						}, preset.id);
					})
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					"aria-live": "polite",
					style: {
						margin: 0,
						...mutedStyle,
						overflowWrap: "anywhere"
					},
					children: pressed ? pressed.description : "Custom selection. Pick a preset to replace it, or keep adjusting below."
				})]
			}),
			plain.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				style: gridStyle,
				children: plain.map((group) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("fieldset", {
					style: {
						...boxStyle,
						display: "grid",
						gridTemplateColumns: "minmax(0, 1fr)"
					},
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("legend", {
						style: {
							padding: "0 0.375rem",
							fontWeight: 600,
							overflowWrap: "anywhere"
						},
						children: group.label
					}), group.scopes.map((scope) => renderRow(scope, true))]
				}, group.id))
			}),
			sensitive.map((group) => {
				const ids = group.scopes.map((scope) => scope.id);
				const count = ids.filter((id) => chosen.has(id)).length;
				const state = count === 0 ? "none" : count === ids.length ? "all" : "some";
				const parentId = `${idPrefix}-group-${group.id}`;
				const listId = `${parentId}-scopes`;
				const isOpen = open[group.id] === true;
				const warning = group.description !== null && group.description !== "" ? group.description : null;
				return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("fieldset", {
					style: {
						...boxStyle,
						display: "grid",
						gridTemplateColumns: "minmax(0, 1fr)",
						gap: "0.375rem",
						paddingBottom: "0.875rem"
					},
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("legend", {
							style: {
								padding: "0 0.375rem",
								fontWeight: 600,
								display: "flex",
								alignItems: "center",
								gap: "0.5rem",
								maxWidth: "100%",
								minWidth: 0
							},
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: { overflowWrap: "anywhere" },
								children: group.label
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Chip, {
								style: {
									fontSize: 12,
									fontWeight: 500,
									border: "1px solid currentColor",
									borderRadius: 999,
									padding: "3px 8px",
									lineHeight: 1
								},
								children: "Sensitive"
							})]
						}),
						warning !== null && (() => {
							const content = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(lucide_react.TriangleAlert, {
								"aria-hidden": "true",
								size: 16,
								style: {
									flex: "none",
									marginTop: 2,
									...Alert ? {} : { color: "#d97706" }
								}
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
								style: {
									minWidth: 0,
									overflowWrap: "anywhere"
								},
								children: warning
							})] });
							const style = {
								margin: "0.25rem 0 0",
								display: "flex",
								gap: "0.5rem",
								alignItems: "flex-start"
							};
							return Alert ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Alert, {
								style,
								children: content
							}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
								style,
								children: content
							});
						})(),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", {
							htmlFor: parentId,
							style: {
								...touchRow,
								cursor: "pointer"
							},
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
									id: parentId,
									type: "checkbox",
									checked: state === "all",
									"aria-checked": state === "some" ? "mixed" : state === "all",
									ref: (element) => {
										if (element) element.indeterminate = state === "some";
									},
									onChange: () => commit(state === "all" ? withoutScopes(selected, ids, closed) : withScopes(selected, ids, closed)),
									style: {
										flex: "none",
										width: 16,
										height: 16,
										margin: "2px 0 0"
									}
								}),
								" ",
								/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
									style: {
										minWidth: 0,
										overflowWrap: "anywhere"
									},
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: group.label }),
										" ",
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											style: mutedStyle,
											children: state === "all" ? `All ${ids.length} ${group.label} permissions are selected.` : state === "some" ? `${count} of ${ids.length} ${group.label} permissions are selected.` : `Selects all ${ids.length} ${group.label} permissions.`
										})
									]
								})
							]
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Button, {
							type: "button",
							variant: "ghost",
							"aria-expanded": isOpen,
							"aria-controls": listId,
							style: {
								height: "auto",
								minHeight: 44,
								minWidth: 0,
								maxWidth: "100%",
								overflowWrap: "anywhere",
								whiteSpace: "normal",
								textAlign: "left"
							},
							onClick: () => setOpen((current) => ({
								...current,
								[group.id]: !isOpen
							})),
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)(lucide_react.ChevronRight, {
									"aria-hidden": "true",
									size: 16,
									style: {
										flex: "none",
										transition: "transform 120ms",
										transform: isOpen ? "rotate(90deg)" : "none"
									}
								}),
								isOpen ? "Hide" : "Adjust",
								" individual ",
								group.label,
								" permissions"
							]
						}) }),
						isOpen && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							id: listId,
							style: {
								...gridStyle,
								minWidth: 0,
								columnGap: "1.5rem",
								gap: "0 1.5rem",
								paddingLeft: "1.5rem",
								marginLeft: 7,
								borderLeft: "2px solid rgba(128, 128, 128, 0.35)"
							},
							children: group.scopes.map((scope) => renderRow(scope, true))
						})
					]
				}, group.id);
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: {
					borderTop: "1px solid rgba(128, 128, 128, 0.35)",
					paddingTop: "0.875rem",
					display: "grid",
					gap: "0.5rem"
				},
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					style: {
						margin: 0,
						fontWeight: 500
					},
					role: "status",
					children: selected.length === 0 ? "No permissions selected." : `This credential will request ${selected.length} ${selected.length === 1 ? "permission" : "permissions"}:`
				}), selected.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					style: {
						margin: 0,
						display: "flex",
						flexWrap: "wrap",
						gap: "0.375rem"
					},
					children: selected.map((id) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", {
						style: { overflowWrap: "anywhere" },
						children: id
					}, id))
				})]
			})
		]
	});
}
// src/visually-hidden.ts
const VISUALLY_HIDDEN = {
	position: "absolute",
	width: 1,
	height: 1,
	overflow: "hidden",
	clip: "rect(0 0 0 0)",
	whiteSpace: "nowrap"
};
// src/api-credentials-section.tsx
/**
* A person's credentials for apps that use the API: personal API tokens (for
* connectors that ask for a key) and OAuth apps (for connectors that run the
* authorization-code flow).
*
* Each secret arrives once, in the response that created it, and lives only
* in this component's memory; afterwards only the lists are reloaded, so it is
* never part of page props or browser history.
*/
function ApiCredentialsSection({ indexUrl, components, links = [], csrfToken, request, onSuccess, onError, layout = "stacked", headingLevel = 3 }) {
	const { Card, CardContent, CardDescription, CardHeader, CardTitle } = resolveAuthComponents(components);
	const [index, setIndex] = react.useState(null);
	const [issued, setIssued] = react.useState([]);
	const issuedKey = react.useRef(0);
	const addIssued = react.useCallback((credential) => {
		issuedKey.current += 1;
		const key = issuedKey.current;
		setIssued((current) => [...current, {
			key,
			credential
		}]);
	}, []);
	const [loadError, setLoadError] = react.useState(null);
	const onErrorRef = react.useRef(onError);
	onErrorRef.current = onError;
	const generation = react.useRef(0);
	const context = react.useRef({
		indexUrl,
		csrfToken,
		request
	});
	context.current = {
		indexUrl,
		csrfToken,
		request
	};
	const reload = react.useCallback(async () => {
		generation.current += 1;
		const mine = generation.current;
		const { indexUrl: url, csrfToken: token, request: send } = context.current;
		const result = await credentialRequest("GET", url, void 0, token, send);
		if (mine !== generation.current) return;
		if (result.ok) {
			setIndex(result.data);
			setLoadError(null);
		} else {
			setLoadError(result.message);
			onErrorRef.current?.("api-credentials", result.message);
		}
	}, []);
	react.useEffect(() => {
		setIndex(null);
		reload();
	}, [
		indexUrl,
		csrfToken,
		reload
	]);
	const shared = {
		components,
		csrfToken,
		request,
		onError,
		onSuccess,
		removeLocally: react.useCallback((list, id) => {
			setIndex((current) => current === null ? current : list === "tokens" ? {
				...current,
				tokens: current.tokens.filter((token) => token.id !== id)
			} : {
				...current,
				apps: current.apps.filter((app) => app.id !== id)
			});
		}, []),
		headingLevel
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(Card, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)(CardHeader, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(CardTitle, { children: "API access" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CardDescription, { children: "Connect apps that use the API. Register an OAuth app for apps that sign you in, or create an API token for apps that ask for a key. Each carries only the permissions you choose, and never more than your own access." })] }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(CardContent, { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		style: {
			display: "grid",
			gap: "1.5rem",
			minWidth: 0,
			overflowWrap: "anywhere"
		},
		children: [
			links.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("dl", {
				style: {
					display: "grid",
					gap: "0.5rem",
					minWidth: 0
				},
				children: links.map((link) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					style: { minWidth: 0 },
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("dt", { children: link.label }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("dd", {
						style: {
							margin: 0,
							overflowWrap: "anywhere"
						},
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", { children: link.url }),
							" ",
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)(CopyButton, {
								text: link.url,
								label: link.label,
								components
							})
						]
					})]
				}, link.label))
			}),
			issued.map(({ key, credential }) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(IssuedNotice, {
				issued: credential,
				components,
				onDismiss: () => setIssued((current) => current.filter((entry) => entry.key !== key))
			}, key)),
			loadError !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				role: "alert",
				children: loadError
			}),
			index !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [(index.issue_token_href === null || index.register_app_href === null) && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				role: "status",
				children: "Creating new credentials is unavailable right now. You can still revoke existing ones."
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				"data-layout": layout,
				style: layout === "columns" ? {
					display: "grid",
					gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 460px), 1fr))",
					gap: "1.5rem",
					alignItems: "start",
					minWidth: 0
				} : {
					display: "grid",
					gridTemplateColumns: "minmax(0, 1fr)",
					gap: "1.5rem",
					minWidth: 0
				},
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(TokenSection, {
					index,
					...shared,
					onIssued: addIssued,
					reload
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(AppSection, {
					index,
					...shared,
					onIssued: addIssued,
					reload
				})]
			})] })
		]
	}) })] });
}
function TokenSection({ index, components, csrfToken, request, onIssued, reload, onSuccess, onError, removeLocally, headingLevel }) {
	const Heading = `h${headingLevel}`;
	const { Button, Input, Label, RadioGroup } = resolveAuthComponents(components);
	const [name, setName] = react.useState("");
	const [scopes, setScopes] = react.useState([]);
	const [lifetime, setLifetime] = react.useState(index.token_lifetimes[0] ?? "");
	const tokenScopes = react.useMemo(() => [...index.token_scopes ?? index.scopes, ...index.token_connection_scopes ?? []], [
		index.token_scopes,
		index.scopes,
		index.token_connection_scopes
	]);
	const connectionIds = new Set((index.token_connection_scopes ?? []).map((scope) => scope.id));
	const lifetimes = index.connection_token_lifetimes && index.connection_token_lifetimes.length > 0 && scopes.some((id) => connectionIds.has(id)) ? index.connection_token_lifetimes : index.token_lifetimes;
	const effectiveLifetime = lifetimes.includes(lifetime) ? lifetime : lifetimes[0] ?? "";
	const [busy, setBusy] = react.useState(false);
	const [error, setError] = react.useState(null);
	async function create(event) {
		event.preventDefault();
		if (index.issue_token_href === null) return;
		setBusy(true);
		const result = await credentialRequest("POST", index.issue_token_href, {
			name,
			scopes,
			lifetime: effectiveLifetime
		}, csrfToken, request);
		setBusy(false);
		if (!result.ok) {
			setError(result.message);
			onError?.("api-tokens", result.message);
			return;
		}
		setError(null);
		setName("");
		setScopes([]);
		onIssued(result.data);
		onSuccess?.("API token created.");
		await reload();
	}
	const [pending, setPending] = react.useState([]);
	const [list, keepFocus] = useListFocus(index.tokens);
	async function revoke(token) {
		if (pending.includes(token.id)) return;
		setPending((current) => [...current, token.id]);
		const result = await credentialRequest("DELETE", token.revoke_href, void 0, csrfToken, request);
		if (!result.ok) {
			setPending((current) => current.filter((id) => id !== token.id));
			setError(result.message);
			onError?.("api-tokens", result.message);
			return;
		}
		setError(null);
		keepFocus();
		removeLocally("tokens", token.id);
		onSuccess?.("API token revoked.");
		await reload();
		setPending((current) => current.filter((id) => id !== token.id));
	}
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		style: {
			display: "grid",
			gap: "0.75rem",
			minWidth: 0
		},
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Heading, { children: "API tokens" }),
			index.issue_token_href !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
				onSubmit: create,
				style: {
					display: "grid",
					gap: "0.75rem",
					minWidth: 0
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: {
							display: "grid",
							gap: "0.25rem"
						},
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Label, {
							htmlFor: "api-token-name",
							children: "Token name"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Input, {
							id: "api-token-name",
							value: name,
							maxLength: 120,
							onChange: (event) => setName(event.target.value)
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ScopePicker, {
						idPrefix: "api-token-scope",
						scopes: tokenScopes,
						groups: index.token_scope_groups ?? index.scope_groups,
						presets: index.token_scope_presets ?? index.scope_presets,
						implications: index.token_scope_implications ?? index.scope_implications,
						selected: scopes,
						onChange: setScopes,
						components
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("fieldset", {
						style: {
							display: "grid",
							gap: "0.25rem",
							border: 0,
							padding: 0
						},
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("legend", { children: "Expires after" }), RadioGroup ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(RadioGroup, {
							name: "api-token-lifetime",
							value: effectiveLifetime,
							onValueChange: setLifetime,
							options: lifetimes.map((spec) => ({
								value: spec,
								label: describeDuration(spec)
							}))
						}) : lifetimes.map((spec) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", { children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
								type: "radio",
								name: "api-token-lifetime",
								checked: effectiveLifetime === spec,
								onChange: () => setLifetime(spec)
							}),
							" ",
							describeDuration(spec)
						] }, spec))]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
						type: "submit",
						disabled: busy || name.trim() === "" || scopes.length === 0 || effectiveLifetime === "",
						children: "Create API token"
					}) })
				]
			}),
			error !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				role: "alert",
				children: error
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
				ref: list,
				tabIndex: -1,
				role: "list",
				"aria-label": "API tokens",
				style: {
					display: "grid",
					gap: "0.5rem",
					listStyle: "none",
					padding: 0,
					margin: 0,
					minWidth: 0
				},
				children: index.tokens.map((token) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
					style: {
						minWidth: 0,
						overflowWrap: "anywhere"
					},
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: token.name }),
						" · ",
						token.scopes.join(", "),
						token.connection === true && /* @__PURE__ */ (0, react_jsx_runtime.jsx)(react_jsx_runtime.Fragment, { children: " · MCP connection" }),
						token.expires_at !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [" · expires ", new Date(token.expires_at).toLocaleString()] }),
						" ",
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
							type: "button",
							"aria-label": `Revoke ${token.name}`,
							disabled: pending.includes(token.id),
							onClick: () => void revoke(token),
							children: "Revoke"
						})
					]
				}, token.id))
			})
		]
	});
}
function AppSection({ index, components, csrfToken, request, onIssued, reload, onSuccess, onError, removeLocally, headingLevel }) {
	const Heading = `h${headingLevel}`;
	const { Button, Input, Label, Textarea, RadioGroup } = resolveAuthComponents(components);
	const [name, setName] = react.useState("");
	const [redirects, setRedirects] = react.useState("");
	const [confidential, setConfidential] = react.useState(true);
	const [scopes, setScopes] = react.useState([]);
	const [busy, setBusy] = react.useState(false);
	const [error, setError] = react.useState(null);
	const redirectUris = redirects.split("\n").map((line) => line.trim()).filter((line) => line !== "");
	async function register(event) {
		event.preventDefault();
		if (index.register_app_href === null) return;
		setBusy(true);
		const result = await credentialRequest("POST", index.register_app_href, {
			name,
			redirect_uris: redirectUris,
			confidential,
			scopes
		}, csrfToken, request);
		setBusy(false);
		if (!result.ok) {
			setError(result.message);
			onError?.("oauth-apps", result.message);
			return;
		}
		setError(null);
		setName("");
		setRedirects("");
		setScopes([]);
		onIssued(result.data);
		onSuccess?.("OAuth app registered.");
		await reload();
	}
	const [pending, setPending] = react.useState([]);
	const [list, keepFocus] = useListFocus(index.apps);
	async function remove(app) {
		if (pending.includes(app.id)) return;
		setPending((current) => [...current, app.id]);
		const result = await credentialRequest("DELETE", app.delete_href, void 0, csrfToken, request);
		if (!result.ok) {
			setPending((current) => current.filter((id) => id !== app.id));
			setError(result.message);
			onError?.("oauth-apps", result.message);
			return;
		}
		setError(null);
		keepFocus();
		removeLocally("apps", app.id);
		onSuccess?.("OAuth app deleted and its tokens revoked.");
		await reload();
		setPending((current) => current.filter((id) => id !== app.id));
	}
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		style: {
			display: "grid",
			gap: "0.75rem",
			minWidth: 0
		},
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Heading, { children: "OAuth apps" }),
			index.register_app_href !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
				onSubmit: register,
				style: {
					display: "grid",
					gap: "0.75rem",
					minWidth: 0
				},
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: {
							display: "grid",
							gap: "0.25rem"
						},
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Label, {
							htmlFor: "oauth-app-name",
							children: "App name"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Input, {
							id: "oauth-app-name",
							value: name,
							maxLength: 120,
							onChange: (event) => setName(event.target.value)
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						style: {
							display: "grid",
							gap: "0.25rem"
						},
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Label, {
							htmlFor: "oauth-app-redirects",
							children: "Redirect URIs (one per line)"
						}), Textarea ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Textarea, {
							id: "oauth-app-redirects",
							rows: 3,
							value: redirects,
							onChange: (event) => setRedirects(event.target.value)
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("textarea", {
							id: "oauth-app-redirects",
							rows: 3,
							value: redirects,
							onChange: (event) => setRedirects(event.target.value)
						})]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("fieldset", {
						style: {
							display: "grid",
							gap: "0.25rem",
							border: 0,
							padding: 0
						},
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("legend", { children: "Client type" }), RadioGroup ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(RadioGroup, {
							name: "oauth-app-type",
							value: confidential ? "confidential" : "public",
							onValueChange: (value) => setConfidential(value === "confidential"),
							options: [{
								value: "confidential",
								label: "Confidential: the app keeps a client secret on its server"
							}, {
								value: "public",
								label: "Public: no secret, PKCE only"
							}]
						}) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							type: "radio",
							name: "oauth-app-type",
							checked: confidential,
							onChange: () => setConfidential(true)
						}), " Confidential: the app keeps a client secret on its server"] }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
							type: "radio",
							name: "oauth-app-type",
							checked: !confidential,
							onChange: () => setConfidential(false)
						}), " Public: no secret, PKCE only"] })] })]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(ScopePicker, {
						idPrefix: "oauth-app-scope",
						scopes: index.scopes,
						groups: index.scope_groups,
						presets: index.scope_presets,
						implications: index.scope_implications,
						selected: scopes,
						onChange: setScopes,
						components
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
						type: "submit",
						disabled: busy || name.trim() === "" || redirectUris.length === 0 || scopes.length === 0,
						children: "Register OAuth app"
					}) })
				]
			}),
			error !== null && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				role: "alert",
				children: error
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
				ref: list,
				tabIndex: -1,
				role: "list",
				"aria-label": "OAuth apps",
				style: {
					display: "grid",
					gap: "0.5rem",
					listStyle: "none",
					padding: 0,
					margin: 0,
					minWidth: 0
				},
				children: index.apps.map((app) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
					style: {
						minWidth: 0,
						overflowWrap: "anywhere"
					},
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: app.name }),
						" · client ID ",
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", { children: app.id }),
						" · ",
						app.confidential ? "confidential" : "public",
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("br", {}),
						app.redirect_uris.join(", "),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("br", {}),
						"May request: ",
						app.scopes.join(", "),
						" ",
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
							type: "button",
							"aria-label": `Delete ${app.name}`,
							disabled: pending.includes(app.id),
							onClick: () => void remove(app),
							children: "Delete"
						})
					]
				}, app.id))
			})
		]
	});
}
/** After a row is removed with its focused button, moves the focus to the list instead of losing it. */
function useListFocus(rows) {
	const list = react.useRef(null);
	const removed = react.useRef(false);
	react.useEffect(() => {
		if (!removed.current) return;
		removed.current = false;
		if (isFocusLost()) list.current?.focus();
	}, [rows]);
	return [list, () => {
		removed.current = true;
	}];
}
function IssuedNotice({ issued, components, onDismiss }) {
	const { Button } = resolveAuthComponents(components);
	const values = issued.kind === "token" ? [{
		label: "API token",
		url: issued.token
	}] : [{
		label: "Client ID",
		url: issued.client_id
	}, ...issued.client_secret !== null ? [{
		label: "Client secret",
		url: issued.client_secret
	}] : []];
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		style: {
			display: "grid",
			gap: "0.5rem",
			minWidth: 0
		},
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
				role: "status",
				style: { overflowWrap: "anywhere" },
				children: [issued.kind === "token" ? `API token “${issued.name}” created.` : `OAuth app “${issued.name}” registered.`, " Copy it now: it will not be shown again."]
			}),
			values.map((value) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				style: {
					minWidth: 0,
					overflowWrap: "anywhere"
				},
				children: [
					value.label,
					": ",
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", { children: value.url }),
					" ",
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)(CopyButton, {
						text: value.url,
						label: value.label,
						components
					})
				]
			}, value.label)),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
				type: "button",
				onClick: onDismiss,
				children: "Done"
			}) })
		]
	});
}
function CopyButton({ text, label, components }) {
	const { Button } = resolveAuthComponents(components);
	const [state, setState] = react.useState("idle");
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
		type: "button",
		"aria-label": `${state === "copied" ? "Copied" : "Copy"} ${label}`,
		onClick: async () => {
			setState("idle");
			if (typeof navigator === "undefined" || typeof navigator.clipboard?.writeText !== "function") {
				setState("failed");
				return;
			}
			try {
				await navigator.clipboard.writeText(text);
				setState("copied");
			} catch {
				setState("failed");
			}
		},
		children: state === "copied" ? "Copied" : "Copy"
	}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
		role: "status",
		children: [state === "copied" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
			style: VISUALLY_HIDDEN,
			children: [label, " copied"]
		}), state === "failed" && " Copying is unavailable here; select the text and copy it manually."]
	})] });
}
/** PT4H → "4 hours", P30D → "30 days", P1Y → "1 year". Unknown shapes are shown as given. */
function describeDuration(spec) {
	const match = /^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(spec);
	if (!match) return spec;
	const units = [
		"year",
		"month",
		"week",
		"day",
		"hour",
		"minute"
	];
	const parts = match.slice(1).map((value, position) => value ? `${Number(value)} ${units[position]}${Number(value) === 1 ? "" : "s"}` : null).filter((part) => part !== null);
	return parts.length > 0 ? parts.join(" ") : spec;
}
async function credentialRequest(method, url, body, csrfToken, request) {
	if (request !== void 0) {
		let result;
		try {
			result = await request(method, url, body);
		} catch {
			return {
				ok: false,
				status: 0,
				message: "The server could not be reached. Check the connection and try again."
			};
		}
		return result.ok ? {
			ok: true,
			status: result.status,
			data: unwrapData(result.payload)
		} : result;
	}
	let response;
	try {
		response = await fetch(url, {
			method,
			credentials: "same-origin",
			headers: {
				Accept: "application/json",
				...body !== void 0 ? { "Content-Type": "application/json" } : {},
				...method !== "GET" ? { "X-CSRF-TOKEN": getCsrfToken(csrfToken) } : {}
			},
			body: body !== void 0 ? JSON.stringify(body) : void 0
		});
	} catch {
		return {
			ok: false,
			status: 0,
			message: "The server could not be reached. Check the connection and try again."
		};
	}
	const payload = await response.json().catch(() => null);
	if (response.ok) return {
		ok: true,
		status: response.status,
		data: unwrapData(payload)
	};
	return {
		ok: false,
		status: response.status,
		message: refusalMessage(response.status, payload)
	};
}
function unwrapData(payload) {
	return typeof payload === "object" && payload !== null && "data" in payload ? payload.data : payload;
}
function refusalMessage(status, payload) {
	if (status === 401 || status === 419) return "Your session has expired. Reload the page and sign in again.";
	if (typeof payload === "object" && payload !== null) {
		const errors = payload.errors;
		if (errors && typeof errors === "object") {
			const first = Object.values(errors)[0];
			if (Array.isArray(first) && typeof first[0] === "string") return first[0];
		}
		const message = payload.message;
		if (typeof message === "string" && message !== "") return message;
	}
	if (status === 403) return "You do not have permission to do that.";
	if (status === 404) return "That credential no longer exists, or creating credentials is unavailable right now.";
	return "That action could not be completed.";
}
// src/auth-browser-help.tsx
const AUTOMATED_AGENTS = /HeadlessChrome|PhantomJS|Prerender|Google-Safety|BingPreview|Barracuda|Mimecast|Proofpoint|SkypeUriPreview/i;
const IN_APP_BROWSERS = [
	[/FBAN\/Messenger|MessengerForiOS|MessengerLite/, "Messenger"],
	[/Instagram/, "Instagram"],
	[/FBAN|FBAV|FB_IAB|FBIOS/, "Facebook"],
	[/LinkedInApp/, "LinkedIn"],
	[/Snapchat/, "Snapchat"],
	[/Pinterest/, "Pinterest"],
	[/musical_ly|BytedanceWebview|TikTok/, "TikTok"],
	[/MicroMessenger/, "WeChat"],
	[/\bLine\//, "LINE"],
	[/\bTwitter\b/, "X"],
	[/\bGSA\//, "Google"],
	[/Android.*;\s?wv\)/, void 0]
];
const IOS_WEBVIEW = /(?:iPhone|iPod|iPad).*AppleWebKit(?!.*Safari\/)/;
/** Read the current browser's environment. Returns `{}` during server rendering. */
function readAuthBrowserEnvironment() {
	if (typeof window === "undefined" || typeof navigator === "undefined") return {};
	const environment = {
		userAgent: navigator.userAgent,
		webdriver: navigator.webdriver === true,
		cookieEnabled: navigator.cookieEnabled
	};
	try {
		environment.framed = window.self !== window.top;
	} catch {
		environment.framed = true;
	}
	environment.cookiesWritable = probeCookies();
	try {
		environment.standalone = navigator.standalone === true || typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches;
	} catch {
		environment.standalone = false;
	}
	try {
		const key = "__bwh_auth_storage_probe";
		window.localStorage.setItem(key, "1");
		window.localStorage.removeItem(key);
		environment.storageAvailable = true;
	} catch {
		environment.storageAvailable = false;
	}
	return environment;
}
function probeCookies() {
	if (typeof document === "undefined") return true;
	const name = "__bwh_auth_cookie_probe";
	const secure = typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : "";
	try {
		document.cookie = `${name}=1; path=/; SameSite=Lax${secure}`;
		const written = document.cookie.split(";").some((part) => part.trim() === `${name}=1`);
		document.cookie = `${name}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax${secure}`;
		return written;
	} catch {
		return false;
	}
}
/** Name the conditions in `environment` that are likely to break sign-in, most fundamental first. */
function detectAuthBrowserIssues(environment = readAuthBrowserEnvironment()) {
	const issues = [];
	const userAgent = environment.userAgent ?? "";
	if (environment.webdriver === true || AUTOMATED_AGENTS.test(userAgent)) issues.push({ kind: "automated" });
	if (environment.framed === true) issues.push({ kind: "framed" });
	const inApp = IN_APP_BROWSERS.find(([pattern]) => pattern.test(userAgent));
	if (inApp) issues.push(inApp[1] === void 0 ? { kind: "in-app-browser" } : {
		kind: "in-app-browser",
		app: inApp[1]
	});
	else if (environment.standalone !== true && IOS_WEBVIEW.test(userAgent)) issues.push({ kind: "in-app-browser" });
	if (environment.cookieEnabled === false || environment.cookiesWritable === false) issues.push({ kind: "cookies-disabled" });
	if (environment.storageAvailable === false) issues.push({ kind: "storage-unavailable" });
	return issues;
}
function defaultCopy(issue) {
	switch (issue.kind) {
		case "automated": return {
			title: "This page was opened automatically",
			body: "Email security scanners and link previews can open sign-in links before you do, which may use them up. If your link no longer works, request a new one and open it yourself."
		};
		case "framed": return {
			title: "This page is shown inside another page",
			body: "Signing in may not work in a preview or embedded view. Open this page in its own browser tab."
		};
		case "in-app-browser": return {
			title: issue.app ? `You are using ${issue.app}'s built-in browser` : "You are using an in-app browser",
			body: "Signing in may not work here, and you may not stay signed in. Open this page in your usual browser: use the app's menu and choose to open in the browser, or copy the link and paste it there."
		};
		case "cookies-disabled": return {
			title: "Cookies are blocked",
			body: "Signing in needs cookies for this site. Allow cookies in your browser settings, then reload this page."
		};
		case "storage-unavailable": return {
			title: "This browser is blocking site storage",
			body: "Some sign-in steps may not work in a private or restricted window. If you have trouble, try a regular browser window."
		};
	}
}
/**
* Guidance for browsers and contexts that commonly break sign-in links and flows.
*
* Detection runs after mount, so server rendering and the first client render show
* nothing and hydrate identically. Nothing renders when no issue applies.
*/
function AuthBrowserHelp({ components, issues: givenIssues, environment, ignore = [], messages = {}, url, className, onDetect }) {
	if (!components?.Button) throw new Error("bwh-auth requires an injected Button component");
	const { Button, Alert } = components;
	const [detected, setDetected] = react.useState([]);
	const [copyState, setCopyState] = react.useState("idle");
	const onDetectRef = react.useRef(onDetect);
	onDetectRef.current = onDetect;
	const environmentKey = environment ? JSON.stringify(environment) : "";
	react.useEffect(() => {
		if (givenIssues !== void 0) return;
		const found = detectAuthBrowserIssues(environment ?? readAuthBrowserEnvironment());
		setDetected(found);
		onDetectRef.current?.(found);
	}, [givenIssues === void 0, environmentKey]);
	const shown = (givenIssues ?? detected).filter((issue) => !ignore.includes(issue.kind));
	if (shown.length === 0) return null;
	function targetUrl() {
		return url ?? (typeof window !== "undefined" ? window.location.href : "");
	}
	async function copyLink() {
		try {
			await navigator.clipboard.writeText(targetUrl());
			setCopyState("copied");
		} catch {
			setCopyState("failed");
		}
	}
	function action(issue) {
		switch (issue.kind) {
			case "framed": return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
				type: "button",
				variant: "outline",
				size: "sm",
				onClick: () => window.open(targetUrl(), "_blank", "noopener,noreferrer"),
				children: "Open in a new tab"
			});
			case "in-app-browser": return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
				type: "button",
				variant: "outline",
				size: "sm",
				onClick: () => void copyLink(),
				children: copyState === "copied" ? "Link copied" : "Copy link"
			}), copyState === "failed" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				className: "text-sm",
				children: "Copying was blocked. Copy the address from the address bar instead."
			}) : null] });
			case "cookies-disabled": return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
				type: "button",
				variant: "outline",
				size: "sm",
				onClick: () => window.location.reload(),
				children: "Reload"
			});
			default: return null;
		}
	}
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
		className: className ?? "space-y-3",
		"data-auth-browser-help": "",
		children: shown.map((issue) => {
			const fallback = defaultCopy(issue);
			const override = messages[issue.kind];
			const copy = {
				title: override?.title ?? fallback.title,
				body: override?.body ?? fallback.body
			};
			const content = /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "space-y-2",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "font-medium",
						children: copy.title
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "text-sm",
						children: copy.body
					}),
					action(issue)
				]
			});
			return Alert ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Alert, {
				"data-issue": issue.kind,
				children: content
			}, issue.kind) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				role: "status",
				"data-issue": issue.kind,
				children: content
			}, issue.kind);
		})
	});
}
// src/sign-in-history.tsx
/** The events `SignInHistory` shows by default: sign-in attempts and their second factor. */
const SIGN_IN_AUDIT_EVENTS = [
	"login_succeeded",
	"login_failed",
	"login_blocked",
	"passkey_login_succeeded",
	"passkey_login_failed",
	"two_factor_succeeded",
	"two_factor_failed",
	"two_factor_reported_suspicious"
];
const DEFAULT_EVENT_LABELS = {
	login_succeeded: "Signed in",
	login_failed: "Sign-in failed",
	login_blocked: "Sign-in blocked",
	logged_out: "Signed out",
	two_factor_challenge_created: "Verification code sent",
	two_factor_succeeded: "Verification code accepted",
	two_factor_failed: "Verification code rejected",
	two_factor_reported_suspicious: "Reported as not me",
	passkey_registered: "Passkey added",
	passkey_deleted: "Passkey removed",
	passkey_login_succeeded: "Signed in with a passkey",
	passkey_login_failed: "Passkey sign-in failed",
	password_reset_requested: "Password reset requested",
	password_reset_completed: "Password reset",
	password_changed: "Password changed"
};
const DEFAULT_METHOD_LABELS = {
	password: "Password",
	passkey: "Passkey",
	two_factor: "Email code"
};
function isNullableString(value) {
	return value === null || typeof value === "string";
}
function parseEntry(value) {
	if (typeof value !== "object" || value === null) return null;
	const row = value;
	if (typeof row.id !== "number" || typeof row.event !== "string") return null;
	const metadata = typeof row.metadata === "object" && row.metadata !== null && !Array.isArray(row.metadata) ? row.metadata : null;
	const location = typeof row.location === "string" ? row.location : typeof metadata?.location === "string" ? metadata.location : null;
	return {
		id: row.id,
		user_id: typeof row.user_id === "number" ? row.user_id : null,
		acting_user_id: typeof row.acting_user_id === "number" ? row.acting_user_id : null,
		email: isNullableString(row.email) ? row.email : null,
		event: row.event,
		auth_method: isNullableString(row.auth_method) ? row.auth_method : null,
		succeeded: row.succeeded === true || row.succeeded === 1,
		reason: isNullableString(row.reason) ? row.reason : null,
		ip_address: isNullableString(row.ip_address) ? row.ip_address : null,
		user_agent: isNullableString(row.user_agent) ? row.user_agent : null,
		session_id: isNullableString(row.session_id) ? row.session_id : null,
		is_suspicious: row.is_suspicious === true || row.is_suspicious === 1,
		metadata,
		created_at: isNullableString(row.created_at) ? row.created_at : null,
		updated_at: isNullableString(row.updated_at) ? row.updated_at : null,
		location
	};
}
/**
* Validate an audit-log response into a page that is safe to render, or `null` if it is not one.
* Malformed rows are dropped rather than failing the whole page.
*/
function parseAuthAuditLogPage(payload) {
	if (typeof payload !== "object" || payload === null || !Array.isArray(payload.data)) return null;
	const page = payload;
	const data = page.data.flatMap((row) => {
		const entry = parseEntry(row);
		return entry === null ? [] : [entry];
	});
	const number = (value, fallback) => typeof value === "number" && Number.isFinite(value) ? value : fallback;
	const currentPage = number(page.current_page, 1);
	return {
		current_page: currentPage,
		data,
		last_page: number(page.last_page, currentPage),
		per_page: number(page.per_page, data.length),
		total: number(page.total, data.length),
		from: typeof page.from === "number" ? page.from : null,
		to: typeof page.to === "number" ? page.to : null,
		next_page_url: typeof page.next_page_url === "string" ? page.next_page_url : null,
		prev_page_url: typeof page.prev_page_url === "string" ? page.prev_page_url : null
	};
}
function withQuery(url, params) {
	const query = new URLSearchParams(params).toString();
	const hashIndex = url.indexOf("#");
	const base = hashIndex === -1 ? url : url.slice(0, hashIndex);
	return `${base}${base.includes("?") ? "&" : "?"}${query}`;
}
function refusal(status, payload) {
	if (status === 401 || status === 419) return "Your session has expired. Reload the page and sign in again.";
	if (status === 404) return "Sign-in history is not available.";
	if (status === 403) return "You do not have permission to view this sign-in history.";
	const message = typeof payload === "object" && payload !== null ? payload.message : void 0;
	return typeof message === "string" && message !== "" ? message : "Sign-in history could not be loaded.";
}
async function loadPage(url, request) {
	const unreachable = "The server could not be reached. Check the connection and try again.";
	let status;
	let payload;
	if (request) {
		let result;
		try {
			result = await request(url);
		} catch {
			return {
				ok: false,
				message: unreachable
			};
		}
		if (!result.ok) return {
			ok: false,
			message: result.message
		};
		status = result.status;
		payload = result.payload;
	} else {
		let response;
		try {
			response = await fetch(url, {
				method: "GET",
				credentials: "same-origin",
				headers: {
					Accept: "application/json",
					"X-Requested-With": "XMLHttpRequest"
				}
			});
		} catch {
			return {
				ok: false,
				message: unreachable
			};
		}
		status = response.status;
		payload = await response.json().catch(() => null);
		if (!response.ok) return {
			ok: false,
			message: refusal(status, payload)
		};
	}
	const page = parseAuthAuditLogPage(payload);
	return page === null ? {
		ok: false,
		message: "The server returned an unexpected response. Please try again."
	} : {
		ok: true,
		page
	};
}
function defaultFormatTime$1(iso) {
	const date = new Date(iso);
	return Number.isNaN(date.getTime()) ? iso : date.toLocaleString();
}
/**
* The signed-in person's recent sign-in activity, read from auth-laravel's audit-log
* endpoint (`GET /api/auth/audit-log`, enabled by `bherila-auth.audit.routes_enabled`,
* session-authenticated). Newest first, with "Load more" for older pages.
*/
function SignInHistory({ components, url = "/api/auth/audit-log", perPage = 20, events = SIGN_IN_AUDIT_EVENTS, request, formatTime = defaultFormatTime$1, eventLabels = {}, methodLabels = {}, emptyMessage = "No sign-in activity yet.", label = "Sign-in history", className, onError }) {
	if (!components?.Button) throw new Error("bwh-auth requires an injected Button component");
	const { Button, Alert, Badge } = components;
	const [rows, setRows] = react.useState([]);
	const [page, setPage] = react.useState(null);
	const [loading, setLoading] = react.useState(true);
	const [error, setError] = react.useState(null);
	const size = Math.min(Math.max(Math.trunc(perPage) || 20, 1), 100);
	const generation = react.useRef(0);
	const context = react.useRef({
		request,
		onError
	});
	context.current = {
		request,
		onError
	};
	const load = react.useCallback(async (pageNumber) => {
		generation.current += 1;
		const mine = generation.current;
		setLoading(true);
		setError(null);
		const result = await loadPage(withQuery(url, {
			per_page: String(size),
			page: String(pageNumber)
		}), context.current.request);
		if (mine !== generation.current) return;
		setLoading(false);
		if (!result.ok) {
			setError(result.message);
			context.current.onError?.(result.message);
			return;
		}
		setPage(result.page);
		setRows((current) => {
			if (pageNumber === 1) return result.page.data;
			const seen = new Set(current.map((row) => row.id));
			return [...current, ...result.page.data.filter((row) => !seen.has(row.id))];
		});
	}, [url, size]);
	react.useEffect(() => {
		setRows([]);
		setPage(null);
		load(1);
		return () => {
			generation.current += 1;
		};
	}, [load]);
	const shown = events === "all" ? rows : rows.filter((row) => events.includes(row.event));
	const showLocation = shown.some((row) => row.location);
	const hasMore = page !== null && page.current_page < page.last_page;
	const nextPage = page === null ? 1 : page.current_page + 1;
	const tag = (text, kind) => Badge ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Badge, {
		"data-kind": kind,
		children: text
	}) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		"data-kind": kind,
		children: text
	});
	const errorView = error === null ? null : Alert ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Alert, { children: error }) : /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
		role: "alert",
		children: error
	});
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: className ?? "space-y-3",
		children: [
			page === null && loading ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
				role: "status",
				children: "Loading sign-in history..."
			}) : null,
			page !== null && shown.length === 0 && !hasMore ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: emptyMessage }) : null,
			shown.length > 0 ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "overflow-x-auto",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("table", {
					className: "w-full text-sm",
					"aria-label": label,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("thead", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tr", { children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", {
							scope: "col",
							className: "text-left",
							children: "Time"
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", {
							scope: "col",
							className: "text-left",
							children: "Activity"
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", {
							scope: "col",
							className: "text-left",
							children: "Method"
						}),
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", {
							scope: "col",
							className: "text-left",
							children: "IP address"
						}),
						showLocation ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", {
							scope: "col",
							className: "text-left",
							children: "Location"
						}) : null,
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("th", {
							scope: "col",
							className: "text-left",
							children: "Result"
						})
					] }) }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("tbody", { children: shown.map((row) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("tr", {
						"data-event": row.event,
						children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: row.created_at ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("time", {
								dateTime: row.created_at,
								children: formatTime(row.created_at)
							}) : "—" }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: eventLabels[row.event] ?? DEFAULT_EVENT_LABELS[row.event] ?? row.event }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: row.auth_method ? methodLabels[row.auth_method] ?? DEFAULT_METHOD_LABELS[row.auth_method] ?? row.auth_method : "—" }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: row.ip_address ?? "—" }),
							showLocation ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: row.location ?? "—" }) : null,
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("td", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
								className: "inline-flex flex-wrap gap-1",
								children: [row.event === "login_blocked" ? tag("Blocked", "blocked") : tag(row.succeeded ? "Succeeded" : "Failed", row.succeeded ? "succeeded" : "failed"), row.is_suspicious ? tag("Flagged", "suspicious") : null]
							}) })
						]
					}, row.id)) })]
				})
			}) : null,
			errorView,
			error !== null ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
				type: "button",
				variant: "outline",
				size: "sm",
				onClick: () => void load(nextPage),
				children: "Try again"
			}) : hasMore ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
				type: "button",
				variant: "outline",
				size: "sm",
				disabled: loading,
				onClick: () => void load(nextPage),
				children: loading ? "Loading..." : "Load more"
			}) : null
		]
	});
}
// src/view-as-banner.tsx
/**
* Validate a server-sent view-as payload, or `null` when it is absent or not one. Use it on the
* value the application shares with the page (Inertia props, a JSON script tag) before rendering.
*/
function viewAsContextFrom(value) {
	if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
	const { actor_name, user_name, reason, expires_at, read_only, sign_out_url, sign_out_method } = value;
	if (typeof actor_name !== "string" || actor_name.trim() === "" || typeof reason !== "string" || typeof expires_at !== "string" || Number.isNaN(Date.parse(expires_at)) || typeof sign_out_url !== "string" || safeFormAction(sign_out_url) === null || sign_out_method !== void 0 && typeof sign_out_method !== "string" || user_name !== void 0 && user_name !== null && typeof user_name !== "string" || read_only !== void 0 && typeof read_only !== "boolean") return null;
	return {
		actor_name,
		...user_name === void 0 ? {} : { user_name: typeof user_name === "string" && user_name.trim() !== "" ? user_name : null },
		reason,
		expires_at,
		...read_only === void 0 ? {} : { read_only },
		sign_out_url,
		...sign_out_method === void 0 ? {} : { sign_out_method }
	};
}
const DEFAULT_COPY = {
	label: "Viewing as another person",
	title: (personName) => personName ? `You're viewing as ${personName}` : "You're viewing as another person",
	viewedBy: (actorName) => `Opened by ${actorName}`,
	reason: (reason) => `Reason: ${reason}`,
	readOnly: "Read-only: nothing you do here is saved or sent.",
	endsIn: (remaining, at) => at ? `Ends in ${remaining} · ${at}` : `Ends in ${remaining}`,
	endingSoon: "Less than two minutes left.",
	ended: "This view has ended. Your next page load returns you to the identity provider.",
	stopLabel: "Stop viewing as",
	stoppingLabel: "Stopping…"
};
/** The last stretch before the deadline, when the banner carries `data-ending-soon`. */
const VIEW_AS_ENDING_SOON_MS = 12e4;
function defaultFormatTime(deadline) {
	return deadline.toLocaleTimeString([], {
		hour: "numeric",
		minute: "2-digit"
	});
}
/**
* A form action that cannot execute script: a same-origin path, or an http(s) URL. A path that a
* browser would read as protocol-relative (`//host`, `/\host`) is refused.
*/
function safeFormAction(url) {
	if (/^\/(?![/\\])/.test(url)) return url;
	try {
		const parsed = new URL(url);
		return parsed.protocol === "https:" || parsed.protocol === "http:" ? url : null;
	} catch {
		return null;
	}
}
/** `m:ss`, or `h:mm:ss` from an hour up. */
function formatViewAsRemaining(milliseconds) {
	const total = Math.max(0, Math.ceil(milliseconds / 1e3));
	const hours = Math.floor(total / 3600);
	const minutes = Math.floor(total % 3600 / 60);
	const seconds = String(total % 60).padStart(2, "0");
	return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}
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
function ViewAsBanner({ components, viewAs, personName, csrfToken, copy = {}, className, onExpire, now = Date.now, formatTime = defaultFormatTime }) {
	if (!components?.Button) throw new Error("bwh-auth requires an injected Button component");
	const { Button } = components;
	const text = {
		...DEFAULT_COPY,
		...copy
	};
	const [clock, setClock] = react.useState(null);
	const [token, setToken] = react.useState(csrfToken ?? "");
	const [stopping, setStopping] = react.useState(false);
	const submitted = react.useRef(false);
	const expiredNotified = react.useRef(false);
	const onExpireRef = react.useRef(onExpire);
	onExpireRef.current = onExpire;
	const nowRef = react.useRef(now);
	nowRef.current = now;
	const deadline = viewAs ? Date.parse(viewAs.expires_at) : NaN;
	const active = viewAs !== null && viewAs !== void 0;
	react.useEffect(() => {
		if (!active) return;
		setToken(getCsrfToken(csrfToken));
	}, [active, csrfToken]);
	react.useEffect(() => {
		if (!active || Number.isNaN(deadline)) return;
		expiredNotified.current = false;
		const tick = () => setClock(nowRef.current());
		tick();
		const interval = window.setInterval(tick, 1e3);
		return () => window.clearInterval(interval);
	}, [active, deadline]);
	const expired = clock !== null && !Number.isNaN(deadline) && clock >= deadline;
	const endingSoon = clock !== null && !Number.isNaN(deadline) && deadline - clock <= VIEW_AS_ENDING_SOON_MS;
	react.useEffect(() => {
		if (!expired || expiredNotified.current) return;
		expiredNotified.current = true;
		onExpireRef.current?.();
	}, [expired]);
	react.useEffect(() => {
		if (typeof window === "undefined") return;
		const restored = (event) => {
			if (!event.persisted) return;
			submitted.current = false;
			setStopping(false);
		};
		window.addEventListener("pageshow", restored);
		return () => window.removeEventListener("pageshow", restored);
	}, []);
	if (!active) return null;
	const action = safeFormAction(viewAs.sign_out_url);
	const method = (viewAs.sign_out_method ?? "POST").toUpperCase();
	function stop(event) {
		if (submitted.current) {
			event.preventDefault();
			return;
		}
		submitted.current = true;
		setStopping(true);
	}
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		"aria-label": text.label,
		className: className ?? "flex flex-wrap items-center justify-between gap-3 px-4 py-2 text-sm",
		"data-view-as-banner": "",
		"data-ending-soon": endingSoon ? "" : void 0,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
			className: "space-y-1",
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					className: "font-medium",
					children: text.title(personName ?? viewAs.user_name ?? void 0)
				}),
				viewAs.read_only === true ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: text.readOnly }) : null,
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: text.viewedBy(viewAs.actor_name) }),
				viewAs.reason.trim() !== "" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: text.reason(viewAs.reason) }) : null,
				expired ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					role: "status",
					children: text.ended
				}) : clock !== null ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					role: "timer",
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("time", {
						dateTime: viewAs.expires_at,
						children: text.endsIn(formatViewAsRemaining(deadline - clock), formatTime(new Date(deadline)))
					})
				}) : null,
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
					"aria-live": "polite",
					style: VISUALLY_HIDDEN,
					"data-view-as-banner-live": "",
					children: endingSoon && !expired ? text.endingSoon : ""
				})
			]
		}), action !== null ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
			method: "post",
			action,
			onSubmit: stop,
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
					type: "hidden",
					name: "_token",
					value: token
				}),
				method !== "POST" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
					type: "hidden",
					name: "_method",
					value: method
				}) : null,
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
					type: "submit",
					variant: "outline",
					size: "sm",
					"aria-disabled": stopping || void 0,
					children: stopping ? text.stoppingLabel : text.stopLabel
				})
			]
		}) : null]
	});
}
// src/app-switcher.tsx
function providerLinks({ providerUrl, launcherPath = "/applications", accountPath = "/settings" }) {
	if (typeof providerUrl !== "string" || ![launcherPath, accountPath].every((path) => typeof path === "string" && /^\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\/?$/.test(path))) return null;
	try {
		const base = new URL(providerUrl);
		if (!(base.protocol === "http:" && [
			"localhost",
			"127.0.0.1",
			"[::1]"
		].includes(base.hostname)) && base.protocol !== "https:" || base.username || base.password || /[?#]/.test(base.href)) return null;
		const prefix = base.href.replace(/\/+$/, "");
		return {
			launcher: prefix + launcherPath,
			account: prefix + accountPath,
			host: base.host
		};
	} catch {
		return null;
	}
}
/** Tells the provider which application the person left, for its "Back to …" link; never a URL. */
function fromApplication(href, currentAppKey) {
	return typeof currentAppKey === "string" && currentAppKey !== "" ? `${href}?from=${encodeURIComponent(currentAppKey)}` : href;
}
/** A disclosure of ordinary links. Navigation lets each destination handle its own sign-in. */
function AppSwitcher({ config, ...props }) {
	const links = config && providerLinks(config);
	if (!config || !links) return null;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SwitcherPanel, {
		...props,
		links,
		artwork: config.artwork,
		applications: relyingApplicationsFrom(config.applications)
	});
}
const tints = [
	"bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
	"bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
	"bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
	"bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
	"bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
	"bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300"
];
function tint(key) {
	let crc = -1;
	for (const byte of new TextEncoder().encode(key)) {
		crc ^= byte;
		for (let i = 0; i < 8; i++) crc = crc >>> 1 ^ (crc & 1 ? 0xedb88320 : 0);
	}
	return tints[(~crc >>> 0) % tints.length];
}
function TileIcon({ app, artwork, children }) {
	const entry = artwork?.[app.url];
	const key = typeof entry?.key === "string" && entry.key ? entry.key : app.key;
	const src = entry?.src;
	const [failed, setFailed] = react.useState();
	const local = typeof src === "string" && /^\/(?:[\w~-]+\/)*[\w~-]+(?:\.[\w~-]+)*$/.test(src);
	return /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
		"aria-hidden": "true",
		className: `relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl shadow-sm ring-1 ring-black/5 dark:ring-white/10 sm:size-14 ${tint(key)}`,
		children: children ?? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
			viewBox: "0 0 24 24",
			width: "28",
			height: "28",
			fill: "none",
			stroke: "currentColor",
			strokeWidth: "1.75",
			strokeLinecap: "round",
			strokeLinejoin: "round",
			children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("rect", {
				x: "2",
				y: "4",
				width: "20",
				height: "16",
				rx: "2"
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M10 4v4 M2 8h20 M6 4v4" })]
		}), local && src !== failed && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("img", {
			alt: "",
			src,
			width: 56,
			height: 56,
			decoding: "async",
			referrerPolicy: "no-referrer",
			onError: () => setFailed(src),
			className: "absolute inset-0 size-full bg-white object-cover dark:bg-slate-900"
		}, src)] })
	});
}
function SwitcherPanel({ links, applications, artwork, components, currentAppKey, align = "end", className, renderIcon, copy }) {
	const { Button } = resolveAuthButtonComponent(components);
	const text = {
		trigger: "Switch apps",
		title: "Your applications",
		all: "All applications",
		account: "Account and security",
		...copy
	};
	const panelId = react.useId();
	const root = react.useRef(null);
	const [open, setOpen] = react.useState(false);
	react.useEffect(() => {
		if (!open) return;
		const outside = (event) => {
			if (root.current && !event.composedPath().includes(root.current)) setOpen(false);
		};
		document.addEventListener("pointerdown", outside);
		document.addEventListener("focusin", outside);
		return () => {
			document.removeEventListener("pointerdown", outside);
			document.removeEventListener("focusin", outside);
		};
	}, [open]);
	function escape(event) {
		if (event.key !== "Escape" || !open) return;
		event.preventDefault();
		event.stopPropagation();
		setOpen(false);
		root.current?.querySelector("button")?.focus();
	}
	const linkStyle = "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium hover:bg-slate-100 focus-visible:ring-2 dark:hover:bg-slate-800";
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		ref: root,
		"data-app-switcher": "",
		className: className ? "relative inline-flex " + className : "relative inline-flex",
		onKeyDown: escape,
		children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(Button, {
			type: "button",
			variant: "ghost",
			size: "icon",
			"aria-label": text.trigger,
			title: text.trigger,
			"aria-expanded": open,
			"aria-controls": open ? panelId : void 0,
			onClick: () => setOpen(!open),
			children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)(lucide_react.LayoutGrid, {
				"aria-hidden": "true",
				size: 20
			})
		}), open && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("nav", {
			id: panelId,
			"aria-label": text.title,
			className: `absolute top-full z-50 mt-2 max-h-[70dvh] w-80 sm:w-[26rem] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 text-left text-slate-950 shadow-lg dark:border-slate-700 dark:bg-slate-950 dark:text-slate-50 ${align === "start" ? "left-0" : "right-0"}`,
			children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "px-3 py-2",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "text-sm font-semibold",
						children: text.title
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "truncate text-xs text-slate-500 dark:text-slate-400",
						children: links.host
					})]
				}),
				applications.length > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
					role: "list",
					className: "grid grid-cols-3 gap-1 border-b border-slate-200 pb-2 dark:border-slate-700 sm:grid-cols-4",
					children: applications.map((app, index) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("li", { children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("a", {
						href: app.url,
						referrerPolicy: "no-referrer",
						"aria-current": app.key === currentAppKey ? "true" : void 0,
						className: "flex h-full flex-col items-center gap-1.5 rounded-xl p-2 text-center text-sm font-medium hover:bg-slate-100 focus-visible:ring-2 aria-[current=true]:bg-slate-100 dark:hover:bg-slate-800 dark:aria-[current=true]:bg-slate-800",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(TileIcon, {
							app,
							artwork,
							children: renderIcon?.(app)
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
							className: "max-w-full break-words leading-tight",
							children: app.name
						})]
					}) }, app.key + ":" + index))
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("a", {
					href: fromApplication(links.launcher, currentAppKey),
					referrerPolicy: "no-referrer",
					className: linkStyle,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(lucide_react.ArrowUpRight, {
						"aria-hidden": "true",
						size: 16
					}), text.all]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("a", {
					href: fromApplication(links.account, currentAppKey),
					referrerPolicy: "no-referrer",
					className: linkStyle,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(lucide_react.UserRound, {
						"aria-hidden": "true",
						size: 16
					}), text.account]
				})
			]
		})]
	});
}
// src/list-selection.ts
const emptyListSelection = {
	selected: /* @__PURE__ */ new Set(),
	anchor: null,
	focused: null
};
/** The key nearest `gone` in `previous` that is still in `keys`, looking after it first. */
function survivor(previous, gone, keys) {
	const index = previous.indexOf(gone);
	if (index < 0) return null;
	const remaining = new Set(keys);
	for (let next = index + 1; next < previous.length; next++) if (remaining.has(previous[next])) return previous[next];
	for (let next = index - 1; next >= 0; next--) if (remaining.has(previous[next])) return previous[next];
	return null;
}
/** The keys between `from` and `to` inclusive, in list order. */
function selectionRange(keys, from, to) {
	const end = keys.indexOf(to);
	if (end < 0) return [];
	const start = from === null ? -1 : keys.indexOf(from);
	if (start < 0) return [to];
	return keys.slice(Math.min(start, end), Math.max(start, end) + 1);
}
/** The selected keys in list order, dropping any that are no longer listed. */
function orderedSelection(keys, selected) {
	return keys.filter((key) => selected.has(key));
}
/**
* Select from the anchor to `key`. With no anchor, a click starts at `key` itself; a keyboard
* move (`fromFocus`) starts at the row the focus is leaving, so that row is part of the range.
*/
function withRange(state, keys, key, additive, fromFocus = false) {
	const origin = fromFocus && state.focused !== null && keys.includes(state.focused) ? state.focused : key;
	const anchor = state.anchor !== null && keys.includes(state.anchor) ? state.anchor : origin;
	const range = selectionRange(keys, anchor, key);
	return {
		selected: new Set(additive ? [...state.selected, ...range] : range),
		anchor,
		focused: key
	};
}
function toggled(state, key) {
	const selected = new Set(state.selected);
	if (selected.has(key)) selected.delete(key);
	else selected.add(key);
	return {
		selected,
		anchor: key,
		focused: key
	};
}
/**
* Applies one action. `keys` is the list as currently rendered, in display order; an action on a
* key that is not listed changes nothing.
*/
function listSelectionReducer(state, action, keys) {
	switch (action.type) {
		case "click":
			if (!keys.includes(action.key)) return state;
			if (action.shift) return withRange(state, keys, action.key, Boolean(action.toggle));
			if (action.toggle) return toggled(state, action.key);
			return {
				selected: /* @__PURE__ */ new Set([action.key]),
				anchor: action.key,
				focused: action.key
			};
		case "move":
			if (!keys.includes(action.key)) return state;
			if (action.shift) return withRange(state, keys, action.key, Boolean(action.toggle), true);
			if (action.toggle) return {
				...state,
				focused: action.key
			};
			return {
				selected: /* @__PURE__ */ new Set([action.key]),
				anchor: action.key,
				focused: action.key
			};
		case "space":
			if (!keys.includes(action.key)) return state;
			if (action.shift) return withRange(state, keys, action.key, Boolean(action.toggle));
			return toggled(state, action.key);
		case "selectAll": return {
			...state,
			selected: new Set(keys)
		};
		case "clear": return state.selected.size === 0 ? state : {
			...state,
			selected: /* @__PURE__ */ new Set()
		};
		case "set": {
			const selected = new Set([...action.keys].filter((key) => keys.includes(key)));
			const first = orderedSelection(keys, selected)[0] ?? null;
			const focused = action.focus !== void 0 ? action.focus : first ?? state.focused;
			return {
				selected,
				anchor: first,
				focused: focused !== null && keys.includes(focused) ? focused : null
			};
		}
		case "prune": {
			const stale = [...state.selected].some((key) => !keys.includes(key));
			const anchor = state.anchor !== null && keys.includes(state.anchor) ? state.anchor : null;
			const focused = state.focused === null || keys.includes(state.focused) ? state.focused : survivor(action.previous ?? [], state.focused, keys);
			if (!stale && anchor === state.anchor && focused === state.focused) return state;
			return {
				selected: stale ? new Set(orderedSelection(keys, state.selected)) : state.selected,
				anchor,
				focused
			};
		}
	}
}
// src/use-list-selection.ts
/** Cmd on macOS, Ctrl elsewhere. Either is accepted so the list behaves the same in every browser. */
function toggleModifier(event) {
	return event.metaKey || event.ctrlKey;
}
/** A click on a button, link or field inside the row belongs to that control, not to the row. */
function fromControl(event) {
	const control = event.target?.closest?.("button, a[href], input, select, textarea");
	return Boolean(control && control !== event.currentTarget && event.currentTarget.contains(control));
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
function useListSelection({ keys, defaultSelectedKeys, onSelectionChange, onAction, onDelete }) {
	const keysRef = react.useRef(keys);
	keysRef.current = keys;
	const [state, setState] = react.useState(() => defaultSelectedKeys ? listSelectionReducer(emptyListSelection, {
		type: "set",
		keys: defaultSelectedKeys
	}, keys) : emptyListSelection);
	const stateRef = react.useRef(state);
	stateRef.current = state;
	const dispatch = react.useCallback((action) => {
		const settled = action.type === "set" ? {
			...action,
			keys: [...action.keys]
		} : action;
		setState((previous) => listSelectionReducer(previous, settled, keysRef.current));
	}, []);
	const callbacks = react.useRef({
		onSelectionChange,
		onAction,
		onDelete
	});
	callbacks.current = {
		onSelectionChange,
		onAction,
		onDelete
	};
	const reported = react.useRef(state.selected);
	react.useEffect(() => {
		if (reported.current === state.selected) return;
		reported.current = state.selected;
		callbacks.current.onSelectionChange?.(orderedSelection(keysRef.current, state.selected));
	}, [state.selected]);
	const elements = react.useRef(/* @__PURE__ */ new Map());
	const refs = react.useRef(/* @__PURE__ */ new Map());
	const focusPending = react.useRef(null);
	const previousKeys = react.useRef(keys);
	const signature = keys.join("\0");
	react.useEffect(() => {
		const previous = previousKeys.current;
		previousKeys.current = keysRef.current;
		const focused = stateRef.current.focused;
		if (focused !== null && !keysRef.current.includes(focused)) {
			const active = typeof document === "undefined" ? void 0 : document.activeElement;
			if (active === null || active === document.body) focusPending.current = true;
		}
		dispatch({
			type: "prune",
			previous
		});
	}, [signature, dispatch]);
	react.useEffect(() => {
		const pending = focusPending.current === true || focusPending.current === state.focused;
		focusPending.current = null;
		if (state.focused === null) return;
		const element = elements.current.get(state.focused);
		if (!element) return;
		const active = typeof document === "undefined" ? null : document.activeElement;
		const inList = active !== element && [...elements.current.values()].includes(active);
		if (!pending && !inList) return;
		element.focus();
		element.scrollIntoView?.({ block: "nearest" });
	}, [state.focused]);
	const selectedKeys = orderedSelection(keys, state.selected);
	const tabStop = state.focused ?? selectedKeys[0] ?? keys[0] ?? null;
	const onListKeyDown = react.useCallback((event) => {
		const list = keysRef.current;
		const current = [...elements.current].find(([, element]) => element === event.target)?.[0];
		if (current === void 0 || list.length === 0) return;
		const index = list.indexOf(current);
		const modifiers = {
			shift: event.shiftKey,
			toggle: toggleModifier(event)
		};
		const moveTo = (key) => {
			if (key === void 0) return;
			event.preventDefault();
			focusPending.current = key;
			dispatch({
				type: "move",
				key,
				...modifiers
			});
		};
		switch (event.key) {
			case "ArrowDown": return moveTo(list[Math.min(index + 1, list.length - 1)]);
			case "ArrowUp": return moveTo(list[Math.max(index - 1, 0)]);
			case "Home": return moveTo(list[0]);
			case "End": return moveTo(list[list.length - 1]);
			case " ":
				event.preventDefault();
				return dispatch({
					type: "space",
					key: current,
					...modifiers
				});
			case "Escape":
				if (stateRef.current.selected.size === 0) return;
				event.preventDefault();
				return dispatch({ type: "clear" });
			case "Enter":
				if (!callbacks.current.onAction) return;
				event.preventDefault();
				return callbacks.current.onAction(current);
			case "Delete":
			case "Backspace": {
				const chosen = orderedSelection(list, stateRef.current.selected);
				if (!callbacks.current.onDelete || chosen.length === 0) return;
				event.preventDefault();
				return callbacks.current.onDelete(chosen);
			}
			default: if (event.key.toLowerCase() === "a" && modifiers.toggle && !event.shiftKey && !event.altKey) {
				event.preventDefault();
				dispatch({ type: "selectAll" });
			}
		}
	}, [dispatch]);
	const getListProps = (props = {}) => ({
		...props,
		role: "listbox",
		"aria-multiselectable": true,
		onKeyDown: (event) => {
			props.onKeyDown?.(event);
			if (!event.defaultPrevented) onListKeyDown(event);
		}
	});
	const refFor = (key) => {
		let ref = refs.current.get(key);
		if (!ref) {
			ref = (element) => {
				if (element) elements.current.set(key, element);
				else elements.current.delete(key);
			};
			refs.current.set(key, ref);
		}
		return ref;
	};
	const getOptionProps = (key, props = {}) => {
		const selected = state.selected.has(key);
		return {
			...props,
			ref: refFor(key),
			role: "option",
			"aria-selected": selected,
			tabIndex: key === tabStop ? 0 : -1,
			"data-selected": selected ? "" : void 0,
			onMouseDown: (event) => {
				props.onMouseDown?.(event);
				if (event.shiftKey && !event.defaultPrevented && !fromControl(event)) event.preventDefault();
			},
			onFocus: (event) => {
				props.onFocus?.(event);
				if (event.target === event.currentTarget && stateRef.current.focused !== key) dispatch({
					type: "move",
					key,
					toggle: true
				});
			},
			onClick: (event) => {
				props.onClick?.(event);
				if (event.defaultPrevented || fromControl(event)) return;
				dispatch({
					type: "click",
					key,
					shift: event.shiftKey,
					toggle: toggleModifier(event)
				});
				elements.current.get(key)?.focus();
			}
		};
	};
	return {
		selectedKeys,
		focusedKey: state.focused,
		isSelected: (key) => state.selected.has(key),
		setSelection: (next, focus) => dispatch({
			type: "set",
			keys: next,
			focus
		}),
		selectAll: () => dispatch({ type: "selectAll" }),
		clearSelection: () => dispatch({ type: "clear" }),
		dispatch,
		getListProps,
		getOptionProps
	};
}
// src/invitation-tree.tsx
/** Build a flat display order. Keep missing parents and malformed cycles visible without recursion. */
function invitationRows(members) {
	const people = new Map(members.map((person) => [person.id, person]));
	if (people.size !== members.length) throw new Error("Duplicate invitation member");
	const children = /* @__PURE__ */ new Map();
	const roots = [];
	for (const person of members) if (person.parent === null || !people.has(person.parent)) roots.push(person);
	else {
		const list = children.get(person.parent) ?? [];
		list.push(person);
		children.set(person.parent, list);
	}
	const rows = [];
	const seen = /* @__PURE__ */ new Set();
	for (const root of [...roots, ...members]) {
		if (seen.has(root.id)) continue;
		const stack = [{
			member: root,
			depth: 0
		}];
		while (stack.length) {
			const { member, depth } = stack.pop();
			if (seen.has(member.id)) continue;
			seen.add(member.id);
			const list = children.get(member.id) ?? [];
			rows.push({
				member,
				depth,
				direct: 0,
				descendants: 0
			});
			for (let i = list.length - 1; i >= 0; i--) stack.push({
				member: list[i],
				depth: depth + 1
			});
		}
	}
	const path = [];
	for (const row of rows) {
		path[row.depth] = row;
		if (row.depth) path[row.depth - 1].direct++;
	}
	const sizes = [];
	for (let i = rows.length - 1; i >= 0; i--) {
		const row = rows[i];
		row.descendants = sizes[row.depth] ?? 0;
		sizes[row.depth] = 0;
		if (row.depth) sizes[row.depth - 1] = (sizes[row.depth - 1] ?? 0) + row.descendants + 1;
	}
	return rows;
}
/** Pass only members visible to this viewer. No remote requests or inline styles. */
function InvitationTree({ members, details }) {
	const rows = react.useMemo(() => invitationRows(members), [members]);
	const [query, setQuery] = react.useState("");
	const term = query.trim().toLowerCase();
	const matches = term ? rows.filter(({ member }) => member.label.toLowerCase().includes(term)) : rows;
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("section", {
		"aria-label": "Invitation tree",
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("label", { children: ["Find a member ", /* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
				type: "search",
				value: query,
				onChange: (e) => setQuery(e.target.value)
			})] }),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
				role: "status",
				children: [
					matches.length,
					" of ",
					rows.length,
					" members"
				]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", { children: matches.map(({ member, depth, direct, descendants }) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", { children: [
				depth > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
					"aria-hidden": "true",
					children: ["　".repeat(Math.min(8, depth - 1)), "↳ "]
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("small", { children: [
					"Level ",
					depth + 1,
					" · "
				] })] }),
				/* @__PURE__ */ (0, react_jsx_runtime.jsx)("bdi", { children: member.label }),
				" ",
				details?.(member),
				direct > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("small", { children: [
					" · ",
					direct,
					" invited directly · ",
					descendants,
					" total referrals"
				] })
			] }, typeof member.id + ":" + member.id)) })
		]
	});
}
exports.ApiCredentialsSection = ApiCredentialsSection;
exports.AppSwitcher = AppSwitcher;
exports.AuthBrowserHelp = AuthBrowserHelp;
exports.ChangePasswordForm = ChangePasswordForm;
exports.EmailCodeForm = EmailCodeForm;
exports.FreshSignInRequiredError = FreshSignInRequiredError;
exports.InvitationTree = InvitationTree;
exports.LoginForm = LoginForm;
exports.PasskeyLoginButton = PasskeyLoginButton;
exports.PasskeySection = PasskeySection;
exports.PasswordConfirmationRequiredError = PasswordConfirmationRequiredError;
exports.PasswordResetRequestForm = PasswordResetRequestForm;
exports.ResetPasswordForm = ResetPasswordForm;
exports.SIGN_IN_AUDIT_EVENTS = SIGN_IN_AUDIT_EVENTS;
exports.ScopePicker = ScopePicker;
exports.SignInHistory = SignInHistory;
exports.SignupForm = SignupForm;
exports.TwoFactorForm = TwoFactorForm;
exports.ViewAsBanner = ViewAsBanner;
exports.arrayBufferToBase64url = arrayBufferToBase64url;
exports.authenticateWithPasskey = authenticateWithPasskey;
exports.base64urlToArrayBuffer = base64urlToArrayBuffer;
exports.closeImplications = closeImplications;
exports.confirmPasskey = confirmPasskey;
exports.confirmPasswordForPasskey = confirmPasswordForPasskey;
exports.describeDuration = describeDuration;
exports.detectAuthBrowserIssues = detectAuthBrowserIssues;
exports.emptyListSelection = emptyListSelection;
exports.formatViewAsRemaining = formatViewAsRemaining;
exports.getCsrfToken = getCsrfToken;
exports.getDefaultPasskeyName = getDefaultPasskeyName;
exports.inCatalogOrder = inCatalogOrder;
exports.invitationRows = invitationRows;
exports.isAbortError = isAbortError;
exports.isConditionalMediationAvailable = isConditionalMediationAvailable;
exports.listSelectionReducer = listSelectionReducer;
exports.neededBy = neededBy;
exports.orderedSelection = orderedSelection;
exports.parseAuthAuditLogPage = parseAuthAuditLogPage;
exports.readAuthBrowserEnvironment = readAuthBrowserEnvironment;
exports.registerPasskey = registerPasskey;
exports.relyingApplicationsFrom = relyingApplicationsFrom;
exports.restrictImplications = restrictImplications;
exports.safeApplicationHref = safeApplicationHref;
exports.sameSelection = sameSelection;
exports.selectionRange = selectionRange;
exports.useListSelection = useListSelection;
exports.viewAsContextFrom = viewAsContextFrom;
exports.withScopes = withScopes;
exports.withoutScopes = withoutScopes;
