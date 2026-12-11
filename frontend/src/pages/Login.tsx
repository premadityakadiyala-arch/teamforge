import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { useAuthStore } from '../store/authStore';
import { AuthCard, AuthInput, AuthError } from '../components/auth/AuthCard';

export default function Login() {
  const navigate = useNavigate();
  const { login, error, loading, clearError } = useAuthStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    try {
      await login(email, password);
      navigate('/');
    } catch {
      // Error handled in store
    }
  };

  return (
    <AuthCard
      title="Sign in to your account"
      subtitle="Enter your email and password to access TeamForge"
    >
      {error && <AuthError message={error} />}
      <form onSubmit={handleSubmit} className="space-y-6">
        <AuthInput
          id="email"
          label="Email address"
          type="email"
          placeholder="you@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
        />
        <AuthInput
          id="password"
          label="Password"
          type="password"
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          showPasswordToggle
        />
        <motion.button
          type="submit"
          disabled={loading}
          className="btn btn-primary w-full py-3"
          style={{ fontSize: 'var(--text-base)', padding: 'var(--space-3) var(--space-8)' }}
          whileHover={{ y: -1, scale: [1, 1.01, 1] }}
          whileTap={{ scale: 0.98 }}
          aria-busy={loading}
        >
          {loading ? (
            <span className="flex items-center justify-center gap-2">
              <span className="animate-spin" style={{ display: 'inline-block', width: '16px', height: '16px', borderWidth: '2px' }}>
                <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
              </span>
              <span style={{ fontFamily: 'var(--font-ui)' }}>Signing in...</span>
            </span>
          ) : (
            <span className="flex items-center justify-center gap-2" style={{ fontFamily: 'var(--font-ui)' }}>
              Sign in
              <ArrowRight className="w-4 h-4" />
            </span>
          )}
        </motion.button>

        <div className="text-center mt-6">
          <p style={{ color: 'var(--fg-muted)', fontFamily: 'var(--font-ui)', fontSize: 'var(--text-sm)' }}>
            Don't have an account?{' '}
            <Link
              to="/signup"
              className="font-medium"
              style={{ color: 'var(--agent-pm)', textDecoration: 'none' }}
            >
              Create an account
            </Link>
          </p>
        </div>
      </form>
    </AuthCard>
  );
}