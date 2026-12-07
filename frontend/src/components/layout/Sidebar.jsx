import React from 'react';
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
  X
} from 'lucide-react';
import { ProgressBar } from '../ui/ProgressBar';

export const Sidebar = ({
  currentTab,
  onSelectTab,
  storageStats,
  unreadNotifications = 0,
  userRole = 'User',
  mobileOpen = false,
  onCloseMobile = () => {}
}) => {
  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'files', label: 'My Files', icon: FolderKanban },
    {
      id: 'shared-with-me',
      label: 'Shared with Me',
      icon: Users,
      badge: storageStats?.shared_with_me_count || 0,
    },
    { id: 'starred', label: 'Starred', icon: Star },
    { id: 'trash', label: 'Trash', icon: Trash2 },
    { id: 'activities', label: 'Activity Monitor', icon: Activity },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: Bell,
      badge: unreadNotifications || 0,
    },
  ];

  if (userRole === 'Admin') {
    menuItems.push({ id: 'audit-logs', label: 'Audit Logs', icon: ClipboardList });
    menuItems.push({ id: 'reports', label: 'Reports', icon: FileBarChart2 });
    menuItems.push({ id: 'storage-analytics', label: 'Storage Analytics', icon: PieChart });
    menuItems.push({ id: 'security-monitoring', label: 'Security Monitoring', icon: ShieldAlert });
    menuItems.push({ id: 'admin', label: 'Admin Panel', icon: ShieldCheck });
  }

  const formatBytes = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  const handleSelect = (id) => {
    onSelectTab(id);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200/80 select-none">
      {/* Brand Header */}
      <div className="h-16 flex items-center justify-between px-5 border-b border-slate-100">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#15803D] flex items-center justify-center text-white shadow-sm">
            <FolderLock className="w-4 h-4" />
          </div>
          <span className="font-semibold text-base tracking-tight text-slate-900">
            TrustShare
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary Navigation */}
      <nav className="flex-1 py-5 px-3 space-y-1 overflow-y-auto" aria-label="Main navigation">
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`group w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${
                isActive
                  ? 'bg-[#DCFCE7] text-[#166534] font-semibold'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon
                className={`w-4 h-4 transition-transform duration-150 group-hover:scale-105 ${
                  isActive ? 'text-[#15803D]' : 'text-slate-400 group-hover:text-slate-600'
                }`}
              />
              <span className="flex-1 text-left">{item.label}</span>
              {item.badge > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-white text-[#166534] border border-[#BBF7D0]">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Storage Capacity Footer */}
      <div className="p-4 m-3 rounded-2xl bg-[#F0FDF4]/60 border border-[#DCFCE7]">
        <div className="flex items-center gap-2 mb-2 text-xs font-semibold text-[#166534]">
          <HardDrive className="w-3.5 h-3.5 text-[#15803D]" />
          <span>Storage</span>
        </div>
        <ProgressBar progress={storageStats?.used_percentage || 0} />
        <div className="flex justify-between items-center text-[11px] text-slate-500 mt-2 font-medium">
          <span>{formatBytes(storageStats?.used_bytes)} used</span>
          <span>{formatBytes(storageStats?.quota_bytes || 1073741824)}</span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 h-screen sticky top-0 shrink-0">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/35 backdrop-blur-sm animate-fade-in"
            onClick={onCloseMobile}
          />
          <aside className="fixed inset-y-0 left-0 w-64 max-w-[80vw] shadow-xl animate-fade-in">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
};
