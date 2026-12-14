import React, { useEffect, useState } from 'react';
import {
  User,
  KeyRound,
  Server,
  Cloud,
  Database,
  Bell,
  ShieldCheck,
  Eye,
  EyeOff,
} from 'lucide-react';
import api from '../../services/api';
import { EditorialHeading } from '../ui/EditorialHeading';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { Badge } from '../ui/ProgressBar';

export const SettingsView = ({ user, onUserUpdated, onToast, headingId }) => {
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const [health, setHealth] = useState(null);
  const [deliveryStatus, setDeliveryStatus] = useState(null);

  const isGuest = user?.role === 'Guest';

  useEffect(() => {
    setFullName(user?.full_name || '');
  }, [user?.full_name]);

  useEffect(() => {
    const loadPosture = async () => {
      try {
        const [hRes, dRes] = await Promise.all([
          api.get('/health/databases'),
          api.get('/notifications/delivery-status'),
        ]);
        setHealth(hRes.data);
        setDeliveryStatus(dRes.data);
      } catch {
        // Ignore transient status fetch failure
      }
    };
    loadPosture();
  }, []);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    if (isGuest) return;
    setSavingProfile(true);
    try {
      const res = await api.patch('/auth/me', { full_name: fullName.trim() });
      localStorage.setItem('trustshare_user', JSON.stringify(res.data));
      onUserUpdated?.();
      onToast?.('Profile display name updated');
    } catch (err) {
      onToast?.(err.response?.data?.detail || 'Failed to update profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (isGuest) return;
    if (newPassword.length < 8) {
      onToast?.('New password must be at least 8 characters.', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      onToast?.('New password and confirmation do not match.', 'error');
      return;
    }
    setSavingPassword(true);
    try {
      await api.post('/auth/change-password', {
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onToast?.('Password updated and logged in security audit trail');
    } catch (err) {
      onToast?.(err.response?.data?.detail || 'Failed to change password.', 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="space-y-6">
      <EditorialHeading
        headingId={headingId}
        kicker="Workspace Preferences & Security"
        title="Account Settings & Infrastructure Posture"
        subtitle="Manage account identity, rotate authentication credentials, and inspect real backend database, encryption, and delivery status."
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Profile Form */}
        <section className="glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#166534]/12">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#DCFCE7] text-[#166534] flex items-center justify-center">
                <User className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-serif text-lg font-semibold text-[#101722]">Account Identity</h2>
                <p className="text-xs text-[#344256]">{user?.email}</p>
              </div>
            </div>
            <Badge variant={isGuest ? 'gray' : 'green'}>{user?.role || 'User'}</Badge>
          </div>

          <form onSubmit={handleProfileSave} className="space-y-4">
            <Input
              label="Full display name"
              name="profileFullName"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              disabled={isGuest}
              required
              minLength={2}
            />
            {isGuest && (
              <p className="text-xs text-[#344256]">
                Guest accounts are read-only and cannot modify profile details.
              </p>
            )}
            <Button type="submit" variant="primary" size="md" isLoading={savingProfile} disabled={isGuest}>
              Save Profile Changes
            </Button>
          </form>
        </section>

        {/* Password Rotation Form */}
        <section className="glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#166534]/12">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#DCFCE7] text-[#166534] flex items-center justify-center">
                <KeyRound className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-serif text-lg font-semibold text-[#101722]">Password Security</h2>
                <p className="text-xs text-[#344256]">Bcrypt hashed rotation &amp; audit notification</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowPasswords((prev) => !prev)}
              aria-pressed={showPasswords}
              className="text-xs font-medium text-[#15803D] hover:text-[#166534] inline-flex items-center gap-1"
            >
              {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {showPasswords ? 'Hide' : 'Show'}
            </button>
          </div>

          <form onSubmit={handlePasswordChange} className="space-y-3.5">
            <Input
              label="Current password"
              type={showPasswords ? 'text' : 'password'}
              name="currentPassword"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              disabled={isGuest}
              required
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="New password"
                type={showPasswords ? 'text' : 'password'}
                name="newPassword"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                disabled={isGuest}
                placeholder="Min. 8 chars"
                required
              />
              <Input
                label="Confirm new password"
                type={showPasswords ? 'text' : 'password'}
                name="confirmNewPassword"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                disabled={isGuest}
                required
              />
            </div>
            <Button type="submit" variant="smoked" size="md" isLoading={savingPassword} disabled={isGuest}>
              Rotate Password
            </Button>
          </form>
        </section>
      </div>

      {/* Live Infrastructure & Notification Channels (Honest Status) */}
      <section className="glass-panel rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-[#166534]/12">
          <div className="flex items-center gap-2">
            <Server className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
            <h2 className="font-serif text-lg font-semibold text-[#101722]">
              Live Service &amp; Delivery Posture
            </h2>
          </div>
          {health?.encryption && (
            <Badge variant={health.encryption.key_ready ? 'green' : 'rose'}>
              <ShieldCheck className="w-3 h-3 mr-1" aria-hidden="true" />
              {health.encryption.algorithm} {health.encryption.key_ready ? 'Ready' : 'Key Missing'}
            </Badge>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 text-xs">
          <div className="p-4 rounded-xl bg-white/80 border border-[#E5E7EB] space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#101722] inline-flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-[#15803D]" /> PostgreSQL
              </span>
              <Badge variant={health?.databases?.relational_postgresql?.status === 'connected' ? 'green' : 'rose'}>
                {health?.databases?.relational_postgresql?.status || 'checking'}
              </Badge>
            </div>
            <p className="text-[#344256] truncate">
              {health?.databases?.relational_postgresql?.url || 'Primary relational metadata store'}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-white/80 border border-[#E5E7EB] space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#101722] inline-flex items-center gap-1.5">
                <Cloud className="w-3.5 h-3.5 text-[#15803D]" /> AWS S3 Storage
              </span>
              <Badge variant={health?.storage?.aws_s3?.status === 'connected' ? 'green' : 'amber'}>
                {health?.storage?.aws_s3?.status || health?.storage?.active_provider || 'local'}
              </Badge>
            </div>
            <p className="text-[#344256] truncate">
              {health?.storage?.aws_s3?.bucket
                ? `${health.storage.aws_s3.bucket} (${health.storage.aws_s3.region})`
                : 'Local encrypted vault fallback'}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-white/80 border border-[#E5E7EB] space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#101722] inline-flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-[#344256]" /> MongoDB / Redis
              </span>
              <Badge
                variant={
                  health?.databases?.document_mongodb?.status === 'connected' &&
                  health?.databases?.cache_redis?.status === 'connected'
                    ? 'green'
                    : 'gray'
                }
              >
                {health?.databases?.document_mongodb?.status || 'disconnected'} /{' '}
                {health?.databases?.cache_redis?.status || 'disconnected'}
              </Badge>
            </div>
            <p className="text-[#344256]">Optional local tiers; PostgreSQL fallback active.</p>
          </div>

          <div className="p-4 rounded-xl bg-white/80 border border-[#E5E7EB] space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#101722] inline-flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-[#15803D]" /> Alerts Delivery
              </span>
              <Badge variant="green">{deliveryStatus?.in_app?.status || 'ACTIVE'}</Badge>
            </div>
            <p className="text-[#344256]">
              In-app PostgreSQL alerts active; Email provider: {deliveryStatus?.email?.status || 'NOT_CONFIGURED'}.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
