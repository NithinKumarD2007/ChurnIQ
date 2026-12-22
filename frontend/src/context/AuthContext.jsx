import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  getSession,
  isSupabaseConfigured,
  sendPasswordReset,
  signInWithEmail,
  signOut,
  signUpWithEmail,
} from '../services/authService';
import { supabase } from '../services/supabaseClient';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const authConfigured = isSupabaseConfigured();

  // Initialize and subscribe to Supabase Auth state changes
  useEffect(() => {
    let mounted = true;

    async function initAuth() {
      if (!authConfigured || !supabase) {
        if (mounted) setLoading(false);
        return;
      }

      try {
        const initialSession = await getSession();
        if (mounted) {
          setSession(initialSession);
          setUser(initialSession?.user || null);
        }
      } catch (err) {
        console.error('Failed to restore Supabase session:', err);
      } finally {
        if (mounted) setLoading(false);
      }
    }

    initAuth();

    if (authConfigured && supabase) {
      const { data: authListener } = supabase.auth.onAuthStateChange((_event, currentSession) => {
        if (mounted) {
          setSession(currentSession);
          setUser(currentSession?.user || null);
          setLoading(false);
        }
      });

      return () => {
        mounted = false;
        authListener?.subscription?.unsubscribe();
      };
    }

    return () => {
      mounted = false;
    };
  }, [authConfigured]);

  const login = useCallback(async ({ email, password, rememberSession = true }) => {
    setLoading(true);
    try {
      const result = await signInWithEmail({ email, password, rememberSession });
      setUser(result?.user || null);
      setSession(result?.session || null);
      return result;
    } finally {
      setLoading(false);
    }
  }, []);

  const register = useCallback(async ({ fullName, email, password }) => {
    setLoading(true);
    try {
      return await signUpWithEmail({ fullName, email, password });
    } finally {
      setLoading(false);
    }
  }, []);

  const requestPasswordReset = useCallback(async ({ email }) => {
    setLoading(true);
    try {
      return await sendPasswordReset({ email });
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setLoading(true);
    try {
      await signOut();
      setUser(null);
      setSession(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      session,
      isAuthenticated: Boolean(user),
      authConfigured,
      loading,
      login,
      register,
      requestPasswordReset,
      logout,
    }),
    [user, session, authConfigured, loading, login, register, requestPasswordReset, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
