import React, { useEffect, useState } from 'react';
import { Building2, Mail, HardDrive, Save } from 'lucide-react';
import api from '../../services/api';
import { EditorialHeading } from '../ui/EditorialHeading';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { ProgressBar, Badge } from '../ui/ProgressBar';

export const OrganizationSettingsView = ({ user, onUserUpdated, onToast, headingId }) => {
  const [orgDetail, setOrgDetail] = useState(null);
  const [name, setName] = useState(user?.organization?.name || '');
  const [businessEmail, setBusinessEmail] = useState(user?.organization?.business_email || '');
  const [description, setDescription] = useState(user?.organization?.description || '');
  const [saving, setSaving] = useState(false);

  const memberRole = orgDetail?.member_role || user?.organization?.member_role || 'member';
  const canEdit = memberRole === 'owner' || memberRole === 'manager';

  const loadOrg = async () => {
    try {
      const res = await api.get('/organizations/me');
      setOrgDetail(res.data);
      setName(res.data.name || '');
      setBusinessEmail(res.data.business_email || '');
      setDescription(res.data.description || '');
    } catch (err) {
      onToast?.(err.response?.data?.detail || 'Failed to load organization details.', 'error');
    }
  };

  useEffect(() => {
    loadOrg();
  }, [user?.organization?.id]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.patch('/organizations/me', {
        name: name.trim(),
        business_email: businessEmail.trim(),
        description: description.trim(),
      });
      setOrgDetail(res.data);
      onUserUpdated?.();
      onToast?.('Organization profile updated cleanly.');
    } catch (err) {
      onToast?.(err.response?.data?.detail || 'Unable to update organization settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const formatBytes = (bytes) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  const used = orgDetail?.storage_used_bytes || user?.organization?.storage_used_bytes || 0;
  const quota = orgDetail?.storage_quota_bytes || user?.organization?.storage_quota_bytes || 5 * 1024 * 1024 * 1024;
  const pct = quota > 0 ? Math.min(100, Math.round((used / quota) * 1000) / 10) : 0;

  return (
    <div className="space-y-6">
      <EditorialHeading
        headingId={headingId}
        kicker="Enterprise Team Workspace"
        title="Organization Settings & Storage"
        subtitle="Manage organization identity, business contact email, and shared workspace storage allocation."
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleSave} className="lg:col-span-2 glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#101722] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
              Organization Profile
            </h2>
            <Badge variant="green">{memberRole}</Badge>
          </div>

          <Input
            label="Organization Name"
            type="text"
            name="orgSettingsName"
            icon={Building2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={!canEdit}
            required
          />

          <Input
            label="Business Email"
            type="email"
            name="orgSettingsEmail"
            icon={Mail}
            value={businessEmail}
            onChange={(e) => setBusinessEmail(e.target.value)}
            disabled={!canEdit}
            required
          />

          <div>
            <label className="block text-xs font-semibold text-[#172235] mb-1.5">
              Workspace Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={!canEdit}
              placeholder="Internal engineering & compliance collaboration vault"
              className="w-full px-3.5 py-2.5 bg-white border border-[#E5E7EB] rounded-xl text-sm text-[#101722] focus:outline-none focus:border-[#15803D] disabled:bg-slate-50"
            />
          </div>

          {canEdit ? (
            <Button type="submit" variant="primary" size="md" icon={Save} isLoading={saving}>
              Save Organization Profile
            </Button>
          ) : (
            <p className="text-xs text-[#344256]">
              Only Organization Owners and Managers can edit profile details.
            </p>
          )}
        </form>

        <div className="glass-smoked rounded-2xl p-6 text-white space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#DCFCE7]/80">
              Organization Storage
            </span>
            <HardDrive className="w-4 h-4 text-[#DCFCE7]" aria-hidden="true" />
          </div>
          <div className="font-serif text-3xl font-semibold">{formatBytes(used)}</div>
          <ProgressBar progress={pct} />
          <div className="flex justify-between text-xs text-[#DCFCE7]/80 font-mono">
            <span>{pct}% allocated</span>
            <span>{formatBytes(quota)} quota</span>
          </div>
          {orgDetail && (
            <div className="pt-3 border-t border-white/15 grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[#DCFCE7]/70 block">Active Members</span>
                <span className="font-semibold text-base">{orgDetail.member_count}</span>
              </div>
              <div>
                <span className="text-[#DCFCE7]/70 block">Org Files</span>
                <span className="font-semibold text-base">{orgDetail.file_count}</span>
              </div>
              <div>
                <span className="text-[#DCFCE7]/70 block">Internal Shares</span>
                <span className="font-semibold text-base">{orgDetail.internal_shares_count}</span>
              </div>
              <div>
                <span className="text-[#DCFCE7]/70 block">External Invites</span>
                <span className="font-semibold text-base">{orgDetail.external_shares_count}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
