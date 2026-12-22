import { apiClient, registerAccessTokenProvider } from './api';
import { isSupabaseConfigured, supabase } from './supabaseClient';

export { isSupabaseConfigured };

// Register Supabase JWT access token with Axios API client for authenticated requests
registerAccessTokenProvider(async () => {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token || null;
});

export async function signInWithEmail({ email, password, rememberSession = true }) {
  if (!isSupabaseConfigured() || !supabase) {
    throw new Error(
      'Supabase Auth is not configured. Provide VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
    );
  }
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
    rememberSession,
  });
  if (error) throw error;
  return data;
}

export async function signUpWithEmail({ fullName, email, password }) {
  if (!isSupabaseConfigured() || !supabase) {
    throw new Error(
      'Supabase Auth is not configured. Provide VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
    );
  }
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${window.location.origin}/login`,
      data: {
        full_name: fullName,
      },
    },
  });
  if (error) throw error;
  return data;
}

export async function sendPasswordReset({ email }) {
  if (!isSupabaseConfigured() || !supabase) {
    throw new Error(
      'Supabase Auth is not configured. Provide VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
    );
  }
  const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/login`,
  });
  if (error) throw error;
  return data;
}

export async function signOut() {
  if (supabase) {
    await supabase.auth.signOut();
  }
}

export async function getSession() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session;
}

export async function fetchCurrentUserProfile() {
  const response = await apiClient.get('/api/auth/me');
  return response.data;
}
