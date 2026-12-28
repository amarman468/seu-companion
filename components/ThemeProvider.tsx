"use client";

import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { flushSync } from "react-dom";
import { Moon, Sun } from "lucide-react";
import { useUiConfig } from "@/components/studio/StudioContext";

type Theme = "dark" | "light";

interface ThemeContextValue {
  theme: Theme;
  mounted: boolean;
  toggleTheme: (e?: React.MouseEvent<HTMLElement>) => void;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "dark",
  mounted: false,
  toggleTheme: () => {},
  setTheme: () => {},
});

const STORAGE_KEY = "seu_theme";

function applyThemeToDom(theme: Theme) {
  const root = document.documentElement;
  if (theme === "light") {
    root.classList.add("light");
    root.classList.remove("dark");
    root.style.colorScheme = "light";
  } else {
    root.classList.remove("light");
    root.classList.add("dark");
    root.style.colorScheme = "dark";
  }
  document.querySelectorAll('meta[name="theme-color"]').forEach((metaTheme) => {
    metaTheme.setAttribute("content", theme === "light" ? "#f4f6fa" : "#0b1220");
  });
}

function getSavedTheme(): Theme | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // Ignore storage errors
  }
  return null;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const ui = useUiConfig();
  const defaultMode = ui.theme.defaultMode;
  const reducedMotion = ui.theme.reducedMotion;
  // Always initialize deterministically to "dark" so SSR and initial hydration match 100%.
  const [theme, setThemeState] = useState<Theme>("dark");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const resolveFromMode = (): Theme => {
      const saved = getSavedTheme();
      if (saved) return saved;
      if (defaultMode === "light") return "light";
      if (defaultMode === "system") {
        return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
      }
      return "dark";
    };

    const next = resolveFromMode();
    applyThemeToDom(next);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setThemeState(next);
    setMounted(true);

    if (defaultMode !== "system") return;

    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onSystemThemeChange = (e: MediaQueryListEvent) => {
      if (getSavedTheme()) return;
      const sysTheme: Theme = e.matches ? "light" : "dark";
      applyThemeToDom(sysTheme);
      setThemeState(sysTheme);
    };
    mq.addEventListener("change", onSystemThemeChange);
    return () => mq.removeEventListener("change", onSystemThemeChange);
  }, [defaultMode]);

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
    applyThemeToDom(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleTheme = useCallback(
    (e?: React.MouseEvent<HTMLElement>) => {
      const next: Theme = theme === "dark" ? "light" : "dark";
      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => { ready: Promise<void> };
      };
      const prefersReduced =
        reducedMotion ||
        (typeof window !== "undefined" &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches);

      if (!doc.startViewTransition || prefersReduced) {
        setTheme(next);
        return;
      }

      let x = e?.clientX ?? window.innerWidth - 40;
      let y = e?.clientY ?? 32;
      if (e && e.clientX === 0 && e.clientY === 0 && e.currentTarget) {
        const rect = e.currentTarget.getBoundingClientRect();
        x = rect.left + rect.width / 2;
        y = rect.top + rect.height / 2;
      }
      const maxRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      const transition = doc.startViewTransition(() => {
        flushSync(() => {
          setTheme(next);
        });
      });

      transition.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${maxRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 320,
              easing: "cubic-bezier(0.77, 0, 0.175, 1)",
              pseudoElement: "::view-transition-new(root)",
            }
          );
        })
        .catch(() => {});
    },
    [theme, setTheme, reducedMotion]
  );

  return (
    <ThemeContext.Provider value={{ theme, mounted, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { theme, mounted, toggleTheme } = useTheme();
  const isLight = mounted && theme === "light";

  return (
    <button
      type="button"
      onClick={(e) => toggleTheme(e)}
      aria-label={isLight ? "Switch to dark mode" : "Switch to light mode"}
      title={isLight ? "Switch to dark mode" : "Switch to light mode"}
      className={`inline-flex items-center justify-center min-w-10 min-h-10 p-2 rounded-xl text-text-muted hover:text-text-primary hover:bg-bg-card-hover transition-colors ${className}`}
    >
      {isLight ? <Moon className="w-4.5 h-4.5" /> : <Sun className="w-4.5 h-4.5" />}
    </button>
  );
}
