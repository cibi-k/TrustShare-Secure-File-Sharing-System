import React, { useState, useRef } from 'react';
import {
  Mail,
  Lock,
  User,
  Building2,
  ArrowLeft,
  Eye,
  EyeOff,
} from 'lucide-react';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';

export const RegisterForm = ({
  mode = 'individual', // 'individual' | 'organization'
  onRegister,
  onSwitchToLogin,
  onSwitchMode,
  onBackToPortalSelect,
}) => {
  const isOrg = mode === 'organization';

  const [fullName, setFullName] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [businessEmail, setBusinessEmail] = useState('');
  const [orgDescription, setOrgDescription] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
    setTouched({ fullName: true, organizationName: true, email: true, password: true, confirmPassword: true });

    if (isOrg && organizationName.trim().length < 2) {
      setError('Organization name must be at least 2 characters.');
      setTimeout(() => errorBannerRef.current?.focus(), 20);
      return;
    }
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
      await onRegister({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        accountType: isOrg ? 'organization' : 'individual',
        organizationName: isOrg ? organizationName.trim() : undefined,
        businessEmail: isOrg ? (businessEmail.trim() || email.trim()) : undefined,
        organizationDescription: isOrg ? orgDescription.trim() || undefined : undefined,
      });
    } catch (err) {
      setError(err.response?.data?.detail || 'Registration failed. Please check your details.');
      setTimeout(() => errorBannerRef.current?.focus(), 20);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full bg-white rounded-2xl p-6 sm:p-8 border border-[#E5E7EB]/90 shadow-[0_14px_40px_-16px_rgba(11,36,24,0.12)]">
      {onBackToPortalSelect && (
        <button
          type="button"
          onClick={onBackToPortalSelect}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#344256] hover:text-[#191A23] mb-5 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to account options
        </button>
      )}

      <div className="mb-5">
        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#B9FF66] text-[#191A23] text-[11px] font-semibold mb-3">
          {isOrg ? (
            <>
              <Building2 className="w-3.5 h-3.5" aria-hidden="true" /> Organization Onboarding
            </>
          ) : (
            <>
              <User className="w-3.5 h-3.5" aria-hidden="true" /> Individual User Registration
            </>
          )}
        </div>
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#101722]">
          {isOrg ? 'Register Organization' : 'Create Individual Account'}
        </h1>
        <p className="text-sm text-[#344256] mt-1.5">
          {isOrg
            ? 'Provision a company workspace with shared folders, member roles, and external sharing.'
            : 'Provision your private TrustShare personal file workspace.'}
        </p>
      </div>

      {/* Mode toggle between Individual and Organization */}
      {onSwitchMode && (
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F7F8FA] border border-[#E5E7EB] mb-5">
          <button
            type="button"
            onClick={() => onSwitchMode('individual')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
              !isOrg ? 'bg-white text-[#191A23] shadow-sm border border-[#191A23]/20' : 'text-[#344256] hover:text-[#101722]'
            }`}
          >
            Individual User
          </button>
          <button
            type="button"
            onClick={() => onSwitchMode('organization')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
              isOrg ? 'bg-white text-[#191A23] shadow-sm border border-[#191A23]/20' : 'text-[#344256] hover:text-[#101722]'
            }`}
          >
            Organization
          </button>
        </div>
      )}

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
        {isOrg && (
          <>
            <Input
              label="Organization name"
              type="text"
              name="organizationName"
              icon={Building2}
              placeholder="Acme Security Pvt Ltd"
              value={organizationName}
              onChange={(e) => setOrganizationName(e.target.value)}
              required
            />
            <Input
              label="Business email"
              type="email"
              name="businessEmail"
              icon={Mail}
              placeholder="security@acme.com"
              value={businessEmail}
              onChange={(e) => setBusinessEmail(e.target.value)}
            />
          </>
        )}

        <Input
          label={isOrg ? 'Owner full name' : 'Full name'}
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
          label={isOrg ? 'Owner login email' : 'Email address'}
          type="email"
          name="email"
          icon={Mail}
          placeholder={isOrg ? 'owner@acme.com' : 'alex@example.com'}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="next"
          required
        />

        {isOrg && (
          <Input
            label="Workspace description (optional)"
            type="text"
            name="orgDescription"
            placeholder="Engineering and compliance file hub"
            value={orgDescription}
            onChange={(e) => setOrgDescription(e.target.value)}
          />
        )}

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
              className="absolute right-2.5 top-[35px] text-[#344256]/70 hover:text-[#191A23] p-1 rounded-lg"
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

        <Button
          type="submit"
          variant="primary"
          size="lg"
          isLoading={loading}
          className="w-full mt-2"
        >
          {isOrg ? 'Create Organization Workspace' : 'Create Individual Account'}
        </Button>
      </form>

      <p className="mt-6 text-center text-xs text-[#344256]">
        Already have an account?{' '}
        <button
          type="button"
          onClick={onSwitchToLogin}
          className="text-[#191A23] hover:text-[#191A23] font-semibold inline-flex items-center gap-1 hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" /> Sign in
        </button>
      </p>
    </div>
  );
};
