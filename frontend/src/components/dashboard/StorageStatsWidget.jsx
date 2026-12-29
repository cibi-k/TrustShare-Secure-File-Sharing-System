import React from 'react';
import {
  HardDrive,
  Files,
  ShieldCheck,
  UploadCloud,
  Share2,
  FolderPlus,
  Bell,
  Activity,
} from 'lucide-react';
import { ProgressBar } from '../ui/ProgressBar';
import { Button } from '../ui/Button';
import { EditorialHeading } from '../ui/EditorialHeading';
import { isAdminRole, isExternalRole } from '../../utils/seo';

export const StorageStatsWidget = ({
  stats,
  user,
  userName,
  userRole,
  workspaceMode = 'personal',
  unreadNotifications = 0,
  onOpenUpload,
  onOpenNewFolder,
  onNavigate,
  headingId,
}) => {
  const formatBytes = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  const used = stats?.storage?.used_bytes || 0;
  const quota = stats?.storage?.quota_bytes || 1024 * 1024 * 1024;
  const percentage = stats?.storage?.used_percentage || 0;
  const totalFiles = stats?.storage?.total_files || 0;
  const encryptedFiles = stats?.storage?.encrypted_files || 0;
  const activeShareLinks = stats?.storage?.active_share_links_count || 0;
  const sharedWithMe = stats?.storage?.shared_with_me_count || 0;
  const encryptionEnabled = stats?.storage?.encryption_enabled ?? true;
  const isExternal = isExternalRole(user || { role: userRole });
  const isAdmin = isAdminRole(user || { role: userRole });
  const isOrgMode = workspaceMode === 'organization' && Boolean(user?.organization);
  const canWrite = !isExternal && (!isOrgMode || user?.organization?.member_role !== 'viewer');

  const workspaceKicker = isExternal
    ? 'External Collaborator Workspace'
    : isOrgMode
      ? `${user.organization.name} · ${user.organization.member_role?.toUpperCase()}`
      : isAdmin
        ? 'Platform Administrator Workspace'
        : 'Individual Vault Overview';

  return (
    <div className="space-y-6">
      <EditorialHeading
        headingId={headingId}
        kicker={workspaceKicker}
        title={isOrgMode ? user.organization.name : `Welcome back, ${userName || 'Collaborator'}`}
        subtitle={
          isExternal
            ? 'Access files shared with your verified email via controlled invitations, expiration timers, and SHA-256 verification.'
            : isOrgMode
              ? `Managed company workspace (${user.organization.business_email}) with team folders, internal/external sharing, and org activity tracking.`
              : 'Live diagrammatic summary of storage custody, active sharing links, and workspace posture.'
        }
        actions={
          canWrite && (
            <>
              {onOpenNewFolder && (
                <Button variant="secondary" size="md" icon={FolderPlus} onClick={onOpenNewFolder}>
                  New Folder
                </Button>
              )}
              {onOpenUpload && (
                <Button variant="lime" size="md" icon={UploadCloud} onClick={onOpenUpload}>
                  Upload File
                </Button>
              )}
            </>
          )
        }
      />

      {/* 4 Claymorphic Pastel KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Electric Lime Clay — Storage Utilization */}
        <div className="clay-lime-card glass-panel-interactive rounded-[26px] p-5 text-[#191A23] flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-bold uppercase tracking-[0.11em] text-[#191A23]/80">
              Storage Used
            </span>
            <div className="w-9 h-9 rounded-2xl bg-[#191A23] text-[#B9FF66] flex items-center justify-center shadow-sm">
              <HardDrive className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <div className="font-sans text-3xl font-extrabold tracking-tight text-[#191A23]">
            {formatBytes(used)}
          </div>
          <div className="mt-3">
            <div className="h-2.5 w-full rounded-full bg-[#191A23]/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#191A23] transition-all duration-700"
                style={{ width: `${Math.min(100, Math.max(percentage, used > 0 ? 4 : 0))}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] text-[#191A23]/80 mt-1.5 font-mono font-semibold">
              <span>{percentage}% used</span>
              <span>{formatBytes(quota)}</span>
            </div>
          </div>
        </div>

        {/* Card 2: Obsidian Charcoal Clay — Vault Files */}
        <div className="glass-smoked glass-panel-interactive rounded-[26px] p-5 text-white flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-bold uppercase tracking-[0.11em] text-[#B9FF66]">
              Vault Files
            </span>
            <div className="w-9 h-9 rounded-2xl bg-[#B9FF66] text-[#191A23] flex items-center justify-center shadow-sm">
              <Files className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <div className="font-sans text-3xl font-extrabold tracking-tight text-white">
            {totalFiles}
          </div>
          <p className="text-xs text-white/75 mt-2">
            {encryptionEnabled
              ? `${encryptedFiles} protected objects verified`
              : 'Active workspace objects'}
          </p>
        </div>

        {/* Card 3: Soft Mint Clay — Active Share Links */}
        <div className="clay-mint-card glass-panel-interactive rounded-[26px] p-5 text-[#14532D] flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-bold uppercase tracking-[0.11em] text-[#166534]">
              Active Shares
            </span>
            <div className="w-9 h-9 rounded-2xl bg-[#166534] text-white flex items-center justify-center shadow-sm">
              <Share2 className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <div className="font-sans text-3xl font-extrabold tracking-tight text-[#14532D]">
            {activeShareLinks}
          </div>
          <div className="flex items-center justify-between text-xs text-[#166534] mt-2">
            <span>{sharedWithMe} shared with you</span>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('shared-with-me')}
                className="px-2 py-0.5 rounded-full bg-white/80 text-[#166534] font-bold hover:bg-white transition-colors"
              >
                Review
              </button>
            )}
          </div>
        </div>

        {/* Card 4: Soft Slate Clay — Alerts & Role Posture */}
        <div className="clay-slate-card glass-panel-interactive rounded-[26px] p-5 text-[#191A23] flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-bold uppercase tracking-[0.11em] text-[#334155]">
              Role Posture
            </span>
            <div className="w-9 h-9 rounded-2xl bg-[#191A23] text-white flex items-center justify-center shadow-sm">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-sans text-2xl font-extrabold text-[#191A23] truncate">
              {isExternal ? 'External' : isOrgMode ? 'Organization' : isAdmin ? 'Admin' : 'Individual'}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-white text-[#191A23] border border-[#191A23]/10">
              <Bell className="w-3 h-3" aria-hidden="true" />
              {unreadNotifications}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs text-[#334155] font-medium mt-2">
            <span>{isExternal ? 'Invitation-scoped' : 'RBAC & SHA-256 live'}</span>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate(isAdmin ? 'security-monitoring' : isOrgMode ? 'org-members' : 'activities')}
                className="inline-flex items-center gap-1 text-[#166534] font-bold hover:underline"
              >
                <Activity className="w-3 h-3" aria-hidden="true" />
                {isAdmin ? 'Security' : isOrgMode ? 'Teams' : 'Activity'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
