import React, { useState, useRef } from 'react';
import { Mail, Lock, ArrowRight, ArrowLeft, FolderLock, Eye, EyeOff } from 'lucide-react';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { GoogleSignInButton } from './GoogleSignInButton';

export const LoginForm = ({
  onLogin,
  onGoogleLogin,
  onForgotPassword,
  onSwitchToRegister,
  onBackToLanding,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const errorBannerRef = useRef(null);

  const showDevEmailShortcuts =
    import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEMO_ACCOUNTS === 'true';

  const devEmailShortcuts = [
    { label: 'User', email: 'intern@trustshare.io' },
    { label: 'Admin', email: 'admin@trustshare.io' },
    { label: 'Guest', email: 'guest@trustshare.io' },
  ];

  const handleFillDevEmail = (acc) => {
    setEmail(acc.email);
    setPassword('');
    setError('');
  };

  const emailError =
    touched.email && email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      ? 'Please enter a valid email address.'
      : '';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setTouched({ email: true, password: true });
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      setTimeout(() => errorBannerRef.current?.focus(), 20);
      return;
    }
    setLoading(true);
    try {
      await onLogin(email.trim(), password);
    } catch (err) {
      setError(err.response?.data?.detail || 'Invalid email or password. Please try again.');
      setTimeout(() => errorBannerRef.current?.focus(), 20);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md glass-panel rounded-3xl p-7 sm:p-9 animate-slide-up">
      {onBackToLanding && (
        <button
          type="button"
          onClick={onBackToLanding}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#344256] hover:text-[#166534] mb-5 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to overview
        </button>
      )}

      <div className="text-center mb-7">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-[#0B2418] text-[#DCFCE7] mb-4 shadow-sm border border-[#DCFCE7]/20">
          <FolderLock className="w-5 h-5" aria-hidden="true" />
        </div>
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#101722]">
          Sign in to TrustShare
        </h1>
        <p className="text-sm text-[#344256] mt-1.5">
          Access your encrypted workspace and audit records
        </p>
      </div>

      {error && (
        <div
          ref={errorBannerRef}
          tabIndex={-1}
          role="alert"
          className="mb-5 px-4 py-3 bg-rose-50/90 border border-rose-200 rounded-xl text-xs text-rose-800 font-medium animate-fade-in focus:outline-none"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <Input
          label="Work email"
          type="email"
          name="email"
          icon={Mail}
          placeholder="name@company.com"
          value={email}
          error={emailError}
          onBlur={() => setTouched((prev) => ({ ...prev, email: true }))}
          onChange={(e) => {
            setEmail(e.target.value);
            if (error) setError('');
          }}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="next"
          required
        />

        <div className="relative">
          <Input
            label="Password"
            type={showPassword ? 'text' : 'password'}
            name="password"
            icon={Lock}
            placeholder="Enter your password"
            value={password}
            onBlur={() => setTouched((prev) => ({ ...prev, password: true }))}
            onChange={(e) => {
              setPassword(e.target.value);
              if (error) setError('');
            }}
            autoComplete="current-password"
            enterKeyHint="done"
            className="pr-11"
            required
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-pressed={showPassword}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute right-3 top-[35px] text-[#344256]/70 hover:text-[#166534] transition-colors p-1 rounded-lg"
          >
            {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
          </button>
        </div>

        {onForgotPassword && (
          <div className="flex justify-end -mt-1">
            <button
              type="button"
              onClick={onForgotPassword}
              className="text-xs font-medium text-[#15803D] hover:text-[#166534] underline underline-offset-2"
            >
              Forgot password?
            </button>
          </div>
        )}

        <Button
          type="submit"
          variant="primary"
          size="lg"
          isLoading={loading}
          className="w-full mt-2"
        >
          Sign In
        </Button>
      </form>

      {onGoogleLogin && (
        <div className="mt-5">
          <div className="relative flex items-center justify-center mb-4">
            <div className="border-t border-[#166534]/15 w-full" />
            <span className="px-3 text-[11px] font-medium uppercase tracking-wider text-[#344256] bg-white/80 whitespace-nowrap">
              Or continue with
            </span>
            <div className="border-t border-[#166534]/15 w-full" />
          </div>
          <GoogleSignInButton
            mode="signin"
            disabled={loading}
            onCredential={async (payload) => {
              setError('');
              await onGoogleLogin(payload);
            }}
            onError={(msg) => {
              setError(msg);
              setTimeout(() => errorBannerRef.current?.focus(), 20);
            }}
          />
        </div>
      )}

      {showDevEmailShortcuts && (
        <div className="mt-6 pt-5 border-t border-[#166534]/12">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#344256]/70 text-center mb-2.5">
            Local dev email shortcuts
          </p>
          <div className="grid grid-cols-3 gap-2">
            {devEmailShortcuts.map((acc) => (
              <button
                key={acc.label}
                type="button"
                onClick={() => handleFillDevEmail(acc)}
                className="py-2 px-2 text-xs font-medium text-[#172235] bg-white/80 hover:bg-[#DCFCE7] hover:text-[#166534] rounded-xl border border-[#E5E7EB] hover:border-[#15803D]/35 transition-colors"
              >
                {acc.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <p className="mt-6 text-center text-xs text-[#344256]">
        Need a workspace account?{' '}
        <button
          type="button"
          onClick={onSwitchToRegister}
          className="text-[#15803D] hover:text-[#166534] font-semibold inline-flex items-center gap-1 hover:underline"
        >
          Create account <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </p>
    </div>
  );
};
