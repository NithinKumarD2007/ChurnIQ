import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

let tokenProvider = null;

export function registerAccessTokenProvider(fn) {
  tokenProvider = fn;
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use(async (config) => {
  if (typeof tokenProvider === 'function') {
    const token = await tokenProvider();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

export function extractApiError(error, fallbackMessage = 'Request failed.') {
  if (!error) return fallbackMessage;
  if (error.response) {
    const status = error.response.status;
    const detail = error.response.data?.detail;
    if (status === 404) {
      return typeof detail === 'string' && detail.trim()
        ? detail
        : 'Requested resource was not found.';
    }
    if (typeof detail === 'string' && detail.trim()) {
      return detail;
    }
    if (Array.isArray(detail) && detail.length > 0) {
      return detail.map((item) => item.msg || JSON.stringify(item)).join('; ');
    }
    return `Server returned HTTP ${status}.`;
  }
  if (error.request) {
    return 'Unable to reach the FastAPI backend. Ensure the API server is running.';
  }
  return error.message || fallbackMessage;
}

export async function fetchHealthStatus() {
  const response = await apiClient.get('/health');
  return response.data;
}
