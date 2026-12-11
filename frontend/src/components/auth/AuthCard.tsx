import { useState } from 'react';

interface AuthCardProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

/**
 * Centered card for auth flows (Login / Signup).
 * Keeps layout consistent across both pages.
 */
export function AuthCard({ title, subtitle, children }: AuthCardProps) {
  return (
    <div
      className="flex items-center justify-center min-h-screen px-4 sm:px-6 lg:px-8"
      style={{ backgroundColor: 'var(--bg)' }}
    >
      <div className="glass-panel w-full max-w-md p-8">
        <div className="space-y-2">
          <div
            className="flex items-center gap-2 mb-6"
            style={{ color: 'var(--brand-from)' }}
          >
            <span style={{
              fontSize: 'var(--text-2xl)',
              fontFamily: 'var(--font-ui)',
              fontWeight: 700,
            }}>TeamForge</span>
          </div>
          <h1 className="text-center" style={{
            fontSize: 'var(--text-2xl)',
            fontWeight: 700,
            color: 'var(--fg)',
            fontFamily: 'var(--font-ui)',
            lineHeight: 'var(--leading-tight)',
            marginBottom: 'var(--space-2)',
          }}>
            {title}
          </h1>
          <p className="text-center text-sm" style={{
            color: 'var(--fg-muted)',
            fontFamily: 'var(--font-ui)',
            lineHeight: 'var(--leading-relaxed)',
          }}>
            {subtitle}
          </p>
        </div>

        <div className="mt-8">{children}</div>
      </div>
    </div>
  );
}

/**
 * Auth input wrapper with label, input element, and error message.
 */
export function AuthInput({
  id,
  label,
  type,
  placeholder,
  value,
  onChange,
  error,
  required = true,
  autoComplete,
  showPasswordToggle = false,
}: {
  id: string;
  label: string;
  type: string;
  placeholder?: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  error?: string | boolean;
  required?: boolean;
  autoComplete?: string;
  showPasswordToggle?: boolean;
}) {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="label" style={{ color: 'var(--fg)' }}>
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={showPasswordToggle && showPassword ? 'text' : type}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          required={required}
          autoComplete={autoComplete}
          className="input"
          style={{
            paddingRight: showPasswordToggle ? '40px' : '16px',
            borderColor: error ? 'var(--risk-high-border)' : 'var(--border)',
          }}
        />
        {showPasswordToggle && (
          <button
            type="button"
            className="absolute right-3 top-1/2 -translate-y-1/2"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            <span className="text-xs" style={{ color: 'var(--fg-subtle)' }}>
              {showPassword ? '🙈' : '👁'}
            </span>
          </button>
        )}
      </div>
      {error && (
        <p className="text-xs" style={{ color: 'var(--risk-high)', fontFamily: 'var(--font-ui)' }} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Auth error banner shown at the top of the form.
 */
export function AuthError({ message }: { message: string }) {
  return (
    <div className="mb-6 rounded-lg p-4" style={{
      background: 'var(--risk-high-bg)',
      border: '1px solid var(--risk-high-border)',
      color: 'var(--risk-high)',
      fontSize: 'var(--text-sm)',
      fontFamily: 'var(--font-ui)',
    }} role="alert">
      {message}
    </div>
  );
}