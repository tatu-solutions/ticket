import { useState, useRef, useEffect } from 'react';
import { Sun, Moon, Monitor, Check } from 'lucide-react';
import useThemeStore from '../../store/themeStore';

const OPTIONS = [
  { id: 'light', label: 'Claro', icon: Sun },
  { id: 'dark', label: 'Escuro', icon: Moon },
  { id: 'system', label: 'Sistema', icon: Monitor },
];

const ThemeToggle = () => {
  const { themeMode, theme, setThemeMode } = useThemeStore();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const ActiveIcon = themeMode === 'system' ? Monitor : theme === 'dark' ? Moon : Sun;
  const currentLabel =
    themeMode === 'system'
      ? `Tema: Sistema (${theme === 'dark' ? 'Escuro' : 'Claro'})`
      : themeMode === 'dark'
        ? 'Tema: Escuro'
        : 'Tema: Claro';

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="p-2 text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
        aria-label="Selecionar tema"
        aria-expanded={open}
        title={currentLabel}
      >
        <ActiveIcon className="w-5 h-5" />
      </button>

      {open && (
        <div
          className="absolute right-0 mt-2 w-44 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 py-1.5 z-50"
          role="menu"
        >
          {OPTIONS.map((option) => {
            const Icon = option.icon;
            const isSelected = themeMode === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  setThemeMode(option.id);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2 text-sm transition-colors ${
                  isSelected
                    ? 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 font-medium'
                    : 'text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Icon className="w-4 h-4" />
                  <span>{option.label}</span>
                </span>
                {isSelected && <Check className="w-4 h-4" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ThemeToggle;
