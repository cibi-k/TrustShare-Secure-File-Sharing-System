import React, { useState, useRef } from 'react';
import {
  Mail,
  Lock,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
  UserRound,
  Check,
  Info,
  ChevronDown,
} from 'lucide-react';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { GoogleSignInButton } from './GoogleSignInButton';

const ROLE_CARDS = [
  {
    id: 'user',
    label: 'User',
    description: 'Access your secure file workspace.',
    icon: UserRound,
  },
  {
    id: 'admin',
    label: 'Administrator',
    description: 'Manage users, permissions and security activity.',
    icon: ShieldCheck,
  },
];

export const LoginForm = ({
  initialEmail = '',
  onLogin,
  onGoogleLogin,
  onForgotPassword,
  onSwitchToRegister,
  onOpenShareToken,
}) => {
  const [selectedRole, setSelectedRole] = useState('user'); // 'user' | 'admin'
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [inviteTokenInput, setInviteTokenInput] = useState('');
  const [showInviteBox, setShowInviteBox] = useState(false);
  const [showDemoGuide, setShowDemoGuide] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const errorBannerRef = useRef(null);

  const isAdminSelected = selectedRole === 'admin';
  const showDevDemoFill =
    import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEMO_ACCOUNTS === 'true';

  const emailError =
    touched.email && email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      ? 'Please enter a valid email address.'
      : '';

  const handleSelectRole = (roleId) => {
    if (loading || roleId === selectedRole) return;
    setSelectedRole(roleId);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    setTouched({ email: true, password: true });
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      setTimeout(() => errorBannerRef.current?.focus(), 20);
      return;
    }
    setLoading(true);
    try {
      await onLogin(email.trim(), password, selectedRole);
    } catch (err) {
      const detail = err.response?.data?.detail;
      const status = err.response?.status;
      if (status === 403 && detail) {
        setError(detail);
      } else if (status === 401) {
        setError(
          detail ||
            'Invalid email or password, or account does not exist in this environment.'
        );
      } else {
        setError(detail || 'Unable to sign in right now. Please try again.');
      }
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
    <div className="w-full bg-white rounded-2xl p-6 sm:p-8 border border-[#166534]/12 shadow-[0_18px_48px_-18px_rgba(11,36,24,0.14)]">
      {/* Header */}
      <div className="mb-5">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#DCFCE7] text-[#166534] text-[11px] font-semibold mb-2.5 border border-[#15803D]/20">
          {isAdminSelected ? (
            <>
              <ShieldCheck className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
              <span>Administrator Sign-In</span>
            </>
          ) : (
            <>
              <UserRound className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
              <span>Secure Workspace Sign-In</span>
            </>
          )}
        </div>
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#101722]">
          Welcome back
        </h1>
        <p className="text-sm text-[#344256] mt-1">
          Select your sign-in role and verify your credentials with TrustShare.
        </p>
      </div>

      {/* Role Selection Cards */}
      <div className="mb-5">
        <p
          id="role-selector-label"
          className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#344256]/80 mb-2"
        >
          Choose Account Role
        </p>
        <div
          role="radiogroup"
          aria-labelledby="role-selector-label"
          className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
        >
          {ROLE_CARDS.map((role) => {
            const Icon = role.icon;
            const isSelected = selectedRole === role.id;
            return (
              <button
                key={role.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={loading}
                onClick={() => handleSelectRole(role.id)}
                className={`group relative text-left rounded-2xl p-3.5 border transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
                  isSelected
                    ? 'border-[#15803D] bg-[#DCFCE7]/55 ring-2 ring-[#15803D]/20 shadow-[0_8px_20px_-10px_rgba(21,128,61,0.35)]'
                    : 'border-[#E5E7EB] bg-white hover:border-[#15803D]/55 hover:bg-[#DCFCE7]/20 hover:-translate-y-0.5'
                } ${loading ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center border transition-colors duration-200 ${
                      isSelected
                        ? 'bg-[#166534] text-white border-[#166534] shadow-sm'
                        : 'bg-[#DCFCE7]/75 text-[#166534] border-[#15803D]/20 group-hover:bg-[#15803D] group-hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <span
                    aria-hidden="true"
                    className={`w-5 h-5 rounded-full flex items-center justify-center border transition-all duration-200 ${
                      isSelected
                        ? 'bg-[#15803D] border-[#15803D] text-white scale-100'
                        : 'border-[#CBD5E1] bg-white text-transparent scale-90'
                    }`}
                  >
                    <Check className="w-3 h-3" strokeWidth={2.75} />
                  </span>
                </div>
                <p className="text-sm font-semibold text-[#101722] leading-tight">
                  {role.label}
                </p>
                <p className="text-[11px] text-[#344256] mt-1 leading-snug">
                  {role.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Role-aware Administrator Indicator */}
      {isAdminSelected && (
        <div
          role="status"
          className="mb-4 px-3.5 py-2.5 rounded-xl bg-[#0B2418] text-[#DCFCE7] border border-[#166534] text-xs flex items-center gap-2.5 animate-fade-in"
        >
          <ShieldCheck className="w-4 h-4 text-[#4ADE80] shrink-0" aria-hidden="true" />
          <span>
            <strong>Administrator Verification:</strong> Backend RBAC confirms administrator privileges before granting governance access.
          </span>
        </div>
      )}

      {error && (
        <div
          ref={errorBannerRef}
          tabIndex={-1}
          role="alert"
          className="mb-4 px-4 py-3 bg-rose-50/95 border border-rose-200 rounded-xl text-xs text-rose-800 font-medium animate-fade-in focus:outline-none"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
        <Input
          label="Email address"
          type="email"
          name="email"
          icon={Mail}
          placeholder={isAdminSelected ? 'admin@company.com' : 'you@example.com'}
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
            {showPassword ? (
              <EyeOff className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Eye className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {onForgotPassword && (
          <div className="flex justify-end -mt-0.5">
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
          className="w-full mt-1"
        >
          {isAdminSelected ? 'Sign In as Administrator' : 'Sign In to Workspace'}
        </Button>
      </form>

      {onGoogleLogin && (
        <div className="mt-5">
          <div className="relative flex items-center justify-center mb-3.5">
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
              await onGoogleLogin({ ...payload, loginPortal: selectedRole });
            }}
            onError={(msg) => {
              setError(msg);
              setTimeout(() => errorBannerRef.current?.focus(), 20);
            }}
          />
          {isAdminSelected && (
            <p className="mt-1.5 text-[11px] text-center text-[#344256]/75">
              Only existing Google-linked Administrator accounts may sign in to the governance console.
            </p>
          )}
        </div>
      )}

      {/* Mentor Demonstration Mode Guide */}
      <div className="mt-4">
        <button
          type="button"
          onClick={() => setShowDemoGuide((prev) => !prev)}
          aria-expanded={showDemoGuide}
          className="w-full px-3 py-2 rounded-xl border border-[#166534]/15 bg-[#F8FAF8] hover:bg-[#DCFCE7]/45 text-xs font-medium text-[#166534] flex items-center justify-between transition-colors"
        >
          <span className="inline-flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
            Demonstration Mode Instructions
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-200 ${
              showDemoGuide ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {showDemoGuide && (
          <div className="mt-2 p-3.5 rounded-xl border border-[#15803D]/20 bg-[#DCFCE7]/25 text-[11px] text-[#344256] space-y-2 animate-fade-in">
            <p className="font-semibold text-[#101722]">Infosys Springboard Mentor Demo Flow</p>
            <ul className="list-disc pl-4 space-y-1 leading-relaxed">
              <li>
                Every sign-in authenticates directly with the FastAPI backend, issues a JWT + HttpOnly refresh cookie, and enforces PostgreSQL RBAC roles.
              </li>
              <li>
                Selecting <strong>Administrator</strong> with a non-admin account is rejected with <code className="font-mono text-[#166534]">403 Forbidden</code>.
              </li>
              <li>
                {showDevDemoFill
                  ? 'Local demo mode enabled: sign in with your verified User account or test provisioned Administrator credentials manually.'
                  : 'Production security active: public demo seeding is disabled. Sign in with a verified workspace/admin account or Google Sign-In.'}
              </li>
            </ul>
            {showDevDemoFill && (
              <button
                type="button"
                onClick={() => {
                  setSelectedRole('user');
                  setEmail('intern@trustshare.io');
                  setPassword('');
                  setError('');
                }}
                className="w-full py-1.5 px-3 rounded-lg bg-white hover:bg-[#DCFCE7] border border-[#15803D]/30 text-[11px] font-semibold text-[#166534] transition-colors"
              >
                Fill Standard Demo Email (intern@trustshare.io)
              </button>
            )}
          </div>
        )}
      </div>

      {onOpenShareToken && showInviteBox && (
        <div className="mt-3">
          <form
            onSubmit={handleOpenTokenSubmit}
            className="space-y-2.5 p-3.5 rounded-xl bg-[#F8FAF8] border border-[#E5E7EB] animate-fade-in"
          >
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
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowInviteBox(false)}
              >
                Cancel
              </Button>
            </div>
          </form>
        </div>
      )}

      <div className="mt-5 space-y-2.5">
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
          <div className="pt-2.5 border-t border-[#E5E7EB]/80 flex items-center justify-center text-[11px] text-[#344256]/85">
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
