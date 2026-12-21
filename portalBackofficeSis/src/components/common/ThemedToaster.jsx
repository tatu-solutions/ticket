import { useEffect, useState } from 'react';
import { Toaster } from 'react-hot-toast';

const readIsDark = () =>
  typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

const ThemedToaster = () => {
  const [isDark, setIsDark] = useState(readIsDark);

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return undefined;
    setIsDark(readIsDark());
    const observer = new MutationObserver(() => {
      setIsDark(readIsDark());
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  return (
    <Toaster
      position="top-right"
      containerStyle={{ zIndex: 99999 }}
      toastOptions={{
        duration: 3500,
        style: isDark
          ? {
              background: '#1f2937',
              color: '#f9fafb',
              border: '1px solid #374151',
              boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.45)',
            }
          : {
              background: '#ffffff',
              color: '#111827',
              border: '1px solid #e5e7eb',
              boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.12)',
            },
        success: {
          iconTheme: {
            primary: '#10b981',
            secondary: isDark ? '#1f2937' : '#ffffff',
          },
        },
        error: {
          iconTheme: {
            primary: '#ef4444',
            secondary: isDark ? '#1f2937' : '#ffffff',
          },
        },
      }}
    />
  );
};

export default ThemedToaster;
