import type * as React from 'react';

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
