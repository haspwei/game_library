import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

// Поле форми з підписом і підказкою або помилкою. Поле пароля має кнопку показу.
// Решта атрибутів (placeholder, maxLength, autoComplete) передається в input
export default function AuthField({
  id,
  label,
  type = 'text',
  value,
  onChange,
  error,
  hint,
  inputRef,
  ...inputProps
}) {
  const [visible, setVisible] = useState(false)
  const isPassword = type === 'password'

  let className = 'input auth-input'
  if (isPassword) className += ' auth-input-password'
  if (error) className += ' auth-input-invalid'

  return (
    <div className="auth-field">
      <label className="auth-label" htmlFor={id}>
        {label}
      </label>

      <div className="auth-input-wrap">
        <input
          id={id}
          ref={inputRef}
          className={className}
          type={isPassword && visible ? 'text' : type}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          spellCheck={false}
          autoCapitalize="none"
          {...inputProps}
        />

        {isPassword && (
          <button
            type="button"
            className="auth-toggle"
            onClick={() => setVisible(!visible)}
            aria-label={visible ? 'Hide password' : 'Show password'}
          >
            {visible ? (
              <EyeOff className="auth-toggle-icon" aria-hidden="true" />
            ) : (
              <Eye className="auth-toggle-icon" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {error ? (
        <p className="auth-error" id={`${id}-error`} role="alert">
          {error}
        </p>
      ) : (
        hint && <p className="auth-hint">{hint}</p>
      )}
    </div>
  )
}