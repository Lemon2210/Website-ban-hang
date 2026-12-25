import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';

const STORAGE_KEY = 'lemon-color-mode';

const getInitialMode = () => {
  if (typeof window === 'undefined') return 'light';
  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (saved === 'dark' || saved === 'light') return saved;
  return 'light';
};

const ColorModeContext = createContext({
  mode: 'light',
  toggleMode: () => {},
  setMode: () => {},
});

export const ColorModeProvider = ({ children }) => {
  const [mode, setModeState] = useState(getInitialMode);
  const location = useLocation();

  const setMode = useCallback((nextMode) => {
    const resolved = nextMode === 'dark' ? 'dark' : 'light';
    setModeState(resolved);
    try {
      window.localStorage.setItem(STORAGE_KEY, resolved);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleMode = useCallback(() => {
    setModeState((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const isAdmin = location.pathname.startsWith('/admin');
    const applied = isAdmin ? 'light' : mode;
    document.documentElement.setAttribute('data-color-mode', applied);
    document.documentElement.setAttribute('data-bs-theme', applied);
  }, [mode, location.pathname]);

  const value = useMemo(() => ({ mode, toggleMode, setMode }), [mode, toggleMode, setMode]);

  return (
    <ColorModeContext.Provider value={value}>
      {children}
    </ColorModeContext.Provider>
  );
};

export const useColorMode = () => useContext(ColorModeContext);
