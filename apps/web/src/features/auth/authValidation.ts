import axios from "axios";

export type ValidationKey =
  | "validation.emailRequired"
  | "validation.emailInvalid"
  | "validation.passwordRequired"
  | "validation.passwordMin"
  | "validation.confirmRequired"
  | "validation.passwordMismatch";

export type AuthErrorKey =
  | "errors.invalidCredentials"
  | "errors.emailTaken"
  | "errors.network"
  | "errors.generic";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmail(email: string): ValidationKey | undefined {
  if (!email.trim()) return "validation.emailRequired";
  if (!emailPattern.test(email.trim())) return "validation.emailInvalid";
  return undefined;
}

export function validatePassword(password: string): ValidationKey | undefined {
  if (!password) return "validation.passwordRequired";
  if (password.length < 8) return "validation.passwordMin";
  return undefined;
}

export function authErrorKey(
  error: unknown,
  action: "login" | "register",
): AuthErrorKey {
  if (!axios.isAxiosError(error)) return "errors.generic";
  if (!error.response) return "errors.network";
  if (action === "login" && error.response.status === 401) {
    return "errors.invalidCredentials";
  }
  if (action === "register" && error.response.status === 409) {
    return "errors.emailTaken";
  }
  return "errors.generic";
}
