import React, { useState, useEffect } from 'react';
import {
  FolderLock,
  Download,
  ShieldCheck,
  Lock,
  Clock,
  AlertCircle,
  ArrowLeft,
  FileText,
  UserCheck,
  Building2,
  User,
} from 'lucide-react';
import api from '../../services/api';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Badge } from '../ui/ProgressBar';

export const SharedLinkLanding = ({
  shareToken,
  currentUser,
  onRegisterExternalInvite,
  onAcceptedAuthenticated,
  onGoExternalSignIn,
  onBackToApp,
}) => {
  const [metadata, setMetadata] = useState(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchSharedInfo = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await api.get(`/files/shared/${shareToken}`);
        setMetadata(res.data);
      } catch (err) {
        setError(
          err.response?.data?.detail ||
            'This share link is invalid, expired, or has been revoked.'
        );
      } finally {
        setLoading(false);
      }
    };
    if (shareToken) {
      fetchSharedInfo();
    }
  }, [shareToken]);

  const handleDownload = async () => {
    if (!metadata) return;
    setDownloading(true);
    try {
      const response = await api.get(`/files/shared/${shareToken}`, {
        params: { download: true },
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', metadata.file_name);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to download shared file.');
    } finally {
      setDownloading(false);
    }
  };

  const handleAcceptAuthenticated = async () => {
    setAccepting(true);
    setError('');
    try {
      await api.post(`/files/invitations/${shareToken}/accept`);
      onAcceptedAuthenticated?.();
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to accept this invitation.');
    } finally {
      setAccepting(false);
    }
  };

  const handleDeclineAuthenticated = async () => {
    setDeclining(true);
    setError('');
    try {
      await api.post(`/files/invitations/${shareToken}/decline`);
      onBackToApp?.();
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to decline this invitation.');
    } finally {
      setDeclining(false);
    }
  };

  const handleCompleteExternalSetup = async (e) => {
    e.preventDefault();
    setError('');
    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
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
    setAccepting(true);
    try {
      await onRegisterExternalInvite?.({
        shareToken,
        fullName: fullName.trim(),
        password,
      });
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to complete external account setup.');
    } finally {
      setAccepting(false);
    }
  };

  const formatBytes = (bytes) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  return (
    <div className="min-h-screen editorial-backdrop relative flex items-center justify-center p-4 sm:p-6">
      <div className="relative z-10 w-full max-w-md glass-panel rounded-3xl p-7 sm:p-8 animate-slide-up">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#191A23] text-[#B9FF66] border border-[#B9FF66]/20 flex items-center justify-center">
              <FolderLock className="w-4 h-4" aria-hidden="true" />
            </div>
            <span className="font-serif text-lg font-semibold text-[#101722]">TrustShare</span>
          </div>
          <Badge variant="green">
            {metadata?.share_scope === 'internal' ? 'Organization Share' : 'Verified Share Invite'}
          </Badge>
        </div>

        {loading ? (
          <div className="py-10 text-center space-y-3">
            <div className="w-8 h-8 border-2 border-[#191A23] border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs text-slate-500">Verifying share token...</p>
          </div>
        ) : error && !metadata ? (
          <div className="py-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">Invitation Unavailable</h2>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">{error}</p>
            </div>
            <Button variant="secondary" size="sm" icon={ArrowLeft} onClick={onBackToApp}>
              Go to TrustShare
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            {error && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-medium">
                {error}
              </div>
            )}

            <div className="p-4 bg-[#F3F3F3] border border-[#B9FF66] rounded-2xl flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-white text-[#191A23] flex items-center justify-center shrink-0 border border-[#B9FF66]">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-semibold text-slate-900 break-all">
                  {metadata.file_name}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {formatBytes(metadata.file_size_bytes)} · {metadata.mime_type}
                </p>
                <p className="text-[11px] text-[#191A23] font-medium mt-1">
                  Shared by {metadata.shared_by}
                </p>
                {metadata.organization_name && (
                  <p className="text-[11px] text-[#191A23] inline-flex items-center gap-1 mt-0.5">
                    <Building2 className="w-3 h-3" /> {metadata.organization_name}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2 text-xs text-slate-600">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="inline-flex items-center gap-1.5 text-slate-500">
                  <Lock className="w-3.5 h-3.5 text-[#191A23]" /> Storage Encryption
                </span>
                <span className="font-medium text-[#191A23]">
                  {metadata.is_encrypted ? metadata.encryption_algorithm : 'Standard'}
                </span>
              </div>

              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="inline-flex items-center gap-1.5 text-slate-500">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#191A23]" /> Access Level
                </span>
                <span className="font-medium capitalize text-slate-800">
                  {metadata.access_level}
                </span>
              </div>

              {metadata.shared_with_email && (
                <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                  <span className="inline-flex items-center gap-1.5 text-slate-500">
                    <UserCheck className="w-3.5 h-3.5 text-[#191A23]" /> Invited Email
                  </span>
                  <span className="font-medium text-slate-800 truncate max-w-[180px]">
                    {metadata.shared_with_email}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between py-1.5">
                <span className="inline-flex items-center gap-1.5 text-slate-500">
                  <Clock className="w-3.5 h-3.5 text-slate-400" /> Access Expires
                </span>
                <span className="font-medium text-slate-700">
                  {metadata.expires_at
                    ? new Date(metadata.expires_at).toLocaleString()
                    : 'Never'}
                </span>
              </div>
            </div>

            {metadata.file_hash && (
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">
                  SHA-256 Checksum
                </span>
                <span className="text-[11px] font-mono text-slate-600 break-all mt-0.5 block">
                  {metadata.file_hash}
                </span>
              </div>
            )}

            {/* Authenticated acceptance OR new External account setup */}
            {currentUser ? (
              <div className="space-y-2">
                <Button
                  variant="secondary"
                  size="md"
                  icon={UserCheck}
                  isLoading={accepting}
                  onClick={handleAcceptAuthenticated}
                  className="w-full"
                >
                  Accept Invitation into Shared With Me
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  isLoading={declining}
                  onClick={handleDeclineAuthenticated}
                  className="w-full text-rose-700 hover:bg-rose-50"
                >
                  Decline Invitation
                </Button>
              </div>
            ) : metadata.shared_with_email ? (
              metadata.existing_account ? (
                <Button
                  variant="secondary"
                  size="md"
                  icon={UserCheck}
                  onClick={() => onGoExternalSignIn?.(metadata.shared_with_email)}
                  className="w-full"
                >
                  Sign In to Accept Invitation
                </Button>
              ) : !showOnboarding ? (
                <Button
                  variant="secondary"
                  size="md"
                  icon={UserCheck}
                  onClick={() => setShowOnboarding(true)}
                  className="w-full"
                >
                  Accept Invitation &amp; Set Up External Account
                </Button>
              ) : (
                <form
                  onSubmit={handleCompleteExternalSetup}
                  className="p-4 rounded-2xl bg-[#F3F3F3] border border-[#E5E7EB] space-y-3 animate-fade-in"
                >
                  <p className="text-xs font-semibold text-[#101722]">
                    Complete External Account Setup ({metadata.shared_with_email})
                  </p>
                  <Input
                    label="Full Name"
                    type="text"
                    name="externalFullName"
                    icon={User}
                    placeholder="External Partner Name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                  <Input
                    label="Password"
                    type="password"
                    name="externalPassword"
                    icon={Lock}
                    placeholder="Min. 6 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <Input
                    label="Confirm Password"
                    type="password"
                    name="externalConfirmPassword"
                    icon={Lock}
                    placeholder="Repeat password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                  <Button type="submit" variant="primary" size="md" isLoading={accepting} className="w-full">
                    Complete Setup &amp; Open External Dashboard
                  </Button>
                </form>
              )
            ) : null}

            <Button
              variant="primary"
              size="lg"
              icon={Download}
              isLoading={downloading}
              onClick={handleDownload}
              className="w-full"
            >
              Decrypt &amp; Download File
            </Button>

            <button
              type="button"
              onClick={onBackToApp}
              className="w-full text-center text-xs text-slate-500 hover:text-[#191A23] font-medium transition-colors pt-1"
            >
              Sign in to TrustShare
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
