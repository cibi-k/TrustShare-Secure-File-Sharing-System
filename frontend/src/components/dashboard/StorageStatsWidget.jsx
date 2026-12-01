import React from 'react';
import { HardDrive, Files, ShieldCheck, UploadCloud } from 'lucide-react';
import { ProgressBar } from '../ui/ProgressBar';
import { Button } from '../ui/Button';

export const StorageStatsWidget = ({ stats, userName, userRole, onOpenUpload }) => {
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
  const encryptionEnabled = stats?.storage?.encryption_enabled ?? true;
  const isGuest = userRole === 'Guest';

  return (
    <div className="space-y-6">
      {/* Minimal Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Welcome back, {userName || 'Collaborator'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Overview of your files and storage usage
          </p>
        </div>

        {!isGuest && onOpenUpload && (
          <Button
            variant="primary"
            size="md"
            icon={UploadCloud}
            onClick={onOpenUpload}
            className="self-start sm:self-auto"
          >
            Upload File
          </Button>
        )}
      </div>

      {/* 3 Essential Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Total Files */}
        <div className="group bg-white rounded-2xl p-5 border border-slate-200/80 hover:border-[#15803D]/35 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-slate-500">Total Files</span>
            <div className="w-9 h-9 rounded-xl bg-[#DCFCE7] text-[#166534] flex items-center justify-center transition-transform duration-200 group-hover:scale-105">
              <Files className="w-4 h-4 text-[#15803D]" />
            </div>
          </div>
          <div className="text-2xl font-semibold tracking-tight text-slate-900">
            {totalFiles}
          </div>
          <p className="text-xs text-slate-400 mt-1">
            {encryptionEnabled
              ? `${encryptedFiles} encrypted with AES-256-GCM`
              : 'Active files in vault'}
          </p>
        </div>

        {/* Storage Used */}
        <div className="group bg-white rounded-2xl p-5 border border-slate-200/80 hover:border-[#15803D]/35 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-slate-500">Storage Used</span>
            <div className="w-9 h-9 rounded-xl bg-[#DCFCE7] text-[#166534] flex items-center justify-center transition-transform duration-200 group-hover:scale-105">
              <HardDrive className="w-4 h-4 text-[#15803D]" />
            </div>
          </div>
          <div className="text-2xl font-semibold tracking-tight text-slate-900">
            {formatBytes(used)}
          </div>
          <div className="mt-2.5">
            <ProgressBar progress={percentage} />
            <div className="flex justify-between text-[11px] text-slate-400 mt-1.5 font-medium">
              <span>{percentage}% used</span>
              <span>{formatBytes(quota)} total</span>
            </div>
          </div>
        </div>

        {/* Role & Access */}
        <div className="group bg-white rounded-2xl p-5 border border-slate-200/80 hover:border-[#15803D]/35 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-slate-500">Access Level</span>
            <div className="w-9 h-9 rounded-xl bg-[#DCFCE7] text-[#166534] flex items-center justify-center transition-transform duration-200 group-hover:scale-105">
              <ShieldCheck className="w-4 h-4 text-[#15803D]" />
            </div>
          </div>
          <div className="text-2xl font-semibold tracking-tight text-slate-900">
            {userRole || 'User'}
          </div>
          <p className="text-xs text-[#15803D] font-medium mt-1">
            {isGuest ? 'Read-only access enabled' : 'Upload, manage & share enabled'}
          </p>
        </div>
      </div>
    </div>
  );
};
