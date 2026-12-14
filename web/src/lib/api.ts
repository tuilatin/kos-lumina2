/** Shared same-origin API client. Configure VITE_API_BASE_URL=/ for local. */
import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { toast } from 'react-hot-toast';

const RAW_API_BASE = import.meta.env.VITE_API_BASE_URL;
if (!RAW_API_BASE || typeof RAW_API_BASE !== 'string' || RAW_API_BASE.trim() === '') {
  throw new Error(
    '[lib/api] VITE_API_BASE_URL is not set. Copy web/.env.local.example to web/.env.local and set it to the API base URL (e.g. http://localhost:4400). See README.md §2.7.',
  );
}
export const API_BASE = RAW_API_BASE;

const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
});

function extractErrorMessage(error: AxiosError): string {
  const data = error.response?.data as
    | { error?: { message?: string } | string; message?: string; details?: string }
    | undefined;
  if (!data) return error.message || 'An error occurred while saving.';
  if (data.error && typeof data.error === 'object' && data.error.message) return data.error.message;
  if (typeof data.error === 'string') return data.error;
  if (data.message) return data.message;
  if (data.details) return data.details;
  return error.message || 'An error occurred while saving.';
}

declare module 'axios' {
  export interface AxiosRequestConfig {
    skipErrorToast?: boolean;
  }
  // Augment axios config with our custom flag to skip toast
  export interface InternalAxiosRequestConfig {
    skipErrorToast?: boolean;
  }
}

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      // An anonymous session probe or failed login is expected to return 401.
      // Only a protected business request can expire an active app session.
      const path = new URL(error.config?.url || '/', window.location.origin).pathname;
      if (!/^\/api\/auth(?:\/|$)/i.test(path)) {
        window.dispatchEvent(new CustomEvent('lumina:session-expired'));
      }
    } else if (
      error.config &&
      !error.config.skipErrorToast &&
      ['post', 'patch', 'put', 'delete'].includes(error.config.method?.toLowerCase() ?? '')
    ) {
      toast.error(extractErrorMessage(error));
    }
    return Promise.reject(error);
  }
);

export default api;
export type { InternalAxiosRequestConfig };
