export type AccountRole = 'candidate' | 'employer' | 'admin';

export interface AuthUser {
  id: string;
  email: string;
  full_name?: string;
  name?: string;
  role: AccountRole;
  email_verified_at?: string | null;
  is_active?: boolean;
}

export interface RegisterPayload {
  full_name: string;
  email: string;
  password: string;
  role?: 'candidate' | 'employer';
  company_name?: string;
}

export interface RegisterData {
  id?: string;
  email?: string;
  role?: AccountRole;
  verification_required?: boolean;
  verification_email_sent?: boolean;
}

export interface VerifyEmailPayload {
  email: string;
  code: string;
  password: string;
}

export interface ResendOtpPayload {
  email: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface LoginData {
  access_token: string;
  token_type?: string;
  expires_in?: number | string;
  user?: AuthUser;
}

export interface ApiEnvelope<T> {
  success?: boolean;
  message?: string;
  code?: string;
  data: T;
}

export class AuthApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.name = 'AuthApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}