import { forwardRef, useState } from 'react'
import { Eye, EyeOff, Lock, AlertTriangle } from 'lucide-react'

export const evaluatePasswordStrength = (value = '') => {
  if (!value) return { score: 0, label: '', barColor: '', textColor: '' }
  let score = 0
  if (value.length >= 6) score += 1
  if (value.length >= 8) score += 1
  if (/[A-Z]/.test(value) && /[a-z]/.test(value)) score += 1
  if (/\d/.test(value) && /[^A-Za-z0-9]/.test(value)) score += 1
  else if (/\d/.test(value) && value.length >= 10) score += 1

  const levels = [
    { label: 'Muito fraca', barColor: 'bg-red-500', textColor: 'text-red-600 dark:text-red-400' },
    { label: 'Fraca', barColor: 'bg-red-500', textColor: 'text-red-600 dark:text-red-400' },
    { label: 'Razoável', barColor: 'bg-amber-500', textColor: 'text-amber-600 dark:text-amber-400' },
    { label: 'Boa', barColor: 'bg-blue-500', textColor: 'text-blue-600 dark:text-blue-400' },
    { label: 'Forte', barColor: 'bg-emerald-500', textColor: 'text-emerald-600 dark:text-emerald-400' },
  ]
  const clamped = Math.min(4, Math.max(1, score))
  return { score: clamped, ...levels[clamped] }
}

const PasswordInput = forwardRef(({
  className = '',
  showLockIcon = false,
  showStrength = false,
  strengthValue,
  onChange,
  onKeyUp,
  onKeyDown,
  value,
  ...props
}, ref) => {
  const [visible, setVisible] = useState(false)
  const [capsLockOn, setCapsLockOn] = useState(false)
  const [internalValue, setInternalValue] = useState('')

  const currentVal = strengthValue !== undefined ? strengthValue : (value !== undefined ? value : internalValue)
  const strength = showStrength ? evaluatePasswordStrength(currentVal) : null

  const detectCapsLock = (event) => {
    if (typeof event.getModifierState === 'function') {
      setCapsLockOn(Boolean(event.getModifierState('CapsLock')))
    }
  }

  const handleChange = (event) => {
    setInternalValue(event.target.value)
    onChange?.(event)
  }

  const basePadding = showLockIcon ? 'pl-10 pr-11' : 'pl-3.5 pr-11'

  return (
    <div className="w-full">
      <div className="relative">
        {showLockIcon && (
          <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 pointer-events-none" />
        )}
        <input
          ref={ref}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={handleChange}
          onKeyUp={(e) => {
            detectCapsLock(e)
            onKeyUp?.(e)
          }}
          onKeyDown={(e) => {
            detectCapsLock(e)
            onKeyDown?.(e)
          }}
          className={`w-full ${basePadding} py-2.5 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-colors ${className}`}
          {...props}
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
          title={visible ? 'Ocultar senha' : 'Mostrar senha'}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 focus:outline-none focus:ring-2 focus:ring-primary-500 transition-colors"
        >
          {visible ? <EyeOff className="w-4 h-4 sm:w-5 sm:h-5" /> : <Eye className="w-4 h-4 sm:w-5 sm:h-5" />}
        </button>
      </div>

      {capsLockOn && (
        <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
          <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
          Caps Lock está ativado
        </p>
      )}

      {showStrength && currentVal && (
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
    </div>
  )
})

PasswordInput.displayName = 'PasswordInput'

export default PasswordInput
