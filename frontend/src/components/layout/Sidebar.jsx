import React from 'react';
import { 
  FolderLock, 
  LayoutDashboard, 
  FolderKanban, 
  Share2, 
  Trash2, 
  Star, 
  ShieldCheck, 
  HardDrive
} from 'lucide-react';
import { ProgressBar } from '../ui/ProgressBar';

export const Sidebar = ({ currentTab, onSelectTab, storageStats }) => {
  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'files', label: 'All Files', icon: FolderKanban },
    { id: 'starred', label: 'Starred Files', icon: Star },
    { id: 'trash', label: 'Trash Bin', icon: Trash2 },
  ];

  const formatBytes = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  return (
    <aside className="w-64 bg-white border-r border-slate-200/80 flex flex-col h-screen select-none shrink-0">
      {/* Brand Header */}
      <div className="h-16 flex items-center px-6 border-b border-slate-100 gap-3">
        <div className="w-9 h-9 rounded-xl bg-[#15803D] flex items-center justify-center text-white shadow-sm">
          <FolderLock className="w-5 h-5 text-white" />
        </div>
        <div>
          <span className="font-bold text-lg tracking-tight text-slate-900 block leading-tight">TrustShare</span>
          <span className="text-[10px] uppercase tracking-wider text-[#15803D] font-semibold">Secure Cloud</span>
        </div>
      </div>

      {/* Navigation */}
      <div className="flex-1 py-6 px-3 space-y-1 overflow-y-auto">
        <div className="px-3 pb-2 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
          Workspace
        </div>
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectTab(item.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                isActive
                  ? 'bg-[#DCFCE7] text-[#166534] font-semibold shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-[#15803D]' : 'text-slate-400'}`} />
              <span>{item.label}</span>
            </button>
          );
        })}

        <div className="pt-6 px-3 pb-2 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
          Compliance & Security
        </div>
        <div className="px-3.5 py-2 flex items-center gap-2.5 text-xs text-slate-500 bg-slate-50 rounded-lg border border-slate-100">
          <ShieldCheck className="w-4 h-4 text-[#15803D] shrink-0" />
          <span>Role-Based Governance (RBAC Active)</span>
        </div>
      </div>

      {/* Storage Gauge Widget in Sidebar */}
      <div className="p-4 border-t border-slate-100 bg-slate-50/50 m-3 rounded-2xl border">
        <div className="flex items-center gap-2 mb-2 text-xs font-semibold text-slate-700">
          <HardDrive className="w-4 h-4 text-[#15803D]" />
          <span>Storage Capacity</span>
        </div>
        <ProgressBar progress={storageStats?.used_percentage || 0} />
        <div className="flex justify-between items-center text-[11px] text-slate-500 mt-2 font-medium">
          <span>{formatBytes(storageStats?.used_bytes)} used</span>
          <span>{formatBytes(storageStats?.quota_bytes || 1073741824)}</span>
        </div>
      </div>
    </aside>
  );
};
