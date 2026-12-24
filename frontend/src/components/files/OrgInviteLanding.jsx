import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  FolderLock,
  UserPlus,
  Lock,
  User,
} from 'lucide-react';
import api from '../../services/api';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { Badge } from '../ui/ProgressBar';

export const OrgInviteLanding = ({
  inviteToken,
  currentUser,
  onAcceptTokenNewUser,
  onAuthenticatedAccepted,
  onGoSignIn,
  onBackToApp,
}) => {
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const loadPreview = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await api.get(`/organizations/invitations/token/${inviteToken}`);
        setPreview(res.data);
      } catch (err) {
        setError(err.response?.data?.detail || 'Organization invitation is invalid or expired.');
      } finally {
        setLoading(false);
      }
    };
    if (inviteToken) loadPreview();
  }, [inviteToken]);

  const handleNewMemberSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await onAcceptTokenNewUser({
        inviteToken,
        fullName: fullName.trim(),
        password,
      });
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to accept organization invitation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen editorial-backdrop flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md glass-panel rounded-3xl p-7 sm:p-8 animate-slide-up">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0B2418] text-[#DCFCE7] flex items-center justify-center">
              <FolderLock className="w-4 h-4" />
            </div>
            <span className="font-serif text-lg font-semibold text-[#101722]">TrustShare</span>
          </div>
          <Badge variant="green">Organization Invite</Badge>
        </div>

        {loading ? (
          <div className="py-10 text-center space-y-3">
            <div className="w-8 h-8 border-2 border-[#15803D] border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs text-[#344256]">Verifying organization invitation...</p>
          </div>
        ) : error && !preview ? (
          <div className="py-6 text-center space-y-4">
            <AlertCircle className="w-10 h-10 text-rose-600 mx-auto" />
            <h2 className="text-base font-semibold text-[#101722]">Invitation Unavailable</h2>
            <p className="text-xs text-[#344256]">{error}</p>
            <Button variant="secondary" size="sm" icon={ArrowLeft} onClick={onBackToApp}>
              Return to TrustShare
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-[#F0FDF4] border border-[#DCFCE7]">
              <div className="flex items-center gap-2.5">
                <Building2 className="w-5 h-5 text-[#15803D]" />
                <div>
                  <h2 className="text-sm font-semibold text-[#101722]">{preview.organization_name}</h2>
                  <p className="text-xs text-[#344256]">{preview.business_email}</p>
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-[#DCFCE7] flex items-center justify-between text-xs">
                <span className="text-[#344256]">Invited email: <strong>{preview.invited_email}</strong></span>
                <Badge variant="green">{preview.member_role}</Badge>
              </div>
            </div>

            {error && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-medium">
                {error}
              </div>
            )}

            {currentUser ? (
              <Button
                variant="primary"
                size="lg"
                icon={CheckCircle2}
                className="w-full"
                onClick={async () => {
                  try {
                    const listRes = await api.get('/organizations/invitations/mine');
                    const matched = (listRes.data || []).find((i) => i.organization_id === preview.organization_id);
                    if (!matched) {
                      setError('Signed-in account email does not match this pending organization invitation.');
                      return;
                    }
                    await api.post(`/organizations/invitations/${matched.member_id}/accept-authenticated`);
                    onAuthenticatedAccepted?.();
                  } catch (err) {
                    setError(err.response?.data?.detail || 'Failed to join organization.');
                  }
                }}
              >
                Join {preview.organization_name} Workspace
              </Button>
            ) : preview.existing_account ? (
              <div className="space-y-3 text-center">
                <p className="text-xs text-[#344256]">
                  An account for <strong>{preview.invited_email}</strong> already exists. Sign in to accept your organization invite.
                </p>
                <Button variant="primary" size="lg" className="w-full" onClick={() => onGoSignIn(preview.invited_email)}>
                  Sign In to Join Organization
                </Button>
              </div>
            ) : (
              <form onSubmit={handleNewMemberSubmit} className="space-y-3">
                <Input
                  label="Your Full Name"
                  type="text"
                  name="orgMemberName"
                  icon={User}
                  placeholder="Jordan Lee"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
                <Input
                  label="Create Password"
                  type="password"
                  name="orgMemberPassword"
                  icon={Lock}
                  placeholder="Min. 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <Input
                  label="Confirm Password"
                  type="password"
                  name="orgMemberConfirmPassword"
                  icon={Lock}
                  placeholder="Repeat password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
                <Button type="submit" variant="primary" size="lg" icon={UserPlus} isLoading={submitting} className="w-full">
                  Create Account &amp; Join Organization
                </Button>
              </form>
            )}

            <button
              type="button"
              onClick={onBackToApp}
              className="w-full text-center text-xs text-[#344256] hover:text-[#15803D] font-medium pt-1"
            >
              Back to TrustShare login
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
