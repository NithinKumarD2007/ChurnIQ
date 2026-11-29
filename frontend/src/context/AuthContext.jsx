import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import {
  isSupabaseConfigured,
  sendPasswordReset,
  signInWithEmail,
  signUpWithEmail,
} from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(false);
  const authConfigured = isSupabaseConfigured();

  const login = useCallback(async ({ email, password, rememberSession }) => {
    setLoading(true);
    try {
      const result = await signInWithEmail({ email, password, rememberSession });
      setUser(result?.user || null);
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
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      authConfigured,
      loading,
      login,
      register,
      requestPasswordReset,
      logout,
    }),
    [user, authConfigured, loading, login, register, requestPasswordReset, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return context;
}
