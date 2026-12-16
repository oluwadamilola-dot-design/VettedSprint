import { AuthApiError } from '../types/auth';

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000'
).replace(/\/+$/, '');

const ACCESS_TOKEN_STORAGE_KEY = 'vettedsprint_access_token';

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const token =
    localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY) ||
    localStorage.getItem('token');
  const path = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
  } catch {
    throw new AuthApiError(
      'Unable to reach the server. Please check your connection and try again.',
      0,
      'NETWORK_ERROR',
    );
  }

  let data: Record<string, unknown> | null = null;
  const rawText = await response.text();
  if (rawText) {
    try {
      data = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const message =
      (typeof data?.message === 'string' && data.message) ||
      (typeof data?.error === 'string' && data.error) ||
      'API request failed';
    const code = typeof data?.code === 'string' ? data.code : undefined;

    throw new AuthApiError(message, response.status, code, data);
  }

  return (data ?? ({} as T)) as T;
}