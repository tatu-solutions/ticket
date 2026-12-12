import { create } from 'zustand';

const STORAGE_KEY = 'backoffice-theme-mode';
const LEGACY_KEY = 'theme';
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

const getSavedThemeMode = () => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_KEY);
    return VALID_MODES.includes(saved) ? saved : 'system';
  } catch {
    return 'system';
  }
};

const saveThemeMode = (mode) => {
  try {
    localStorage.setItem(STORAGE_KEY, mode);
    localStorage.removeItem(LEGACY_KEY);
  } catch (error) {
    console.error('Erro ao salvar tema:', error);
  }
};

let mediaQueryListenerRegistered = false;
const initialMode = getSavedThemeMode();

export const useThemeStore = create((set, get) => ({
  themeMode: initialMode, // 'system' | 'light' | 'dark'
  theme: resolveTheme(initialMode), // 'light' | 'dark'

  setThemeMode: (mode) => {
    const normalizedMode = VALID_MODES.includes(mode) ? mode : 'system';
    const resolved = resolveTheme(normalizedMode);
    applyThemeToDocument(resolved);
    saveThemeMode(normalizedMode);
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
  }
}));

export default useThemeStore;
