import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  FolderLock,
  LayoutDashboard,
  FolderKanban,
  Users,
  Trash2,
  Star,
  HardDrive,
  ShieldCheck,
  Activity,
  ClipboardList,
  Bell,
  FileBarChart2,
  PieChart,
  ShieldAlert,
  Settings,
  Building2,
  X,
} from 'lucide-react';
import { ProgressBar } from '../ui/ProgressBar';
import { isAdminRole, isExternalRole } from '../../utils/seo';

const SidebarPanel = ({
  currentTab,
  workspaceItems,
  orgItems,
  adminItems,
  storageStats,
  user,
  workspaceMode,
  onSwitchWorkspace,
  onSelect,
  onCloseMobile,
  isMobileDrawer = false,
}) => {
  const navRef = useRef(null);
  const itemRefs = useRef({});
  const [pillStyle, setPillStyle] = useState({ top: 0, height: 0, visible: false, stretching: false });

  useLayoutEffect(() => {
    const el = itemRefs.current[currentTab];
    const container = navRef.current;
    if (!el || !container) return;

    const cRect = container.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    if (eRect.height === 0 && cRect.height === 0) return;

    const nextTop = Math.round(eRect.top - cRect.top + container.scrollTop);
    const nextHeight = Math.round(eRect.height);
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

    setPillStyle((prev) => ({
      top: nextTop,
      height: nextHeight,
      visible: true,
      stretching: !reduceMotion && prev.visible && prev.top !== nextTop,
    }));

    if (!reduceMotion) {
      const t = setTimeout(() => {
        setPillStyle((prev) => ({ ...prev, stretching: false }));
      }, 210);
      return () => clearTimeout(t);
    }
  }, [currentTab, orgItems.length, adminItems.length, isMobileDrawer]);

  const formatBytes = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  const renderButton = (item) => {
    const Icon = item.icon;
    const isActive = currentTab === item.id;
    return (
      <button
        key={item.id}
        ref={(node) => {
          if (node) itemRefs.current[item.id] = node;
        }}
        type="button"
        aria-current={isActive ? 'page' : undefined}
        onClick={() => onSelect(item.id)}
        className={`group relative z-10 w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13px] transition-colors duration-150 ${
          isActive
            ? 'text-[#191A23] font-semibold'
            : 'text-[#344256] hover:text-[#191A23] font-medium hover:bg-[#B9FF66]/35'
        }`}
      >
        <Icon
          aria-hidden="true"
          className={`w-4 h-4 shrink-0 transition-transform duration-150 group-hover:scale-105 ${
            isActive ? 'text-[#191A23]' : 'text-[#344256]/65 group-hover:text-[#191A23]'
          }`}
        />
        <span className="flex-1 text-left truncate">{item.label}</span>
        {item.badge > 0 && (
          <span
            className={`px-1.5 py-0.5 text-[10px] font-semibold rounded-full border ${
              isActive
                ? 'bg-white text-[#191A23] border-[#191A23]/25 shadow-sm'
                : 'bg-[#B9FF66]/80 text-[#191A23] border-[#191A23]/15'
            }`}
          >
            {item.badge}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="flex flex-col h-full bg-white/80 backdrop-blur-md border-r border-[#191A23]/12 select-none">
      {/* Brand Header */}
      <div className="h-16 flex items-center justify-between px-5 border-b border-[#191A23]/10 shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#191A23] text-[#B9FF66] border border-[#B9FF66]/20 flex items-center justify-center shadow-sm">
            <FolderLock className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <span className="font-serif text-lg font-semibold tracking-tight text-[#101722] block leading-none">
              TrustShare
            </span>
            <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-[#191A23]">
              {workspaceMode === 'organization' && user?.organization?.name
                ? user.organization.name
                : isExternalRole(user)
                  ? 'External Collaborator'
                  : isAdminRole(user)
                    ? 'Admin Console'
                    : 'Vault Workspace'}
            </span>
          </div>
        </div>
        {isMobileDrawer && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 rounded-lg text-[#344256] hover:text-[#191A23] hover:bg-[#B9FF66]/50 transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Workspace Mode Switcher when Individual belongs to an Organization */}
      {user?.organization && user?.role !== 'Organization' && !isAdminRole(user) && (
        <div className="px-3 pt-3">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F3F3F3] border border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => onSwitchWorkspace('personal')}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors ${
                workspaceMode === 'personal' ? 'bg-white text-[#191A23] shadow-sm' : 'text-[#344256]'
              }`}
            >
              Personal
            </button>
            <button
              type="button"
              onClick={() => onSwitchWorkspace('organization')}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold truncate transition-colors ${
                workspaceMode === 'organization' ? 'bg-white text-[#191A23] shadow-sm' : 'text-[#344256]'
              }`}
            >
              Org Team
            </button>
          </div>
        </div>
      )}

      {/* Primary & Governance Navigation with Shared-Element Liquid Pill */}
      <nav
        ref={navRef}
        className="relative flex-1 py-4 px-3 overflow-y-auto"
        aria-label="Workspace navigation"
      >
        {pillStyle.visible && (
          <div
            aria-hidden="true"
            className="liquid-pill-indicator absolute left-3 right-3 rounded-xl pointer-events-none z-0"
            style={{
              top: 0,
              height: `${pillStyle.height}px`,
              transform: `translate3d(0, ${pillStyle.top}px, 0) scaleY(${
                pillStyle.stretching ? 1.07 : 1
              })`,
            }}
          />
        )}

        <div className="space-y-1 z-10">
          <p className="px-3.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#344256]/60">
            {workspaceMode === 'organization' ? 'Organization Vault' : 'Workspace'}
          </p>
          {workspaceItems.map(renderButton)}
        </div>

        {orgItems.length > 0 && (
          <div className="mt-5 pt-4 border-t border-[#191A23]/10 space-y-1 z-10">
            <p className="px-3.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#191A23]">
              Team &amp; Organization
            </p>
            {orgItems.map(renderButton)}
          </div>
        )}

        {adminItems.length > 0 && (
          <div className="mt-5 pt-4 border-t border-[#191A23]/10 space-y-1 z-10">
            <p className="px-3.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#191A23]">
              Governance &amp; Security
            </p>
            {adminItems.map(renderButton)}
          </div>
        )}
      </nav>

      {/* Smoked Deep-Green Storage Footer (omitted for invitation-only External users with 0 personal quota) */}
      {!isExternalRole(user) && (
        <div className="glass-smoked p-4 m-3 rounded-2xl text-white shrink-0">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#B9FF66]">
              <HardDrive className="w-3.5 h-3.5 text-[#22C55E]" aria-hidden="true" />
              <span>{workspaceMode === 'organization' ? 'Org Quota' : 'Vault Quota'}</span>
            </div>
            <span className="font-mono text-[10px] text-[#B9FF66]/80">
              {(storageStats?.used_percentage || 0).toFixed(1)}%
            </span>
          </div>
          <ProgressBar progress={storageStats?.used_percentage || 0} />
          <div className="flex justify-between items-center text-[11px] text-[#B9FF66]/75 mt-2 font-mono">
            <span>{formatBytes(storageStats?.used_bytes)}</span>
            <span>{formatBytes(storageStats?.quota_bytes || 1073741824)}</span>
          </div>
        </div>
      )}
    </div>
  );
};

export const Sidebar = ({
  currentTab,
  onSelectTab,
  storageStats,
  unreadNotifications = 0,
  userRole = 'User',
  user,
  workspaceMode = 'personal',
  onSwitchWorkspace = () => {},
  mobileOpen = false,
  onCloseMobile = () => {},
}) => {
  const isExternal = isExternalRole(user || { role: userRole });
  const isOrgMode = workspaceMode === 'organization' && Boolean(user?.organization);
  const orgRole = user?.organization?.member_role || 'member';

  const workspaceItems = isExternal
    ? [
        { id: 'dashboard', label: 'External Overview', icon: LayoutDashboard },
        {
          id: 'shared-with-me',
          label: 'Shared With Me',
          icon: Users,
          badge: storageStats?.shared_with_me_count || 0,
        },
        { id: 'activities', label: 'Activity', icon: Activity },
        {
          id: 'notifications',
          label: 'Notifications',
          icon: Bell,
          badge: unreadNotifications || 0,
        },
        { id: 'settings', label: 'Settings', icon: Settings },
      ]
    : [
        { id: 'dashboard', label: isOrgMode ? 'Org Overview' : 'Overview', icon: LayoutDashboard },
        { id: 'files', label: isOrgMode ? 'Org Files' : 'My Files', icon: FolderKanban },
        { id: 'folders', label: isOrgMode ? 'Org Folders' : 'Folders', icon: FolderLock },
        {
          id: 'shared-with-me',
          label: 'Shared With Me',
          icon: Users,
          badge: storageStats?.shared_with_me_count || 0,
        },
        { id: 'shared-by-me', label: isOrgMode ? 'Org Shares' : 'Shared By Me', icon: ShieldCheck },
        { id: 'starred', label: 'Starred', icon: Star },
        { id: 'trash', label: 'Trash', icon: Trash2 },
        { id: 'activities', label: 'My Activity', icon: Activity },
        {
          id: 'notifications',
          label: 'Notifications',
          icon: Bell,
          badge: unreadNotifications || 0,
        },
        { id: 'settings', label: 'Account Settings', icon: Settings },
      ];

  const orgItems = isOrgMode
    ? [
        { id: 'org-members', label: 'Team Members', icon: Users },
        ...(orgRole === 'owner' || orgRole === 'manager'
          ? [{ id: 'org-activity', label: 'Org Activity', icon: ClipboardList }]
          : []),
        { id: 'org-settings', label: 'Organization', icon: Building2 },
      ]
    : [];

  const adminItems =
    isAdminRole(user || { role: userRole })
      ? [
          { id: 'admin', label: 'Platform Governance', icon: ShieldCheck },
          { id: 'audit-logs', label: 'Audit Logs', icon: ClipboardList },
          { id: 'reports', label: 'Reports', icon: FileBarChart2 },
          { id: 'storage-analytics', label: 'Analytics', icon: PieChart },
          { id: 'security-monitoring', label: 'Security Center', icon: ShieldAlert },
        ]
      : [];

  useEffect(() => {
    if (!mobileOpen) return;
    const handleEsc = (e) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [mobileOpen, onCloseMobile]);

  const handleSelect = (id) => {
    onSelectTab(id);
    onCloseMobile();
  };

  return (
    <>
      <aside className="hidden lg:block w-64 h-screen sticky top-0 shrink-0 z-30">
        <SidebarPanel
          currentTab={currentTab}
          workspaceItems={workspaceItems}
          orgItems={orgItems}
          adminItems={adminItems}
          storageStats={storageStats}
          user={user}
          workspaceMode={workspaceMode}
          onSwitchWorkspace={onSwitchWorkspace}
          onSelect={handleSelect}
          onCloseMobile={onCloseMobile}
        />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Workspace menu">
          <div
            className="fixed inset-0 bg-[#191A23]/45 backdrop-blur-sm animate-fade-in"
            onClick={onCloseMobile}
          />
          <aside className="fixed inset-y-0 left-0 w-72 max-w-[85vw] shadow-2xl animate-fade-in">
            <SidebarPanel
              currentTab={currentTab}
              workspaceItems={workspaceItems}
              orgItems={orgItems}
              adminItems={adminItems}
              storageStats={storageStats}
              user={user}
              workspaceMode={workspaceMode}
              onSwitchWorkspace={onSwitchWorkspace}
              onSelect={handleSelect}
              onCloseMobile={onCloseMobile}
              isMobileDrawer
            />
          </aside>
        </div>
      )}
    </>
  );
};
