import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { fetchApi } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState('');

  const refreshUser = useCallback(async () => {
    try {
      const { user: currentUser } = await fetchApi('/api/auth/me');
      setUser(currentUser);
      setAuthError('');
      return currentUser;
    } catch (error) {
      if (error.status === 401) {
        setUser(null);
        setAuthError('');
        return null;
      }
      setAuthError(error.message);
      throw error;
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchApi('/api/auth/me')
      .then(({ user: currentUser }) => {
        if (active) {
          setUser(currentUser);
          setAuthError('');
        }
      })
      .catch((error) => {
        if (!active) return;
        if (error.status === 401) {
          setUser(null);
          setAuthError('');
        } else {
          setAuthError(error.message);
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (credentials) => {
    const result = await fetchApi('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
    });
    setUser(result.user);
    setAuthError('');
    return result;
  }, []);

  const signup = useCallback(async (credentials) => {
    const result = await fetchApi('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
    });
    setUser(result.user);
    setAuthError('');
    return result;
  }, []);

  const logout = useCallback(async () => {
    await fetchApi('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setAuthError('');
  }, []);

  const value = useMemo(() => ({
    user,
    isLoading,
    authError,
    login,
    signup,
    logout,
    refreshUser,
  }), [user, isLoading, authError, login, signup, logout, refreshUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
