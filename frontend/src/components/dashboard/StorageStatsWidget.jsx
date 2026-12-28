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
              : 'Real-time summary of encrypted storage custody, active sharing links, and account activity.'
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
                <Button variant="primary" size="md" icon={UploadCloud} onClick={onOpenUpload}>
                  Upload File
                </Button>
              )}
            </>
          )
        }
      />

      {/* 4 Editorial Liquid Glass Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Storage Used (Smoked Green Glass Feature Card) */}
        <div className="glass-smoked rounded-2xl p-5 text-white flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#DCFCE7]/80">
              Storage Utilization
            </span>
            <div className="w-8 h-8 rounded-xl bg-[#DCFCE7]/15 text-[#DCFCE7] border border-[#DCFCE7]/25 flex items-center justify-center">
              <HardDrive className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          <div className="font-serif text-3xl font-semibold tracking-tight text-white">
            {formatBytes(used)}
          </div>
          <div className="mt-3">
            <ProgressBar progress={percentage} />
            <div className="flex justify-between text-[11px] text-[#DCFCE7]/75 mt-1.5 font-mono">
              <span>{percentage}% used</span>
              <span>{formatBytes(quota)} quota</span>
            </div>
          </div>
        </div>

        {/* Total Files */}
        <div className="glass-panel glass-panel-interactive rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#344256]">
              Vault Files
            </span>
            <div className="w-8 h-8 rounded-xl bg-[#DCFCE7] text-[#166534] border border-[#15803D]/20 flex items-center justify-center">
              <Files className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
            </div>
          </div>
          <div className="font-serif text-3xl font-semibold tracking-tight text-[#101722]">
            {totalFiles}
          </div>
          <p className="text-xs text-[#344256] mt-2">
            {encryptionEnabled
              ? `${encryptedFiles} encrypted with AES-256-GCM`
              : 'Active workspace objects'}
          </p>
        </div>

        {/* Active Share Links */}
        <div className="glass-panel glass-panel-interactive rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#344256]">
              Active Share Links
            </span>
            <div className="w-8 h-8 rounded-xl bg-[#DCFCE7] text-[#166534] border border-[#15803D]/20 flex items-center justify-center">
              <Share2 className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
            </div>
          </div>
          <div className="font-serif text-3xl font-semibold tracking-tight text-[#101722]">
            {activeShareLinks}
          </div>
          <div className="flex items-center justify-between text-xs text-[#344256] mt-2">
            <span>{sharedWithMe} shared with you</span>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('shared-with-me')}
                className="text-[#15803D] font-semibold hover:underline"
              >
                Review
              </button>
            )}
          </div>
        </div>

        {/* Security & Notifications Summary */}
        <div className="glass-panel glass-panel-interactive rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#344256]">
              Alerts &amp; Role Posture
            </span>
            <div className="w-8 h-8 rounded-xl bg-[#DCFCE7] text-[#166534] border border-[#15803D]/20 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
            </div>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-serif text-xl sm:text-2xl font-semibold text-[#101722] truncate">
              {isExternal ? 'External' : isOrgMode ? 'Organization' : isAdmin ? 'Admin' : 'Individual'}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#DCFCE7] text-[#166534]">
              <Bell className="w-3 h-3" aria-hidden="true" />
              {unreadNotifications} unread
            </span>
          </div>
          <div className="flex items-center justify-between text-xs text-[#15803D] font-medium mt-2">
            <span>{isExternal ? 'Invitation-scoped access' : 'RBAC & SHA-256 verified'}</span>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate(isAdmin ? 'security-monitoring' : isOrgMode ? 'org-members' : 'activities')}
                className="inline-flex items-center gap-1 hover:underline"
              >
                <Activity className="w-3 h-3" aria-hidden="true" />
                {isAdmin ? 'Security' : isOrgMode ? 'Members' : 'Activity'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
