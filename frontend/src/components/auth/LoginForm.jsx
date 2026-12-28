import React, { useState, useRef } from 'react';
import {
  Mail,
  Lock,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
} from 'lucide-react';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { GoogleSignInButton } from './GoogleSignInButton';

export const LoginForm = ({
  initialEmail = '',
  onLogin,
  onGoogleLogin,
  onForgotPassword,
  onSwitchToRegister,
  onOpenShareToken,
}) => {
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [inviteTokenInput, setInviteTokenInput] = useState('');
  const [showInviteBox, setShowInviteBox] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const errorBannerRef = useRef(null);

  const showDevEmailShortcut =
    import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEMO_ACCOUNTS === 'true';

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
      await onLogin(email.trim(), password, null);
    } catch (err) {
      setError(err.response?.data?.detail || 'Invalid email or password. Please try again.');
      setTimeout(() => errorBannerRef.current?.focus(), 20);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenTokenSubmit = (e) => {
    e.preventDefault();
    const cleaned = inviteTokenInput.trim();
    if (!cleaned) return;
    let token = cleaned;
    try {
      if (cleaned.includes('share=')) {
        const parsed = new URL(cleaned);
        token = parsed.searchParams.get('share') || cleaned;
      }
    } catch {
      // Treat input directly as share token
    }
    onOpenShareToken?.(token);
  };

  return (
    <div className="w-full bg-white rounded-2xl p-6 sm:p-8 border border-[#E5E7EB]/90 shadow-[0_14px_40px_-16px_rgba(11,36,24,0.12)]">
      <div className="mb-6">
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#101722]">
          Welcome back
        </h1>
        <p className="text-sm text-[#344256] mt-1.5">
          Sign in to access your secure encrypted TrustShare workspace.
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
          label="Email address"
          type="email"
          name="email"
          icon={Mail}
          placeholder="you@example.com"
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
              className="text-xs font-medium text-[#15803D] hover:text-[#166534] hover:underline underline-offset-2 transition-colors"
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
            <div className="border-t border-[#E5E7EB] w-full" />
            <span className="px-3 text-[11px] font-medium uppercase tracking-wider text-[#344256]/80 bg-white whitespace-nowrap">
              Or continue with
            </span>
            <div className="border-t border-[#E5E7EB] w-full" />
          </div>
          <GoogleSignInButton
            mode="signin"
            disabled={loading}
            onCredential={async (payload) => {
              setError('');
              await onGoogleLogin({ ...payload, loginPortal: null });
            }}
            onError={(msg) => {
              setError(msg);
              setTimeout(() => errorBannerRef.current?.focus(), 20);
            }}
          />
        </div>
      )}

      {onOpenShareToken && showInviteBox && (
        <div className="mt-4">
          <form onSubmit={handleOpenTokenSubmit} className="space-y-2.5 p-3.5 rounded-xl bg-[#F8FAF8] border border-[#E5E7EB] animate-fade-in">
            <Input
              label="Paste Share Link or Invitation Token"
              type="text"
              name="inviteTokenInput"
              placeholder="Paste URL (?share=...) or token"
              value={inviteTokenInput}
              onChange={(e) => setInviteTokenInput(e.target.value)}
            />
            <div className="flex items-center gap-2">
              <Button type="submit" variant="secondary" size="sm" className="flex-1">
                Open Invitation
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setShowInviteBox(false)}>
                Cancel
              </Button>
            </div>
          </form>
        </div>
      )}

      {showDevEmailShortcut && (
        <div className="mt-4 pt-3 border-t border-[#E5E7EB]">
          <button
            type="button"
            onClick={() => {
              setEmail('intern@trustshare.io');
              setPassword('');
              setError('');
            }}
            className="w-full py-2 px-3 text-xs font-medium text-[#172235] bg-[#F7F8FA] hover:bg-[#DCFCE7] hover:text-[#166534] rounded-xl border border-[#E5E7EB] transition-colors"
          >
            Fill Dev Account Email
          </button>
        </div>
      )}

      <div className="mt-6 space-y-3">
        {onSwitchToRegister && (
          <p className="text-center text-xs text-[#344256]">
            Don&apos;t have an account?{' '}
            <button
              type="button"
              onClick={onSwitchToRegister}
              className="text-[#15803D] hover:text-[#166534] font-semibold inline-flex items-center gap-1 hover:underline underline-offset-2"
            >
              Sign up <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </p>
        )}

        {onOpenShareToken && (
          <div className="pt-3 border-t border-[#E5E7EB]/80 flex items-center justify-center text-[11px] text-[#344256]/85">
            <button
              type="button"
              onClick={() => setShowInviteBox((prev) => !prev)}
              className="inline-flex items-center gap-1.5 hover:text-[#166534] transition-colors"
            >
              <KeyRound className="w-3 h-3 text-[#15803D]" aria-hidden="true" />
              Have an external invitation token?
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
