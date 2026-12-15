import axios from 'axios';

function resolveDefaultApiBaseUrl() {
  if (import.meta.env.VITE_API_URL) {
    return import.meta.env.VITE_API_URL.trim().replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location?.hostname) {
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return `http://${host}:8000/api/v1`;
    }
  }
  return 'http://127.0.0.1:8000/api/v1';
}

const API_BASE_URL = resolveDefaultApiBaseUrl();

// Store short-lived JWT access token strictly in JS memory (never localStorage).
// Refresh tokens reside exclusively in backend-managed HttpOnly cookies.
let inMemoryAccessToken = null;
let refreshPromise = null;

// Clean up any legacy pre-hardening localStorage keys on load
if (typeof window !== 'undefined' && window.localStorage) {
  window.localStorage.removeItem('trustshare_token');
  window.localStorage.removeItem('trustshare_refresh_token');
  window.localStorage.removeItem('trustshare_user');
}

const authChannel =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('trustshare_auth') : null;

export function getAccessToken() {
  return inMemoryAccessToken;
}

export function setAccessToken(nextToken, broadcast = false, userData = null) {
  inMemoryAccessToken = nextToken || null;
  if (broadcast && authChannel) {
    try {
      authChannel.postMessage({
        type: nextToken ? 'TOKEN_REFRESHED' : 'LOGOUT',
        access_token: inMemoryAccessToken,
        user: userData,
      });
    } catch {
      // Ignore closed channel
    }
  }
}

export function subscribeAuthChannel(onMessage) {
  if (!authChannel) return () => {};
  const handler = (ev) => {
    const data = ev?.data;
    if (!data) return;
    if (data.type === 'TOKEN_REFRESHED') {
      inMemoryAccessToken = data.access_token || null;
      onMessage(data);
    } else if (data.type === 'LOGOUT') {
      inMemoryAccessToken = null;
      onMessage(data);
    }
  };
  authChannel.addEventListener('message', handler);
  return () => authChannel.removeEventListener('message', handler);
}

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    'X-TrustShare-CSRF': '1',
  },
});

async function runSingleFlightRefresh(force = false) {
  if (refreshPromise) return refreshPromise;

  const execRefresh = async () => {
    // If another tab just updated inMemoryAccessToken via BroadcastChannel while waiting for the lock
    if (!force && inMemoryAccessToken) {
      return { access_token: inMemoryAccessToken, user: null, reusedFromTab: true };
    }
    const res = await axios.post(
      `${API_BASE_URL}/auth/refresh`,
      {},
      {
        withCredentials: true,
        headers: {
          'Content-Type': 'application/json',
          'X-TrustShare-CSRF': '1',
        },
      }
    );
    const { access_token, user } = res.data;
    setAccessToken(access_token, true, user);
    window.dispatchEvent(new CustomEvent('trustshare_token_refreshed', { detail: { access_token, user } }));
    return res.data;
  };

  refreshPromise = (
    typeof navigator !== 'undefined' && navigator.locks?.request
      ? navigator.locks.request('trustshare_cookie_refresh_lock', execRefresh)
      : execRefresh()
  ).finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

export async function refreshSessionCookie(force = false) {
  return runSingleFlightRefresh(force);
}

api.interceptors.request.use(
  (config) => {
    if (inMemoryAccessToken) {
      config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
    }
    config.headers['X-TrustShare-CSRF'] = '1';
    config.withCredentials = true;
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const statusCode = error.response?.status;
    const reqUrl = originalRequest?.url || '';

    const isAuthAttempt =
      reqUrl.includes('/auth/login') ||
      reqUrl.includes('/auth/refresh') ||
      reqUrl.includes('/auth/logout') ||
      reqUrl.includes('/auth/register');

    if (statusCode === 401 && !isAuthAttempt && originalRequest && !originalRequest._retry) {
      originalRequest._retry = true;
      try {
        const prevToken = originalRequest.headers?.Authorization?.replace(/^Bearer\s+/i, '');
        const forceRotate = !inMemoryAccessToken || inMemoryAccessToken === prevToken;
        const data = await runSingleFlightRefresh(forceRotate);
        originalRequest.headers.Authorization = `Bearer ${data.access_token}`;
        return api(originalRequest);
      } catch (refreshError) {
        setAccessToken(null, true);
        if (window.location.pathname !== '/login') {
          window.dispatchEvent(new Event('trustshare_auth_expired'));
        }
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export default api;
