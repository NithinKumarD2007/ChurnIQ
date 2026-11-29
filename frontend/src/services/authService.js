import { apiClient } from './api';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export function isSupabaseConfigured() {
  return (
    Boolean(SUPABASE_URL) &&
    Boolean(SUPABASE_ANON_KEY) &&
    !SUPABASE_URL.includes('your-project') &&
    !SUPABASE_ANON_KEY.includes('your-supabase')
  );
}

export async function signInWithEmail({ email, password }) {
  if (!isSupabaseConfigured()) {
    throw new Error(
      'Supabase Auth is not configured yet. Authentication will be activated in Phase 5.'
    );
  }
  // Phase 5 will wire @supabase/supabase-js signInWithPassword here.
  throw new Error('Supabase client binding pending Phase 5.');
}

export async function signUpWithEmail({ fullName, email, password }) {
  if (!isSupabaseConfigured()) {
    throw new Error(
      'Supabase Auth is not configured yet. Account registration will be activated in Phase 5.'
    );
  }
  throw new Error('Supabase client binding pending Phase 5.');
}

export async function sendPasswordReset({ email }) {
  if (!isSupabaseConfigured()) {
    throw new Error(
      'Supabase Auth is not configured yet. Password reset emails will be activated in Phase 5.'
    );
  }
  throw new Error('Supabase client binding pending Phase 5.');
}

export async function fetchCurrentUserProfile() {
  const response = await apiClient.get('/api/auth/me');
  return response.data;
}
