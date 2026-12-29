import React, { useState } from 'react';
import {
  User,
  Building2,
  MailCheck,
  ArrowRight,
  ArrowLeft,
  KeyRound,
  ShieldCheck,
} from 'lucide-react';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';

export const RegisterSelectorView = ({
  onSelectIndividual,
  onSelectOrganization,
  onOpenShareToken,
  onBackToLogin,
}) => {
  const [showInviteBox, setShowInviteBox] = useState(false);
  const [inviteTokenInput, setInviteTokenInput] = useState('');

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
      // Use direct token string
    }
    onOpenShareToken?.(token);
  };

  return (
    <div className="w-full bg-white rounded-2xl p-6 sm:p-8 border border-[#E5E7EB]/90 shadow-[0_14px_40px_-16px_rgba(11,36,24,0.12)]">
      {onBackToLogin && (
        <button
          type="button"
          onClick={onBackToLogin}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#344256] hover:text-[#166534] mb-5 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to Sign In
        </button>
      )}

      <div className="mb-5">
        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#DCFCE7] text-[#166534] text-[11px] font-semibold mb-3">
          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
          New Account Setup
        </div>
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#101722]">
          Choose your workspace
        </h1>
        <p className="text-sm text-[#344256] mt-1.5">
          Select whether you are setting up a personal vault or an organization workspace.
        </p>
      </div>

      <div className="space-y-3" role="list" aria-label="Account registration types">
        <button
          type="button"
          onClick={onSelectIndividual}
          className="w-full text-left group rounded-xl border border-[#E5E7EB] hover:border-[#15803D] bg-white hover:bg-[#F8FAF8] p-4 transition-all duration-200 flex items-center gap-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
        >
          <div className="w-10 h-10 rounded-xl bg-[#DCFCE7] text-[#166534] flex items-center justify-center shrink-0">
            <User className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-sm text-[#101722]">Individual User</span>
              <ArrowRight
                className="w-4 h-4 text-[#15803D] transition-transform duration-200 group-hover:translate-x-0.5 shrink-0"
                aria-hidden="true"
              />
            </div>
            <p className="text-xs text-[#344256] mt-0.5 leading-relaxed">
              Personal secure file storage, smart folders, and controlled sharing.
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onSelectOrganization}
          className="w-full text-left group rounded-xl border border-[#E5E7EB] hover:border-[#15803D] bg-white hover:bg-[#F8FAF8] p-4 transition-all duration-200 flex items-center gap-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
        >
          <div className="w-10 h-10 rounded-xl bg-[#DCFCE7] text-[#166534] flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-sm text-[#101722]">Organization</span>
              <ArrowRight
                className="w-4 h-4 text-[#15803D] transition-transform duration-200 group-hover:translate-x-0.5 shrink-0"
                aria-hidden="true"
              />
            </div>
            <p className="text-xs text-[#344256] mt-0.5 leading-relaxed">
              Company workspace with team roles, shared folders, and audit oversight.
            </p>
          </div>
        </button>
      </div>

      {/* External collaborator invitation access */}
      <div className="mt-5 rounded-xl border border-[#E5E7EB] bg-[#F8FAF8] p-3.5">
        <div className="flex items-start gap-2.5">
          <MailCheck className="w-4 h-4 text-[#15803D] mt-0.5 shrink-0" aria-hidden="true" />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-[#101722]">External User? Join via Invitation</p>
            <p className="text-[11px] text-[#344256] mt-0.5 leading-relaxed">
              External collaborators activate accounts directly from a shared file invitation link.
            </p>
            {onOpenShareToken && (
              <div className="mt-2">
                {!showInviteBox ? (
                  <button
                    type="button"
                    onClick={() => setShowInviteBox(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D] hover:text-[#166534] hover:underline underline-offset-2"
                  >
                    <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                    Open invitation link or token
                  </button>
                ) : (
                  <form onSubmit={handleOpenToken} className="space-y-2 mt-2 animate-fade-in">
                    <Input
                      label="Invitation link or share token"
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
          </div>
        </div>
      </div>

      <p className="mt-5 text-center text-xs text-[#344256]">
        Already have an account?{' '}
        <button
          type="button"
          onClick={onBackToLogin}
          className="text-[#15803D] hover:text-[#166534] font-semibold hover:underline underline-offset-2"
        >
          Sign in
        </button>
      </p>
    </div>
  );
};
