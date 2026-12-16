import { apiRequest } from '../config/api';

export type AccountRole = 'candidate' | 'employer' | 'admin';

export interface AuthUser {
  id?: string | number;
  full_name?: string;
  name?: string;
  email?: string;
  role?: AccountRole;
  email_verified_at?: string | null;
  is_active?: boolean;
}

export interface AuthResponseBody {
  token?: string;
  access_token?: string;
  accessToken?: string;
  refresh_token?: string;
  refreshToken?: string;
  user?: AuthUser;
  verification_email_sent?: boolean;
  verificationEmailSent?: boolean;
}

export interface AuthResponse extends AuthResponseBody {
  success?: boolean;
  message?: string;
  code?: string;
  data?: AuthResponseBody;
}

export interface RegisterPayload {
  full_name: string;
  email: string;
  password: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface VerifyEmailOtpPayload {
  email: string;
  code: string;
  password: string;
}

export interface ResendVerificationOtpPayload {
  email: string;
}

export interface ForgotPasswordPayload {
  email: string;
}

export interface ResetPasswordPayload {
  email: string;
  code: string;
  new_password: string;
}

export interface ChangePasswordPayload {
  current_password: string;
  new_password: string;
}

export interface RefreshSessionPayload {
  refresh_token: string;
}

const ACCOUNTS_BASE = '/api/v1/accounts';
const ACCESS_TOKEN_STORAGE_KEY = 'vettedsprint_access_token';
const REFRESH_TOKEN_STORAGE_KEY = 'vettedsprint_refresh_token';

export function getAccessToken(): string | undefined {
  try {
    return localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY) || undefined;
  } catch {
    return undefined;
  }
}

export function setAccessToken(token: string): void {
  try {
    localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, token);
  } catch {
    // ignore storage errors
  }
}

export function clearAccessToken(): void {
  try {
    localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getRefreshToken(): string | undefined {
  try {
    return localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY) || undefined;
  } catch {
    return undefined;
  }
}

export function setRefreshToken(token: string): void {
  try {
    localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, token);
  } catch {
    // ignore storage errors
  }
}

export function clearRefreshToken(): void {
  try {
    localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function extractAccessToken(
  response: AuthResponse | null | undefined,
): string | undefined {
  if (!response) return undefined;
  return (
    response.access_token ||
    response.accessToken ||
    response.token ||
    response.data?.access_token ||
    response.data?.accessToken ||
    response.data?.token
  );
}

export function extractRefreshToken(
  response: AuthResponse | null | undefined,
): string | undefined {
  if (!response) return undefined;
  return (
    response.refresh_token ||
    response.refreshToken ||
    response.data?.refresh_token ||
    response.data?.refreshToken
  );
}

export function extractAuthUser(
  response: AuthResponse | null | undefined,
): AuthUser | undefined {
  if (!response) return undefined;
  return response.user || response.data?.user;
}

export function registerUser(payload: RegisterPayload) {
  const cleanPayload: RegisterPayload = {
    full_name: payload.full_name.trim(),
    email: payload.email.trim().toLowerCase(),
    password: payload.password,
  };

  return apiRequest<AuthResponse>(`${ACCOUNTS_BASE}/register`, {
    method: 'POST',
    body: JSON.stringify(cleanPayload),
  });
}

export function loginUser(payload: LoginPayload) {
  const cleanPayload: LoginPayload = {
    email: payload.email.trim().toLowerCase(),
    password: payload.password,
  };

  return apiRequest<AuthResponse>(`${ACCOUNTS_BASE}/login`, {
    method: 'POST',
    body: JSON.stringify(cleanPayload),
  });
}

export function verifyEmailOtp(payload: VerifyEmailOtpPayload) {
  return apiRequest<AuthResponse>(`${ACCOUNTS_BASE}/verify-email`, {
    method: 'POST',
    body: JSON.stringify({
      email: payload.email.trim().toLowerCase(),
      code: payload.code.trim(),
      password: payload.password,
    }),
  });
}

export function resendVerificationOtp(payload: ResendVerificationOtpPayload) {
  return apiRequest<AuthResponse>(`${ACCOUNTS_BASE}/resend-otp`, {
    method: 'POST',
    body: JSON.stringify({
      email: payload.email.trim().toLowerCase(),
    }),
  });
}

export function forgotPassword(payload: ForgotPasswordPayload) {
  return apiRequest<AuthResponse>(`${ACCOUNTS_BASE}/forgot-password`, {
    method: 'POST',
    body: JSON.stringify({
      email: payload.email.trim().toLowerCase(),
    }),
  });
}

export function resetAccountPassword(payload: ResetPasswordPayload) {
  return apiRequest<AuthResponse>(`${ACCOUNTS_BASE}/reset-password`, {
    method: 'POST',
    body: JSON.stringify({
      email: payload.email.trim().toLowerCase(),
      code: payload.code.trim(),
      new_password: payload.new_password,
    }),
  });
}

export function changeAccountPassword(
  payload: ChangePasswordPayload,
  accessToken?: string,
) {
  const token = accessToken || getAccessToken();
  return apiRequest<AuthResponse>(`${ACCOUNTS_BASE}/change-password`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    body: JSON.stringify({
      current_password: payload.current_password,
      new_password: payload.new_password,
    }),
  });
}

export function refreshSession(payload: RefreshSessionPayload) {
  return apiRequest<AuthResponse>(`${ACCOUNTS_BASE}/refresh`, {
    method: 'POST',
    body: JSON.stringify({
      refresh_token: payload.refresh_token,
    }),
  });
}

export function logoutSession(accessToken?: string) {
  const token = accessToken || getAccessToken();
  return apiRequest<AuthResponse>(`${ACCOUNTS_BASE}/logout`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
}

export function logoutAllSessions(accessToken?: string) {
  const token = accessToken || getAccessToken();
  return apiRequest<AuthResponse>(`${ACCOUNTS_BASE}/logout-all`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
}

export function fetchAccountProfile(accessToken?: string) {
  const token = accessToken || getAccessToken();
  return apiRequest<AuthResponse>(`${ACCOUNTS_BASE}/profile`, {
    method: 'GET',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
}

// Aliases kept for compatibility with existing callers
export const registerAccount = registerUser;
export const loginAccount = loginUser;