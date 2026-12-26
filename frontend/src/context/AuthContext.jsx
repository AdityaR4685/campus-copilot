import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { API_BASE_URL, apiRequest } from '../lib/api.js';
import { isSupabaseClientConfigured, supabase } from '../lib/supabase.js';
import { useTheme } from './ThemeContext.jsx';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { setTheme } = useTheme();
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [backendStatus, setBackendStatus] = useState(null);

  const checkBackendHealth = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/health`);
      const data = await res.json().catch(() => null);
      setBackendStatus(data);
    } catch {
      setBackendStatus({ status: 'unreachable', config: { ready: false, missing: [] } });
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!supabase) return null;
    try {
      const data = await apiRequest('/auth/me');
      setProfile(data.user);
      // Apply saved DB theme preference if the browser has no explicit local override
      try {
        const hasLocalOverride = localStorage.getItem('color-scheme') !== null;
        if (!hasLocalOverride && data.user?.preferredTheme && data.user.preferredTheme !== 'system') {
          setTheme(data.user.preferredTheme);
        }
      } catch {
        // Ignore storage access failures
      }
      return data.user;
    } catch {
      return null;
    }
  }, [setTheme]);

  useEffect(() => {
    checkBackendHealth();

    if (!isSupabaseClientConfigured || !supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        const activeSession = data?.session || null;
        setSession(activeSession);
        setUser(activeSession?.user || null);
        if (activeSession?.user) {
          refreshProfile().finally(() => {
            if (mounted) setLoading(false);
          });
        } else {
          setLoading(false);
        }
      })
      .catch(() => {
        if (mounted) setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'INITIAL_SESSION') return;
      setSession(nextSession);
      setUser(nextSession?.user || null);
      if (nextSession?.user) {
        refreshProfile();
      } else {
        setProfile(null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [checkBackendHealth, refreshProfile]);

  const signIn = async ({ email, password }) => {
    if (!supabase) {
      throw new Error(
        'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to frontend/.env.'
      );
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  };

  const signUp = async ({ fullName, email, password }) => {
    if (!supabase) {
      throw new Error(
        'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to frontend/.env.'
      );
    }
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName.trim(),
        },
      },
    });
    if (error) throw error;
    return data;
  };

  const signOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setUser(null);
    setProfile(null);
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        setProfile,
        loading,
        isConfigured: isSupabaseClientConfigured,
        backendStatus,
        checkBackendHealth,
        refreshProfile,
        signIn,
        signUp,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
