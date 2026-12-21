import { useState } from 'react';
import { clsx } from 'clsx';
import { Eye, EyeOff, AlertTriangle } from 'lucide-react';

export const evaluatePasswordStrength = (value = '') => {
  if (!value) return { score: 0, label: '', barColor: '', textColor: '' };
  let score = 0;
  if (value.length >= 6) score += 1;
  if (value.length >= 8) score += 1;
  if (/[A-Z]/.test(value) && /[a-z]/.test(value)) score += 1;
  if (/\d/.test(value) && /[^A-Za-z0-9]/.test(value)) score += 1;
  else if (/\d/.test(value) && value.length >= 10) score += 1;

  const levels = [
    { label: 'Muito fraca', barColor: 'bg-red-500', textColor: 'text-red-600 dark:text-red-400' },
    { label: 'Fraca', barColor: 'bg-red-500', textColor: 'text-red-600 dark:text-red-400' },
    { label: 'Razoável', barColor: 'bg-amber-500', textColor: 'text-amber-600 dark:text-amber-400' },
    { label: 'Boa', barColor: 'bg-blue-500', textColor: 'text-blue-600 dark:text-blue-400' },
    { label: 'Forte', barColor: 'bg-emerald-500', textColor: 'text-emerald-600 dark:text-emerald-400' },
  ];
  const clamped = Math.min(4, Math.max(1, score));
  return { score: clamped, ...levels[clamped] };
};

const Input = ({
  label,
  type = 'text',
  name,
  value,
  onChange,
  placeholder,
  error,
  helperText,
  disabled = false,
  required = false,
  icon,
  showStrength = false,
  className,
  onKeyUp,
  onKeyDown,
  ...props
}) => {
  const isPassword = type === 'password';
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);

  const effectiveType = isPassword ? (showPassword ? 'text' : 'password') : type;
  const strength = isPassword && showStrength ? evaluatePasswordStrength(String(value || '')) : null;

  const detectCapsLock = (event) => {
    if (isPassword && typeof event.getModifierState === 'function') {
      setCapsLockOn(Boolean(event.getModifierState('CapsLock')));
    }
  };

  return (
    <div className={clsx('w-full', className)}>
      {label && (
        <label htmlFor={name} className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
          {label}
          {required && <span className="text-red-500 ml-1">*</span>}
        </label>
      )}
      <div className="relative">
        {icon && (
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
            {icon}
          </div>
        )}
        <input
          type={effectiveType}
          id={name}
          name={name}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          disabled={disabled}
          required={required}
          onKeyUp={(e) => {
            detectCapsLock(e);
            onKeyUp?.(e);
          }}
          onKeyDown={(e) => {
            detectCapsLock(e);
            onKeyDown?.(e);
          }}
          className={clsx(
            'block w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-400 shadow-sm transition-colors',
            'focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500',
            'disabled:bg-gray-100 dark:disabled:bg-gray-800 disabled:cursor-not-allowed',
            icon && 'pl-10',
            isPassword && 'pr-10',
            error && 'border-red-500 focus:border-red-500 focus:ring-red-500',
            'sm:text-sm'
          )}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
            title={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
            className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 disabled:opacity-40"
          >
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        )}
      </div>

      {capsLockOn && (
        <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
          <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
          Caps Lock está ativado
        </p>
      )}

      {strength && value && (
        <div className="mt-2 space-y-1">
          <div className="grid grid-cols-4 gap-1.5">
            {[1, 2, 3, 4].map((level) => (
              <div
                key={level}
                className={`h-1.5 rounded-full transition-colors ${
                  strength.score >= level ? strength.barColor : 'bg-gray-200 dark:bg-gray-700'
                }`}
              />
            ))}
          </div>
          <p className={`text-xs font-medium ${strength.textColor}`}>
            Força da senha: {strength.label}
          </p>
        </div>
      )}

      {error && (
        <p className="mt-1 text-sm text-red-600 dark:text-red-400">{error}</p>
      )}
      {!error && helperText && (
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{helperText}</p>
      )}
    </div>
  );
};

export default Input;
