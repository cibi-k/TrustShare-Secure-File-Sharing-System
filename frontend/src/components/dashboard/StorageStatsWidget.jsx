import React from 'react';
import { HardDrive, Files, ShieldCheck, KeyRound, Sparkles, Database, Server, Zap } from 'lucide-react';
import { ProgressBar } from '../ui/ProgressBar';

export const StorageStatsWidget = ({ stats, userName }) => {
  const formatBytes = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  const used = stats?.storage?.used_bytes || 0;
  const quota = stats?.storage?.quota_bytes || (1024 * 1024 * 1024);
  const percentage = stats?.storage?.used_percentage || 0;
  const totalFiles = stats?.storage?.total_files || 0;
  const dbStatus = stats?.database_status;

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-emerald-900 via-[#166534] to-[#15803D] rounded-2xl p-6 sm:p-8 text-white shadow-lg relative overflow-hidden">
        {/* Subtle decorative mesh background */}
        <div className="absolute right-0 top-0 bottom-0 w-1/3 opacity-10 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-white to-transparent pointer-events-none" />
        
        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-xs font-medium text-emerald-200 mb-3 border border-white/10">
            <Sparkles className="w-3.5 h-3.5" />
            <span>TrustShare Milestone 1 Active Prototype</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            Welcome back, {userName || 'Collaborator'}
          </h1>
          <p className="text-sm text-emerald-100 mt-2 leading-relaxed">
            Your encrypted vault is fully operational. Files are verified with SHA-256 integrity checksums and role-governed access controls.
          </p>

          {/* Database Health Summary Pills */}
          <div className="mt-5 flex flex-wrap items-center gap-2 pt-2 border-t border-white/10 text-xs">
            <span className="text-emerald-200 text-[11px] font-semibold uppercase tracking-wider mr-1">
              Data Infrastructure:
            </span>
            
            {/* PostgreSQL */}
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/20 backdrop-blur-xs text-white text-[11px] font-medium border border-white/15">
              <Database className="w-3 h-3 text-emerald-300" />
              <span>PostgreSQL / SQL</span>
              <span className={`w-1.5 h-1.5 rounded-full ${dbStatus?.postgresql_relational === 'connected' ? 'bg-emerald-400' : 'bg-amber-400'}`} />
            </div>

            {/* MongoDB */}
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/20 backdrop-blur-xs text-white text-[11px] font-medium border border-white/15">
              <Server className="w-3 h-3 text-emerald-300" />
              <span>MongoDB Logs</span>
              <span className={`w-1.5 h-1.5 rounded-full ${dbStatus?.mongodb_document === 'connected' ? 'bg-emerald-400' : 'bg-slate-400'}`} />
            </div>

            {/* Redis */}
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/20 backdrop-blur-xs text-white text-[11px] font-medium border border-white/15">
              <Zap className="w-3 h-3 text-emerald-300" />
              <span>Redis Cache</span>
              <span className={`w-1.5 h-1.5 rounded-full ${dbStatus?.redis_cache === 'connected' ? 'bg-emerald-400' : 'bg-slate-400'}`} />
            </div>
          </div>
        </div>
      </div>

      {/* 4 Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Files */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Files</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#15803D] flex items-center justify-center">
              <Files className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900">{totalFiles}</div>
          <p className="text-xs text-slate-400 mt-1">Across all folders</p>
        </div>

        {/* Storage Used */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Storage Capacity</span>
            <div className="w-9 h-9 rounded-xl bg-[#DCFCE7] text-[#166534] flex items-center justify-center">
              <HardDrive className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900">{formatBytes(used)}</div>
          <div className="mt-2.5">
            <ProgressBar progress={percentage} />
            <div className="flex justify-between text-[11px] text-slate-500 mt-1 font-medium">
              <span>{percentage}% utilized</span>
              <span>Quota: {formatBytes(quota)}</span>
            </div>
          </div>
        </div>

        {/* Security / RBAC */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Security Engine</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#15803D] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
          </div>
          <div className="text-base font-bold text-slate-900">Bcrypt + JWT Active</div>
          <p className="text-xs text-slate-400 mt-1">Role-Based Access Governance</p>
        </div>

        {/* Integrity Check */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Storage Provider</span>
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
              <KeyRound className="w-5 h-5" />
            </div>
          </div>
          <div className="text-base font-bold text-slate-900">Modular Local Disk</div>
          <p className="text-xs text-emerald-700 font-medium mt-1">Ready for AWS S3 / Azure</p>
        </div>
      </div>
    </div>
  );
};
