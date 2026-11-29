import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { ThemeMode } from "../../shared/types";

interface ThemeContextValue {
  theme: ThemeMode;
  resolvedDark: boolean;
  setTheme: (next: ThemeMode) => void;
  hue: number;
  defaultHue: number;
  setHue: (next: number) => void;
  resetHue: () => void;
  syncServerDefaults: (serverHue: number, serverTheme: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function resolveDarkMode(mode: ThemeMode): boolean {
  if (mode === "dark") return true;
  if (mode === "light") return false;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [defaultHue, setDefaultHue] = useState(345);
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem("om_theme");
    if (saved === "light" || saved === "dark" || saved === "system") return saved;
    return "system";
  });
  const [hue, setHueState] = useState<number>(() => {
    const saved = localStorage.getItem("om_hue");
    if (saved !== null && !Number.isNaN(Number(saved))) {
      return Math.max(0, Math.min(360, Number(saved)));
    }
    return 345;
  });
  const [resolvedDark, setResolvedDark] = useState<boolean>(() => resolveDarkMode(theme));

  useEffect(() => {
    const apply = () => {
      const dark = resolveDarkMode(theme);
      setResolvedDark(dark);
      document.documentElement.classList.toggle("dark", dark);
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) {
        metaTheme.setAttribute("content", dark ? "#241f22" : "#ffffff");
      }
    };
    apply();

    if (theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => apply();
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, [theme]);

  useEffect(() => {
    document.documentElement.style.setProperty("--hue", String(hue));
  }, [hue]);

  const setTheme = useCallback((next: ThemeMode) => {
    localStorage.setItem("om_theme", next);
    setThemeState(next);
  }, []);

  const setHue = useCallback((next: number) => {
    const clamped = Math.max(0, Math.min(360, Math.round(next)));
    localStorage.setItem("om_hue", String(clamped));
    setHueState(clamped);
  }, []);

  const resetHue = useCallback(() => {
    localStorage.removeItem("om_hue");
    setHueState(defaultHue);
  }, [defaultHue]);

  const syncServerDefaults = useCallback((serverHue: number, serverTheme: ThemeMode) => {
    setDefaultHue(serverHue);
    if (localStorage.getItem("om_hue") === null) {
      setHueState(serverHue);
    }
    if (localStorage.getItem("om_theme") === null) {
      setThemeState(serverTheme);
    }
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        resolvedDark,
        setTheme,
        hue,
        defaultHue,
        setHue,
        resetHue,
        syncServerDefaults,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
