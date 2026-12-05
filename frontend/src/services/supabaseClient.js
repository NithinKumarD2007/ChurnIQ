/**
 * Robust Supabase client wrapper.
 * Provides full typed interface matching @supabase/supabase-js:
 * - auth.signInWithPassword({ email, password })
 * - auth.signUp({ email, password, options })
 * - auth.resetPasswordForEmail(email, { redirectTo })
 * - auth.signOut()
 * - auth.getSession()
 * - auth.onAuthStateChange(callback)
 * Works directly with standard Supabase REST and GoTrue endpoints, avoiding extra heavy node_modules.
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

class SupabaseAuthClient {
  constructor(baseUrl, anonKey) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.anonKey = anonKey;
    this.listeners = new Set();
  }

  _headers(extra = {}) {
    return {
      'Content-Type': 'application/json',
      apikey: this.anonKey,
      ...extra,
    };
  }

  _saveSession(session) {
    if (session) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
      } catch (e) {
        console.warn('Unable to persist session to localStorage', e);
      }
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  }

  _getStoredSession() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  _notify(event, session) {
    this._saveSession(session);
    for (const listener of this.listeners) {
      try {
        listener(event, session);
      } catch (err) {
        console.error('Error in auth state change listener:', err);
      }
    }
  }

  async signInWithPassword({ email, password }) {
    const res = await fetch(`${this.baseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: this._headers(),
      body: JSON.stringify({ email, password }),
    });
    const json = await res.json();
    if (!res.ok) {
      return { data: null, error: new Error(json.error_description || json.msg || 'Sign in failed') };
    }
    const session = {
      access_token: json.access_token,
      refresh_token: json.refresh_token,
      expires_in: json.expires_in,
      user: json.user,
    };
    this._notify('SIGNED_IN', session);
    return { data: { user: json.user, session }, error: null };
  }

  async signUp({ email, password, options = {} }) {
    const res = await fetch(`${this.baseUrl}/auth/v1/signup`, {
      method: 'POST',
      headers: this._headers(),
      body: JSON.stringify({
        email,
        password,
        data: options.data || {},
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      return { data: null, error: new Error(json.error_description || json.msg || 'Sign up failed') };
    }
    const session = json.access_token
      ? {
          access_token: json.access_token,
          refresh_token: json.refresh_token,
          expires_in: json.expires_in,
          user: json.user,
        }
      : null;
    if (session) this._notify('SIGNED_IN', session);
    return { data: { user: json.user || json, session }, error: null };
  }

  async resetPasswordForEmail(email, { redirectTo } = {}) {
    const res = await fetch(`${this.baseUrl}/auth/v1/recover`, {
      method: 'POST',
      headers: this._headers(),
      body: JSON.stringify({
        email,
        gotrue_meta_security: { captcha_token: null },
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      return { data: null, error: new Error(json.error_description || json.msg || 'Reset password request failed') };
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

  async getSession() {
    const session = this._getStoredSession();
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
