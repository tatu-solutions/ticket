import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  useThemeStore,
  resolveTheme,
  applyThemeToDocument,
} from '../src/store/themeStore';

describe('themeStore (Claro, Escuro e Sistema)', () => {
  let changeListeners = [];
  let systemPrefersDark = false;

  beforeEach(() => {
    changeListeners = [];
    systemPrefersDark = false;
    document.documentElement.classList.remove('dark');
    document.documentElement.style.colorScheme = '';
    localStorage.clear();

    window.matchMedia = vi.fn().mockImplementation((query) => ({
      matches: query === '(prefers-color-scheme: dark)' ? systemPrefersDark : false,
      media: query,
      addEventListener: (_event, cb) => changeListeners.push(cb),
      removeEventListener: vi.fn(),
    }));
  });

  it('resolve o tema do sistema quando o modo é "system"', () => {
    systemPrefersDark = true;
    expect(resolveTheme('system')).toBe('dark');

    systemPrefersDark = false;
    expect(resolveTheme('system')).toBe('light');
  });

  it('aplica e remove a classe "dark" e colorScheme no documento HTML', () => {
    applyThemeToDocument('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe('dark');

    applyThemeToDocument('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe('light');
  });

  it('permite alternar explicitamente entre claro, escuro e sistema', () => {
    const store = useThemeStore.getState();

    store.setThemeMode('dark');
    expect(useThemeStore.getState().themeMode).toBe('dark');
    expect(useThemeStore.getState().theme).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    store.setThemeMode('light');
    expect(useThemeStore.getState().themeMode).toBe('light');
    expect(useThemeStore.getState().theme).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    systemPrefersDark = true;
    store.setThemeMode('system');
    expect(useThemeStore.getState().themeMode).toBe('system');
    expect(useThemeStore.getState().theme).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('toggleTheme alterna com base no tema efetivo atual', () => {
    systemPrefersDark = true;
    useThemeStore.getState().setThemeMode('system');
    expect(useThemeStore.getState().theme).toBe('dark');

    useThemeStore.getState().toggleTheme();
    expect(useThemeStore.getState().themeMode).toBe('light');
    expect(useThemeStore.getState().theme).toBe('light');
  });
});
