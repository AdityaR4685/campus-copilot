import { createContext, useCallback, useContext, useEffect, useState } from 'react';

const ThemeContext = createContext(null);

function getSystemScheme() {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function readStoredScheme() {
  try {
    const val = localStorage.getItem('color-scheme');
    return val === 'light' || val === 'dark' ? val : 'system';
  } catch {
    return 'system';
  }
}

function syncMetaColorScheme(preference) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute('content', preference === 'system' ? 'light dark' : preference);
  }
}

export function ThemeProvider({ children }) {
  const [preference, setPreferenceState] = useState(readStoredScheme);
  const [systemScheme, setSystemScheme] = useState(getSystemScheme);

  useEffect(() => {
    syncMetaColorScheme(preference);
  }, [preference]);

  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e) => setSystemScheme(e.matches ? 'dark' : 'light');
    mq.addEventListener('change', onChange);

    const onStorage = (e) => {
      if (e.key === 'color-scheme') {
        const next = e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : 'system';
        setPreferenceState(next);
      }
    };
    window.addEventListener('storage', onStorage);

    return () => {
      mq.removeEventListener('change', onChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const setTheme = useCallback((nextPref) => {
    const normalized = nextPref === 'light' || nextPref === 'dark' ? nextPref : 'system';
    setPreferenceState(normalized);
    try {
      if (normalized === 'system') {
        localStorage.removeItem('color-scheme');
      } else {
        localStorage.setItem('color-scheme', normalized);
      }
    } catch {
      // Ignore storage errors if blocked
    }
    syncMetaColorScheme(normalized);
  }, []);

  const resolvedScheme = preference === 'system' ? systemScheme : preference;

  const toggleComfortTheme = useCallback(() => {
    const target = resolvedScheme === 'dark' ? 'light' : 'dark';
    if (target === systemScheme) {
      setTheme('system');
    } else {
      setTheme(target);
    }
  }, [resolvedScheme, systemScheme, setTheme]);

  return (
    <ThemeContext.Provider
      value={{
        preference,
        systemScheme,
        resolvedScheme,
        setTheme,
        toggleComfortTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
