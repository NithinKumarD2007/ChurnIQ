/**
 * Lightweight Supabase GoTrue REST client wrapper.
 * Supports:
 * - auth.signInWithPassword({ email, password, rememberSession })
 * - auth.signUp({ email, password, options })
 * - auth.resetPasswordForEmail(email, { redirectTo })
 * - auth.signOut()
 * - auth.getSession() with automatic refresh_token rotation
 * - auth.onAuthStateChange(callback)
 */

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
const STORAGE_KEY = 'churniq_supabase_session';

export function isSupabaseConfigured() {
  return (
    Boolean(SUPABASE_URL) &&
    Boolean(SUPABASE_ANON_KEY) &&
    !SUPABASE_URL.includes('your-project') &&
    !SUPABASE_ANON_KEY.includes('your-supabase')
  );
}

function mapSupabaseAuthError(status, json, fallback) {
  const code = String(json?.error_code || json?.code || '').toLowerCase();
  const rawMsg = String(json?.error_description || json?.msg || json?.message || fallback || '');
  const lower = rawMsg.toLowerCase();

  let message = rawMsg || fallback;
  if (status === 429 || code === 'over_email_send_rate_limit' || lower.includes('rate limit')) {
    message =
      'Email rate limit exceeded on Supabase Auth. Wait before requesting another confirmation email, or check your inbox for an earlier verification link.';
  } else if (code === 'email_not_confirmed' || lower.includes('email not confirmed')) {
    message =
      'Your email address has not been confirmed yet. Open the confirmation link sent to your inbox before signing in.';
  } else if (code === 'invalid_credentials' || lower.includes('invalid login credentials')) {
    message =
      'Invalid email or password. If you recently registered during an email rate limit, your account may not have been created or confirmed yet.';
  } else if (code === 'user_already_exists' || lower.includes('already registered')) {
    message = 'An account with this email already exists. Try signing in or resetting your password.';
  }

  const err = new Error(message);
  err.code = code || undefined;
  err.status = status;
  return err;
}

class SupabaseAuthClient {
  constructor(baseUrl, anonKey) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.anonKey = anonKey;
    this.listeners = new Set();
    this._refreshPromise = null;
  }

  _headers(extra = {}) {
    return {
      'Content-Type': 'application/json',
      apikey: this.anonKey,
      ...extra,
    };
  }

  _buildSession(json) {
    const expiresIn = Number(json.expires_in) || 3600;
    return {
      access_token: json.access_token,
      refresh_token: json.refresh_token,
      expires_in: expiresIn,
      expires_at: Math.floor(Date.now() / 1000) + expiresIn,
      user: json.user,
    };
  }

  _saveSession(session, remember = true) {
    try {
      localStorage.removeItem(STORAGE_KEY);
      sessionStorage.removeItem(STORAGE_KEY);
      if (session) {
        const target = remember ? localStorage : sessionStorage;
        target.setItem(STORAGE_KEY, JSON.stringify(session));
      }
    } catch (e) {
      console.warn('Unable to persist session to web storage', e);
    }
  }

  _getStoredSession() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || sessionStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  _isRemembered() {
    try {
      return Boolean(localStorage.getItem(STORAGE_KEY));
    } catch {
      return true;
    }
  }

  _notify(event, session, remember = true) {
    this._saveSession(session, remember);
    for (const listener of this.listeners) {
      try {
        listener(event, session);
      } catch (err) {
        console.error('Error in auth state change listener:', err);
      }
    }
  }

  async signInWithPassword({ email, password, rememberSession = true }) {
    const res = await fetch(`${this.baseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: this._headers(),
      body: JSON.stringify({ email: String(email).trim(), password }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { data: null, error: mapSupabaseAuthError(res.status, json, 'Sign in failed') };
    }
    const session = this._buildSession(json);
    this._notify('SIGNED_IN', session, rememberSession);
    return { data: { user: json.user, session }, error: null };
  }

  async signUp({ email, password, options = {} }) {
    const body = {
      email: String(email).trim(),
      password,
      data: options.data || {},
    };
    if (options.emailRedirectTo) {
      body.gotrue_meta_security = body.gotrue_meta_security || {};
    }
    const query = options.emailRedirectTo
      ? `?redirect_to=${encodeURIComponent(options.emailRedirectTo)}`
      : '';

    const res = await fetch(`${this.baseUrl}/auth/v1/signup${query}`, {
      method: 'POST',
      headers: this._headers(),
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { data: null, error: mapSupabaseAuthError(res.status, json, 'Sign up failed') };
    }
    const session = json.access_token ? this._buildSession(json) : null;
    if (session) this._notify('SIGNED_IN', session, true);
    return { data: { user: json.user || json, session }, error: null };
  }

  async resetPasswordForEmail(email, { redirectTo } = {}) {
    const query = redirectTo ? `?redirect_to=${encodeURIComponent(redirectTo)}` : '';
    const res = await fetch(`${this.baseUrl}/auth/v1/recover${query}`, {
      method: 'POST',
      headers: this._headers(),
      body: JSON.stringify({
        email: String(email).trim(),
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        data: null,
        error: mapSupabaseAuthError(res.status, json, 'Reset password request failed'),
      };
    }
    return { data: json, error: null };
  }

  async signOut() {
    const session = this._getStoredSession();
    if (session?.access_token) {
      try {
        await fetch(`${this.baseUrl}/auth/v1/logout`, {
          method: 'POST',
          headers: this._headers({ Authorization: `Bearer ${session.access_token}` }),
        });
      } catch (err) {
        console.warn('Network error during remote logout:', err);
      }
    }
    this._notify('SIGNED_OUT', null);
    return { error: null };
  }

  async _refreshSession(refreshToken) {
    if (this._refreshPromise) return this._refreshPromise;
    this._refreshPromise = (async () => {
      try {
        const res = await fetch(`${this.baseUrl}/auth/v1/token?grant_type=refresh_token`, {
          method: 'POST',
          headers: this._headers(),
          body: JSON.stringify({ refresh_token: refreshToken }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.access_token) {
          this._notify('SIGNED_OUT', null);
          return null;
        }
        const updated = this._buildSession(json);
        this._notify('TOKEN_REFRESHED', updated, this._isRemembered());
        return updated;
      } catch (err) {
        console.warn('Unable to refresh Supabase session:', err);
        return null;
      } finally {
        this._refreshPromise = null;
      }
    })();
    return this._refreshPromise;
  }

  async getSession() {
    const session = this._getStoredSession();
    if (!session) {
      return { data: { session: null }, error: null };
    }
    const now = Math.floor(Date.now() / 1000);
    if (session.expires_at && session.expires_at - now < 60 && session.refresh_token) {
      const refreshed = await this._refreshSession(session.refresh_token);
      return { data: { session: refreshed }, error: null };
    }
    return { data: { session }, error: null };
  }

  onAuthStateChange(callback) {
    this.listeners.add(callback);
    return {
      data: {
        subscription: {
          unsubscribe: () => this.listeners.delete(callback),
        },
      },
    };
  }
}

class SupabaseClient {
  constructor(url, anonKey) {
    this.auth = new SupabaseAuthClient(url, anonKey);
  }
}

export const supabase = isSupabaseConfigured()
  ? new SupabaseClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;
