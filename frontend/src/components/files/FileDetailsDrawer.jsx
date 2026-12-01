import React, { useState } from 'react';
import {
  X,
  FileCheck2,
  Copy,
  Check,
  ShieldCheck,
  Calendar,
  Download,
  Share2,
  Trash2
} from 'lucide-react';
import { Button } from '../ui/Button';

export const FileDetailsDrawer = ({
  isOpen,
  onClose,
  file,
  onDownload,
  onShare,
  onDelete,
  isReadOnly = false
}) => {
  const [copiedHash, setCopiedHash] = useState(false);

  if (!isOpen || !file) return null;

  const copyHash = () => {
    if (file.file_hash) {
      navigator.clipboard.writeText(file.file_hash);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 2000);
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
    <div className="fixed inset-0 z-50 overflow-hidden" role="dialog" aria-modal="true">
      <div
        className="fixed inset-0 bg-slate-900/30 backdrop-blur-sm animate-fade-in"
        onClick={onClose}
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-8">
        <div className="w-screen max-w-md bg-white border-l border-slate-200/80 shadow-2xl flex flex-col animate-drawer-in">
          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#DCFCE7] text-[#166534] flex items-center justify-center">
                <FileCheck2 className="w-4 h-4 text-[#15803D]" />
              </div>
              <h3 className="font-semibold text-slate-900 text-sm">File Details</h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close details"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 p-6 space-y-5 overflow-y-auto">
            <div>
              <p className="text-xs text-slate-400 font-medium">File name</p>
              <h2 className="text-base font-semibold text-slate-900 mt-0.5 break-all">
                {file.original_name}
              </h2>
              <span className="inline-block mt-2 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-xs font-medium">
                {file.mime_type}
              </span>
            </div>

            {/* Attributes */}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 bg-slate-50/80 rounded-xl border border-slate-100">
                <span className="text-slate-400 block text-[11px] font-medium">Size</span>
                <span className="font-semibold text-slate-800 mt-0.5 block">
                  {formatBytes(file.file_size_bytes)}
                </span>
              </div>

              <div className="p-3.5 bg-slate-50/80 rounded-xl border border-slate-100">
                <span className="text-slate-400 block text-[11px] font-medium">Status</span>
                <span className="font-semibold text-[#15803D] mt-0.5 block">Verified</span>
              </div>
            </div>

            <div className="p-3.5 bg-slate-50/80 rounded-xl border border-slate-100 text-xs flex items-center justify-between">
              <div>
                <span className="text-slate-400 block text-[11px] font-medium">Uploaded</span>
                <span className="font-medium text-slate-700 mt-0.5 block">
                  {new Date(file.created_at).toLocaleString()}
                </span>
              </div>
              <Calendar className="w-4 h-4 text-slate-400" />
            </div>

            {/* SHA-256 Hash */}
            <div className="p-4 bg-[#F0FDF4] border border-[#DCFCE7] rounded-2xl space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#166534] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#15803D]" />
                  SHA-256 Checksum
                </span>
                <button
                  type="button"
                  onClick={copyHash}
                  className="text-xs text-[#15803D] hover:underline font-medium flex items-center gap-1"
                >
                  {copiedHash ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedHash ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="text-[11px] font-mono text-slate-700 bg-white p-2.5 rounded-xl border border-[#DCFCE7] break-all select-all">
                {file.file_hash || 'Verified upon upload'}
              </p>
            </div>
          </div>

          {/* Action Footer */}
          <div className="p-5 border-t border-slate-100 space-y-2">
            <div className={`grid ${isReadOnly ? 'grid-cols-1' : 'grid-cols-2'} gap-2`}>
              <Button
                variant="primary"
                size="md"
                onClick={() => onDownload(file)}
                icon={Download}
                className="w-full"
              >
                Download
              </Button>
              {!isReadOnly && (
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => onShare(file)}
                  icon={Share2}
                  className="w-full"
                >
                  Share
                </Button>
              )}
            </div>
            {!isReadOnly && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onDelete(file)}
                icon={Trash2}
                className="w-full text-rose-600 hover:bg-rose-50 hover:text-rose-700"
              >
                Delete File
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
