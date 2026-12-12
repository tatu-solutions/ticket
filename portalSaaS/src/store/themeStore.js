import { create } from 'zustand';
import { persist } from 'zustand/middleware';

const VALID_MODES = ['system', 'light', 'dark'];

export const getSystemTheme = () => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};

export const resolveTheme = (mode) => {
  if (mode === 'dark') return 'dark';
  if (mode === 'light') return 'light';
  return getSystemTheme();
};

export const applyThemeToDocument = (resolvedTheme) => {
  if (typeof document === 'undefined') return;
  const isDark = resolvedTheme === 'dark';
  document.documentElement.classList.toggle('dark', isDark);
  document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
};

let mediaQueryListenerRegistered = false;

export const useThemeStore = create(
  persist(
    (set, get) => ({
      themeMode: 'system', // 'system' | 'light' | 'dark'
      theme: resolveTheme('system'),

      setThemeMode: (mode) => {
        const normalizedMode = VALID_MODES.includes(mode) ? mode : 'system';
        const resolved = resolveTheme(normalizedMode);
        applyThemeToDocument(resolved);
        set({ themeMode: normalizedMode, theme: resolved });
      },

      setTheme: (mode) => {
        get().setThemeMode(mode);
      },

      toggleTheme: () => {
        const nextMode = get().theme === 'dark' ? 'light' : 'dark';
        get().setThemeMode(nextMode);
      },

      initTheme: () => {
        const currentMode = VALID_MODES.includes(get().themeMode) ? get().themeMode : 'system';
        const resolved = resolveTheme(currentMode);
        applyThemeToDocument(resolved);
        set({ themeMode: currentMode, theme: resolved });

        if (
          !mediaQueryListenerRegistered &&
          typeof window !== 'undefined' &&
          typeof window.matchMedia === 'function'
        ) {
          const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
          const handleSystemChange = (event) => {
            if (get().themeMode === 'system') {
              const nextResolved = event.matches ? 'dark' : 'light';
              applyThemeToDocument(nextResolved);
              set({ theme: nextResolved });
            }
          };

          if (typeof mediaQuery.addEventListener === 'function') {
            mediaQuery.addEventListener('change', handleSystemChange);
          } else if (typeof mediaQuery.addListener === 'function') {
            mediaQuery.addListener(handleSystemChange);
          }
          mediaQueryListenerRegistered = true;
        }
      },
    }),
    {
      name: 'saas-theme-storage',
      partialize: (state) => ({ themeMode: state.themeMode }),
      onRehydrateStorage: () => (state) => {
        const mode = VALID_MODES.includes(state?.themeMode) ? state.themeMode : 'system';
        const resolved = resolveTheme(mode);
        applyThemeToDocument(resolved);
        if (state) {
          state.themeMode = mode;
          state.theme = resolved;
        }
      },
    }
  )
);

export default useThemeStore;
