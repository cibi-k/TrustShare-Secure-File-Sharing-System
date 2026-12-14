import React, { useState, useRef } from 'react';
import { Mail, Lock, User, ArrowLeft, FolderLock, Eye, EyeOff } from 'lucide-react';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';

export const RegisterForm = ({ onRegister, onSwitchToLogin, onBackToLanding }) => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState('User');
  const [touched, setTouched] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const errorBannerRef = useRef(null);

  const pwMismatch =
    touched.confirmPassword && confirmPassword && password !== confirmPassword
      ? 'Passwords do not match.'
      : '';

  const pwLengthErr =
    touched.password && password && password.length < 6
      ? 'Use at least 6 characters.'
      : '';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setTouched({ fullName: true, email: true, password: true, confirmPassword: true });

    if (!fullName.trim() || !email.trim()) {
      setError('Full name and email address are required.');
      setTimeout(() => errorBannerRef.current?.focus(), 20);
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      setTimeout(() => errorBannerRef.current?.focus(), 20);
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      setTimeout(() => errorBannerRef.current?.focus(), 20);
      return;
    }

    setLoading(true);
    try {
      await onRegister(fullName.trim(), email.trim(), password, role);
    } catch (err) {
      setError(err.response?.data?.detail || 'Registration failed. Please check your details.');
      setTimeout(() => errorBannerRef.current?.focus(), 20);
    } finally {
      setLoading(false);
    }
  };

  const roles = [
    { id: 'User', label: 'User', desc: 'Upload, manage, preview, and share encrypted files' },
    { id: 'Admin', label: 'Admin', desc: 'Full workspace, audit logs, reports, and security center' },
    { id: 'Guest', label: 'Guest', desc: 'Read-only access to shared workspace files' },
  ];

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

      <div className="text-center mb-6">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-[#0B2418] text-[#DCFCE7] mb-4 shadow-sm border border-[#DCFCE7]/20">
          <FolderLock className="w-5 h-5" aria-hidden="true" />
        </div>
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#101722]">
          Create your account
        </h1>
        <p className="text-sm text-[#344256] mt-1.5">
          Provision a role-scoped TrustShare workspace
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

      <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
        <Input
          label="Full name"
          type="text"
          name="fullName"
          icon={User}
          placeholder="Alex Morgan"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          autoComplete="name"
          enterKeyHint="next"
          required
        />

        <Input
          label="Work email"
          type="email"
          name="email"
          icon={Mail}
          placeholder="name@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="next"
          required
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="relative">
            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              name="password"
              icon={Lock}
              placeholder="Min. 6 chars"
              value={password}
              error={pwLengthErr}
              onBlur={() => setTouched((prev) => ({ ...prev, password: true }))}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              className="pr-10"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-pressed={showPassword}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-[35px] text-[#344256]/70 hover:text-[#166534] p-1 rounded-lg"
            >
              {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
            </button>
          </div>

          <Input
            label="Confirm password"
            type={showPassword ? 'text' : 'password'}
            name="confirmPassword"
            icon={Lock}
            placeholder="Repeat password"
            value={confirmPassword}
            error={pwMismatch}
            onBlur={() => setTouched((prev) => ({ ...prev, confirmPassword: true }))}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
            required
          />
        </div>

        <fieldset className="pt-1">
          <legend className="block text-xs font-semibold text-[#172235] mb-1.5">
            Account role
          </legend>
          <div className="grid grid-cols-3 gap-2">
            {roles.map((r) => (
              <button
                key={r.id}
                type="button"
                aria-pressed={role === r.id}
                onClick={() => setRole(r.id)}
                className={`py-2.5 px-2 text-xs font-medium rounded-xl border transition-all duration-150 ${
                  role === r.id
                    ? 'bg-[#DCFCE7] text-[#166534] border-[#15803D] font-semibold'
                    : 'bg-white/80 text-[#344256] border-[#E5E7EB] hover:bg-[#DCFCE7]/40'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-[#344256]/80 mt-1.5">
            {roles.find((r) => r.id === role)?.desc}
          </p>
        </fieldset>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          isLoading={loading}
          className="w-full mt-2"
        >
          Create Account
        </Button>
      </form>

      <p className="mt-6 text-center text-xs text-[#344256]">
        Already have an account?{' '}
        <button
          type="button"
          onClick={onSwitchToLogin}
          className="text-[#15803D] hover:text-[#166534] font-semibold inline-flex items-center gap-1 hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" /> Sign in
        </button>
      </p>
    </div>
  );
};
