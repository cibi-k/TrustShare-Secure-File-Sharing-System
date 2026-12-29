import React, { useState, useRef, useEffect } from 'react';
import {
  Mail,
  Lock,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
  UserRound,
  Building2,
  MailCheck,
  Check,
  Info,
  ChevronDown,
  Copy,
} from 'lucide-react';
import api from '../../services/api';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { GoogleSignInButton } from './GoogleSignInButton';

const ACCOUNT_OPTIONS = [
  { id: 'individual', label: 'User', icon: UserRound },
  { id: 'admin', label: 'Administrator', icon: ShieldCheck },
  { id: 'organization', label: 'Organization', icon: Building2 },
  { id: 'external', label: 'External User', icon: MailCheck },
];

export const LoginForm = ({
  initialEmail = '',
  onLogin,
  onGoogleLogin,
  onForgotPassword,
  onSwitchToRegister,
  onOpenShareToken,
}) => {
  const [selectedRole, setSelectedRole] = useState('individual');
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [inviteTokenInput, setInviteTokenInput] = useState('');
  const [showInviteBox, setShowInviteBox] = useState(false);
  const [showDemoAccess, setShowDemoAccess] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoData, setDemoData] = useState(null);
  const [copiedKey, setCopiedKey] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const errorBannerRef = useRef(null);
  const passwordInputRef = useRef(null);

  useEffect(() => {
    if (!showDemoAccess || demoData !== null) return;
    let active = true;
    const loadDemoAccounts = async () => {
      setDemoLoading(true);
      try {
        const res = await api.get('/auth/demo-accounts');
        if (active) setDemoData(res.data);
      } catch {
        if (active) {
          setDemoData({ demo_mode: false, accounts: [] });
        }
      } finally {
        if (active) setDemoLoading(false);
      }
    };
    loadDemoAccounts();
    return () => {
      active = false;
    };
  }, [showDemoAccess, demoData]);

  const emailError =
    touched.email && email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      ? 'Please enter a valid email address.'
      : '';

  const handleSelectRole = (roleId) => {
    if (loading || roleId === selectedRole) return;
    setSelectedRole(roleId);
    setError('');
  };

  const handleCopyText = async (value, key) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  const handlePickDemoAccount = (acct) => {
    if (!acct) return;
    setSelectedRole(acct.login_portal || 'individual');
    if (acct.email) {
      setEmail(acct.email);
    }
    setPassword('');
    setError('');
    setTimeout(() => passwordInputRef.current?.focus(), 40);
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
    <div className="w-full">
      {/* Form Header */}
      <div className="mb-5">
        <h1 className="font-['Space_Grotesk','Plus_Jakarta_Sans',sans-serif] text-[28px] sm:text-[32px] font-bold tracking-[-0.03em] text-[#191A23] leading-tight">
          Welcome back
        </h1>
        <p className="font-['Plus_Jakarta_Sans','Inter',sans-serif] text-sm text-[#191A23]/65 mt-1">
          Sign in to open your private files.
        </p>
      </div>

      {error && (
        <div
          ref={errorBannerRef}
          tabIndex={-1}
          role="alert"
          className="mb-4 px-4 py-3 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800 font-medium animate-fade-in focus:outline-none"
        >
          {error}
        </div>
      )}

      {/* Authentication Form */}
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
          className="clay-input rounded-2xl"
          required
        />

        <div className="relative">
          <Input
            ref={passwordInputRef}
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
            className="clay-input rounded-2xl pr-11"
            required
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-pressed={showPassword}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute right-3 top-[35px] text-[#191A23]/55 hover:text-[#191A23] transition-colors p-1 rounded-lg"
          >
            {showPassword ? (
              <EyeOff className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Eye className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Account Role Selection Below Password */}
        <div className="pt-1">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <h2
              id="account-type-heading"
              className="text-[11px] font-bold uppercase tracking-[0.11em] text-[#191A23]/75"
            >
              Choose your account
            </h2>
            {onForgotPassword && (
              <button
                type="button"
                onClick={onForgotPassword}
                className="text-xs font-semibold text-[#191A23] hover:underline decoration-[#B9FF66] decoration-2 underline-offset-4 transition-colors"
              >
                Forgot password?
              </button>
            )}
          </div>
          <div
            role="radiogroup"
            aria-labelledby="account-type-heading"
            className="grid grid-cols-2 gap-2.5"
          >
            {ACCOUNT_OPTIONS.map((option) => {
              const Icon = option.icon;
              const isSelected = selectedRole === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  disabled={loading}
                  onClick={() => handleSelectRole(option.id)}
                  className={`group w-full min-h-[52px] px-2.5 lg:px-3 py-2.5 rounded-2xl flex items-center justify-between gap-1.5 lg:gap-2 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#191A23] ${
                    isSelected
                      ? 'clay-chip-selected text-[#191A23]'
                      : 'clay-chip text-[#191A23] hover:-translate-y-0.5'
                  } ${loading ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}
                >
                  <span className="flex items-center gap-1.5 lg:gap-2.5 min-w-0">
                    <span
                      className={`w-6 h-6 lg:w-7 lg:h-7 rounded-xl flex items-center justify-center shrink-0 transition-colors duration-200 ${
                        isSelected
                          ? 'bg-[#191A23] text-[#B9FF66] shadow-sm'
                          : 'bg-[#F3F3F3] text-[#191A23] group-hover:bg-[#B9FF66] group-hover:text-[#191A23]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-[12px] lg:text-[13px] font-semibold leading-tight break-words">
                      {option.label}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={`w-3.5 h-3.5 lg:w-4 lg:h-4 rounded-full flex items-center justify-center border shrink-0 transition-all duration-200 ${
                      isSelected
                        ? 'bg-[#191A23] border-[#191A23] text-[#B9FF66] scale-100'
                        : 'border-[#191A23]/25 bg-white text-transparent scale-90'
                    }`}
                  >
                    <Check className="w-2.5 h-2.5" strokeWidth={3} />
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <Button
          type="submit"
          variant="lime"
          size="lg"
          isLoading={loading}
          className="w-full !rounded-2xl mt-2 hover:-translate-y-0.5 transition-all duration-200"
        >
          Sign in
        </Button>
      </form>

      {onGoogleLogin && (
        <div className="mt-5">
          <div className="relative flex items-center justify-center mb-3.5">
            <div className="border-t border-[#191A23]/12 w-full" />
            <span className="px-3 text-[11px] font-medium uppercase tracking-wider text-[#191A23]/55 bg-transparent whitespace-nowrap">
              Or continue with
            </span>
            <div className="border-t border-[#191A23]/12 w-full" />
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
        </div>
      )}

      {/* Account Creation & External Invite Links */}
      <div className="mt-5 space-y-2.5">
        {onSwitchToRegister && (
          <p className="text-center text-xs text-[#191A23]/70">
            Don&apos;t have an account?{' '}
            <button
              type="button"
              onClick={onSwitchToRegister}
              className="text-[#191A23] font-bold inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#B9FF66]/45 hover:bg-[#B9FF66] transition-colors"
            >
              Create account <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </p>
        )}

        {onOpenShareToken && (
          <div className="text-center">
            <button
              type="button"
              onClick={() => setShowInviteBox((prev) => !prev)}
              className="text-[11px] font-medium text-[#191A23]/70 hover:text-[#191A23] inline-flex items-center gap-1.5 transition-colors"
            >
              <KeyRound className="w-3 h-3 text-[#191A23]" aria-hidden="true" />
              Have an external invitation token?
            </button>
          </div>
        )}
      </div>

      {onOpenShareToken && showInviteBox && (
        <form
          onSubmit={handleOpenTokenSubmit}
          className="mt-3 space-y-2.5 p-3.5 clay-soft-card rounded-2xl animate-fade-in"
        >
          <Input
            label="Paste Share Link or Invitation Token"
            type="text"
            name="inviteTokenInput"
            placeholder="Paste URL (?share=...) or token"
            value={inviteTokenInput}
            onChange={(e) => setInviteTokenInput(e.target.value)}
            className="clay-input rounded-xl"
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
      )}

      {/* Clean Separate Expandable Demo Access */}
      <div className="mt-5 pt-4 border-t border-[#191A23]/12">
        <button
          type="button"
          onClick={() => setShowDemoAccess((prev) => !prev)}
          aria-expanded={showDemoAccess}
          className="w-full px-3.5 py-2.5 rounded-2xl clay-soft-card hover:bg-[#F3F3F3] text-xs font-semibold text-[#191A23] flex items-center justify-between transition-colors"
        >
          <span className="inline-flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 text-[#191A23]" aria-hidden="true" />
            Demo access
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-200 ${
              showDemoAccess ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {showDemoAccess && (
          <div className="mt-2.5 p-3 rounded-2xl clay-soft-card text-[11px] text-[#191A23]/75 space-y-2 animate-fade-in">
            {demoLoading ? (
              <p className="text-[#191A23]/65">Checking provisioned demo accounts...</p>
            ) : !demoData?.demo_mode ? (
              <p className="leading-relaxed">
                Demo access is disabled in this environment. Sign in with a provisioned workspace account or invitation.
              </p>
            ) : (
              <div className="space-y-2">
                {demoData.accounts.map((acct) => (
                  <div
                    key={acct.role_key}
                    className="p-2.5 rounded-xl bg-white border border-[#191A23]/12 space-y-1 shadow-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#191A23]">{acct.label}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                          acct.available
                            ? 'bg-[#B9FF66] text-[#191A23]'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {acct.status_label}
                      </span>
                    </div>
                    {acct.available && acct.email ? (
                      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                        <code className="text-[10.5px] font-mono bg-[#F3F3F3] px-1.5 py-0.5 rounded border border-[#191A23]/12 text-[#191A23]">
                          {acct.email}
                        </code>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCopyText(acct.email, `email-${acct.role_key}`)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#191A23]/20 hover:border-[#191A23] text-[10px] font-medium text-[#191A23]"
                          >
                            {copiedKey === `email-${acct.role_key}` ? (
                              <>
                                <Check className="w-2.5 h-2.5" aria-hidden="true" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-2.5 h-2.5" aria-hidden="true" />
                                Copy
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePickDemoAccount(acct)}
                            className="px-2 py-0.5 rounded bg-[#191A23] hover:bg-[#B9FF66] hover:text-[#191A23] text-white text-[10px] font-semibold transition-colors"
                          >
                            Select
                          </button>
                        </div>
                      </div>
                    ) : null}
                    {acct.available && acct.password && (
                      <div className="flex items-center justify-between gap-2 text-[10px] text-[#191A23]/75">
                        <span>
                          Demo pass:{' '}
                          <code className="font-mono text-[#191A23]">{acct.password}</code>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyText(acct.password, `pw-${acct.role_key}`)}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[#191A23]/20 hover:border-[#191A23] text-[#191A23]"
                        >
                          {copiedKey === `pw-${acct.role_key}` ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    )}
                    <p className="text-[10px] text-[#191A23]/65">{acct.access_instructions}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
