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

const ROLE_CARDS = [
  {
    id: 'individual',
    label: 'User',
    description: 'Personal file vault, folders & authorized sharing.',
    icon: UserRound,
    badge: 'Personal Workspace',
    bannerTitle: 'Personal File Vault',
    bannerText: 'Manage private files, folders, starred documents and personal storage analytics.',
    cta: 'Sign In to User Vault',
    emailPlaceholder: 'you@example.com',
  },
  {
    id: 'admin',
    label: 'Administrator',
    description: 'User governance, permissions & security monitoring.',
    icon: ShieldCheck,
    badge: 'Administrator Sign-In',
    bannerTitle: 'Administrator Verification',
    bannerText: 'Backend RBAC verifies administrator privileges before granting platform governance access.',
    cta: 'Sign In as Administrator',
    emailPlaceholder: 'admin@company.com',
  },
  {
    id: 'organization',
    label: 'Organization',
    description: 'Create teams, invite members & manage shared folders.',
    icon: Building2,
    badge: 'Organization Portal',
    bannerTitle: 'Organization Collaboration',
    bannerText: 'Administer company teams, team member roles, shared folders and organization activity.',
    cta: 'Sign In to Organization',
    emailPlaceholder: 'owner@organization.com',
  },
  {
    id: 'external',
    label: 'External User',
    description: 'View invitations & download files shared with you.',
    icon: MailCheck,
    badge: 'External Access',
    bannerTitle: 'External Collaborator Sandbox',
    bannerText: 'Accept or decline shared invitations cleanly without exposing internal workspaces.',
    cta: 'Sign In as External User',
    emailPlaceholder: 'collaborator@partner.com',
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
  const [selectedRole, setSelectedRole] = useState('individual');
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [inviteTokenInput, setInviteTokenInput] = useState('');
  const [showInviteBox, setShowInviteBox] = useState(false);
  const [showDemoGuide, setShowDemoGuide] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoData, setDemoData] = useState(null);
  const [copiedKey, setCopiedKey] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const errorBannerRef = useRef(null);
  const passwordInputRef = useRef(null);

  const selectedMeta = ROLE_CARDS.find((r) => r.id === selectedRole) || ROLE_CARDS[0];
  const isAdminSelected = selectedRole === 'admin';
  const isExternalSelected = selectedRole === 'external';
  const SelectedIcon = selectedMeta.icon;

  useEffect(() => {
    if (!showDemoGuide || demoData !== null) return;
    let active = true;
    const loadDemoAccounts = async () => {
      setDemoLoading(true);
      try {
        const res = await api.get('/auth/demo-accounts');
        if (active) setDemoData(res.data);
      } catch {
        if (active) {
          setDemoData({
            demo_mode: false,
            accounts: [],
          });
        }
      } finally {
        if (active) setDemoLoading(false);
      }
    };
    loadDemoAccounts();
    return () => {
      active = false;
    };
  }, [showDemoGuide, demoData]);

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
      // Ignore clipboard failures in restricted embedded contexts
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
    <div className="w-full bg-white rounded-2xl p-6 sm:p-8 border border-[#166534]/12 shadow-[0_18px_48px_-18px_rgba(11,36,24,0.14)]">
      {/* Header */}
      <div className="mb-5">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#DCFCE7] text-[#166534] text-[11px] font-semibold mb-2.5 border border-[#15803D]/20">
          <SelectedIcon className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
          <span>{selectedMeta.badge}</span>
        </div>
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#101722]">
          Welcome back
        </h1>
        <p className="text-sm text-[#344256] mt-1">
          Choose your workspace role and sign in to TrustShare.
        </p>
      </div>

      {/* Four-Role Interactive Cards */}
      <div className="mb-4">
        <p
          id="role-selector-label"
          className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#344256]/80 mb-2"
        >
          Select Account Experience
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
                className={`group relative text-left rounded-2xl p-3 border transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
                  isSelected
                    ? 'border-[#15803D] bg-[#DCFCE7]/55 ring-2 ring-[#15803D]/20 shadow-[0_8px_20px_-10px_rgba(21,128,61,0.35)]'
                    : 'border-[#E5E7EB] bg-white hover:border-[#15803D]/55 hover:bg-[#DCFCE7]/20 hover:-translate-y-0.5'
                } ${loading ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}
              >
                <div className="flex items-start justify-between gap-2 mb-1.5">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center border transition-colors duration-200 ${
                      isSelected
                        ? 'bg-[#166534] text-white border-[#166534] shadow-sm'
                        : 'bg-[#DCFCE7]/75 text-[#166534] border-[#15803D]/20 group-hover:bg-[#15803D] group-hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <span
                    aria-hidden="true"
                    className={`w-4 h-4 rounded-full flex items-center justify-center border transition-all duration-200 ${
                      isSelected
                        ? 'bg-[#15803D] border-[#15803D] text-white scale-100'
                        : 'border-[#CBD5E1] bg-white text-transparent scale-90'
                    }`}
                  >
                    <Check className="w-2.5 h-2.5" strokeWidth={2.75} />
                  </span>
                </div>
                <p className="text-[13px] font-semibold text-[#101722] leading-tight">
                  {role.label}
                </p>
                <p className="text-[11px] text-[#344256] mt-0.5 leading-snug">
                  {role.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Role-Specific Context Guidance */}
      <div
        role="status"
        className={`mb-4 px-3.5 py-2.5 rounded-xl border text-xs flex items-start gap-2.5 animate-fade-in ${
          isAdminSelected
            ? 'bg-[#0B2418] text-[#DCFCE7] border-[#166534]'
            : 'bg-[#F8FAF8] text-[#344256] border-[#166534]/15'
        }`}
      >
        <SelectedIcon
          className={`w-4 h-4 shrink-0 mt-0.5 ${
            isAdminSelected ? 'text-[#4ADE80]' : 'text-[#15803D]'
          }`}
          aria-hidden="true"
        />
        <div>
          <p className={`font-semibold ${isAdminSelected ? 'text-white' : 'text-[#101722]'}`}>
            {selectedMeta.bannerTitle}
          </p>
          <p className={`text-[11px] mt-0.5 leading-relaxed ${isAdminSelected ? 'text-[#DCFCE7]/85' : 'text-[#344256]'}`}>
            {selectedMeta.bannerText}
          </p>
        </div>
      </div>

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
          placeholder={selectedMeta.emailPlaceholder}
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
          {selectedMeta.cta}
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

      {/* Expandable Mentor Demonstration Panel */}
      <div className="mt-4">
        <button
          type="button"
          onClick={() => setShowDemoGuide((prev) => !prev)}
          aria-expanded={showDemoGuide}
          className="w-full px-3 py-2 rounded-xl border border-[#166534]/15 bg-[#F8FAF8] hover:bg-[#DCFCE7]/45 text-xs font-medium text-[#166534] flex items-center justify-between transition-colors"
        >
          <span className="inline-flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
            Demonstration Accounts &amp; Role Guide
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-200 ${
              showDemoGuide ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {showDemoGuide && (
          <div className="mt-2 p-3.5 rounded-xl border border-[#15803D]/20 bg-[#DCFCE7]/25 text-[11px] text-[#344256] space-y-2.5 animate-fade-in">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-[#101722]">Infosys Springboard Demo Directory</p>
              <span className="px-2 py-0.5 rounded-full bg-white border border-[#15803D]/20 text-[10px] font-semibold text-[#166534]">
                RBAC Enforced
              </span>
            </div>

            {demoLoading ? (
              <p className="text-[#344256]/80">Checking live demo account availability...</p>
            ) : !demoData?.demo_mode ? (
              <p className="leading-relaxed">
                Public demonstration directory is disabled in this environment. Sign in with a provisioned account, accept an external invitation, or continue with Google.
              </p>
            ) : (
              <div className="space-y-2">
                {demoData.accounts.map((acct) => (
                  <div
                    key={acct.role_key}
                    className="p-2.5 rounded-lg bg-white border border-[#166534]/12 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#101722]">{acct.label}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          acct.available
                            ? 'bg-[#DCFCE7] text-[#166534]'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {acct.status_label}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#344256]/90 leading-snug">{acct.description}</p>
                    {acct.email && (
                      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                        <code className="text-[10.5px] font-mono bg-[#F8FAF8] px-1.5 py-0.5 rounded border border-[#E5E7EB] text-[#101722]">
                          {acct.email}
                        </code>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCopyText(acct.email, `email-${acct.role_key}`)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#E5E7EB] hover:border-[#15803D] text-[10px] font-medium text-[#166534]"
                          >
                            {copiedKey === `email-${acct.role_key}` ? (
                              <>
                                <Check className="w-2.5 h-2.5" aria-hidden="true" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-2.5 h-2.5" aria-hidden="true" />
                                Copy Email
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={!acct.available}
                            onClick={() => handlePickDemoAccount(acct)}
                            className="px-2 py-0.5 rounded bg-[#166534] hover:bg-[#15803D] disabled:opacity-45 text-white text-[10px] font-semibold"
                          >
                            Select Role
                          </button>
                        </div>
                      </div>
                    )}
                    {acct.password && (
                      <div className="flex items-center justify-between gap-2 text-[10px] text-[#344256]">
                        <span>
                          Demo pass:{' '}
                          <code className="font-mono text-[#101722]">{acct.password}</code>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyText(acct.password, `pw-${acct.role_key}`)}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[#E5E7EB] hover:border-[#15803D] text-[#166534]"
                        >
                          {copiedKey === `pw-${acct.role_key}` ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    )}
                    <p className="text-[10px] text-[#344256]/80">{acct.access_instructions}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {onOpenShareToken && (showInviteBox || isExternalSelected) && (
        <div className="mt-3">
          {!showInviteBox && isExternalSelected ? (
            <button
              type="button"
              onClick={() => setShowInviteBox(true)}
              className="w-full py-2 px-3 rounded-xl border border-dashed border-[#15803D]/40 bg-[#DCFCE7]/25 hover:bg-[#DCFCE7]/50 text-xs font-medium text-[#166534] flex items-center justify-center gap-1.5 transition-colors"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
              Open a Share Link or Invitation Token Directly
            </button>
          ) : (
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
          )}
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

        {onOpenShareToken && !isExternalSelected && (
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
