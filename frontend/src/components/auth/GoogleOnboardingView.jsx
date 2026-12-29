import React, { useState, useRef } from 'react';
import {
  User,
  Building2,
  Mail,
  ArrowLeft,
  CheckCircle2,
  MailCheck,
  KeyRound,
} from 'lucide-react';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';

export const GoogleOnboardingView = ({
  onboarding,
  onComplete,
  onCancel,
  onOpenShareToken,
}) => {
  const [accountType, setAccountType] = useState('individual');
  const [fullName, setFullName] = useState(onboarding?.name || '');
  const [organizationName, setOrganizationName] = useState('');
  const [businessEmail, setBusinessEmail] = useState(onboarding?.email || '');
  const [organizationDescription, setOrganizationDescription] = useState('');
  const [showInviteBox, setShowInviteBox] = useState(false);
  const [inviteTokenInput, setInviteTokenInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const errorBannerRef = useRef(null);

  const isOrg = accountType === 'organization';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!fullName.trim() || fullName.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      setTimeout(() => errorBannerRef.current?.focus(), 20);
      return;
    }
    if (isOrg && organizationName.trim().length < 2) {
      setError('Organization name must be at least 2 characters.');
      setTimeout(() => errorBannerRef.current?.focus(), 20);
      return;
    }

    setLoading(true);
    try {
      await onComplete({
        onboardingToken: onboarding.onboarding_token,
        accountType,
        fullName: fullName.trim(),
        organizationName: isOrg ? organizationName.trim() : undefined,
        businessEmail: isOrg ? (businessEmail.trim() || onboarding.email) : undefined,
        organizationDescription: isOrg ? organizationDescription.trim() || undefined : undefined,
      });
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          'Unable to finish Google onboarding. Please try again or restart Google Sign-In.'
      );
      setTimeout(() => errorBannerRef.current?.focus(), 20);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenToken = (e) => {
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
      // Treat direct input as token
    }
    onOpenShareToken?.(token);
  };

  return (
    <div className="w-full bg-white rounded-2xl p-6 sm:p-8 border border-[#E5E7EB]/90 shadow-[0_14px_40px_-16px_rgba(11,36,24,0.12)]">
      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#344256] hover:text-[#191A23] mb-5 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Cancel and return to Sign In
        </button>
      )}

      <div className="mb-5">
        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#B9FF66] text-[#191A23] text-[11px] font-semibold mb-3">
          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          Google Identity Verified
        </div>
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#101722]">
          Complete your profile
        </h1>
        <p className="text-sm text-[#344256] mt-1.5">
          Choose how you want to use TrustShare for{' '}
          <span className="font-medium text-[#101722]">{onboarding?.email}</span>.
        </p>
      </div>

      {/* Individual vs Organization switcher */}
      <div className="grid grid-cols-2 gap-2.5 mb-5">
        <button
          type="button"
          onClick={() => {
            setAccountType('individual');
            setError('');
          }}
          className={`p-3 rounded-xl border text-left transition-all ${
            !isOrg
              ? 'border-[#191A23] bg-[#F3F3F3] ring-1 ring-[#B9FF66]/55'
              : 'border-[#E5E7EB] bg-white hover:bg-[#F3F3F3]'
          }`}
        >
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-[#191A23]" aria-hidden="true" />
            <span className="text-xs font-semibold text-[#101722]">Individual</span>
          </div>
          <p className="text-[11px] text-[#344256] mt-1">Personal secure workspace</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setAccountType('organization');
            setError('');
          }}
          className={`p-3 rounded-xl border text-left transition-all ${
            isOrg
              ? 'border-[#191A23] bg-[#F3F3F3] ring-1 ring-[#B9FF66]/55'
              : 'border-[#E5E7EB] bg-white hover:bg-[#F3F3F3]'
          }`}
        >
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#191A23]" aria-hidden="true" />
            <span className="text-xs font-semibold text-[#101722]">Organization</span>
          </div>
          <p className="text-[11px] text-[#344256] mt-1">Company workspace & team</p>
        </button>
      </div>

      {error && (
        <div
          ref={errorBannerRef}
          tabIndex={-1}
          role="alert"
          className="mb-4 px-4 py-3 bg-rose-50/90 border border-rose-200 rounded-xl text-xs text-rose-800 font-medium animate-fade-in focus:outline-none"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
        <Input
          label={isOrg ? 'Owner full name' : 'Full name'}
          type="text"
          name="fullName"
          icon={User}
          placeholder="Your full name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          required
        />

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
            <Input
              label="Workspace description (optional)"
              type="text"
              name="organizationDescription"
              placeholder="Shared company files and partner portal"
              value={organizationDescription}
              onChange={(e) => setOrganizationDescription(e.target.value)}
            />
          </>
        )}

        <Button
          type="submit"
          variant="primary"
          size="lg"
          isLoading={loading}
          className="w-full mt-2"
        >
          {isOrg ? 'Create Organization Workspace' : 'Create Individual Vault'}
        </Button>
      </form>

      {/* External collaborator guidance */}
      <div className="mt-5 rounded-xl border border-[#E5E7EB] bg-[#F3F3F3] p-3">
        <div className="flex items-start gap-2 text-[11px] text-[#344256]">
          <MailCheck className="w-3.5 h-3.5 text-[#191A23] mt-0.5 shrink-0" aria-hidden="true" />
          <div className="flex-1">
            <span>
              Invited as an <strong>External User</strong>? Open your email invitation link instead of creating a new workspace.
            </span>
            {onOpenShareToken && !showInviteBox && (
              <button
                type="button"
                onClick={() => setShowInviteBox(true)}
                className="ml-1.5 inline-flex items-center gap-1 font-semibold text-[#191A23] hover:text-[#191A23] hover:underline"
              >
                <KeyRound className="w-3 h-3" aria-hidden="true" />
                Paste invitation token
              </button>
            )}
            {showInviteBox && (
              <form onSubmit={handleOpenToken} className="space-y-2 mt-2">
                <Input
                  label="Share link or invitation token"
                  type="text"
                  value={inviteTokenInput}
                  onChange={(e) => setInviteTokenInput(e.target.value)}
                  placeholder="Paste URL (?share=...) or token"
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
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
