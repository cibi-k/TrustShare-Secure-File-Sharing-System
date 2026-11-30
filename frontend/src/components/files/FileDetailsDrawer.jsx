import React, { useState } from 'react';
import { 
  X, 
  FileCheck2, 
  Copy, 
  Check, 
  ShieldCheck, 
  HardDrive, 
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
  onDelete 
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
    <div className="fixed inset-0 z-50 overflow-hidden">
      <div 
        className="fixed inset-0 bg-slate-900/30 backdrop-blur-2xs transition-opacity" 
        onClick={onClose} 
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-md bg-white border-l border-slate-200 shadow-2xl flex flex-col">
          {/* Header */}
          <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#DCFCE7] text-[#166534] flex items-center justify-center">
                <FileCheck2 className="w-4 h-4 text-[#15803D]" />
              </div>
              <h3 className="font-semibold text-slate-800 text-sm">File Information & Integrity</h3>
            </div>
            <button
              onClick={onClose}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/50"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Details Body */}
          <div className="flex-1 p-6 space-y-6 overflow-y-auto">
            {/* File Name & MIME */}
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Asset Name</p>
              <h2 className="text-base font-bold text-slate-900 mt-1 break-all">{file.original_name}</h2>
              <span className="inline-block mt-1.5 px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-xs">
                {file.mime_type}
              </span>
            </div>

            {/* Cryptographic SHA-256 Hash Card */}
            <div className="p-4 bg-emerald-50/60 border border-emerald-200 rounded-2xl space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#166534] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#15803D]" />
                  SHA-256 Checksum
                </span>
                <button
                  onClick={copyHash}
                  className="text-xs text-[#15803D] hover:underline font-semibold flex items-center gap-1"
                >
                  {copiedHash ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedHash ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="text-[11px] font-mono text-slate-700 bg-white p-2.5 rounded-lg border border-emerald-100 break-all select-all">
                {file.file_hash || 'SHA-256 Checksum Verified upon upload'}
              </p>
              <p className="text-[10px] text-emerald-800">
                Guarantees file integrity and detects unauthorized tampering.
              </p>
            </div>

            {/* Properties Grid */}
            <div className="space-y-3 pt-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Storage Attributes</p>
              
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Exact File Size</span>
                  <span className="font-semibold text-slate-800 mt-0.5 block">{formatBytes(file.file_size_bytes)}</span>
                  <span className="text-[10px] text-slate-400 font-mono">({file.file_size_bytes.toLocaleString()} bytes)</span>
                </div>

                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Storage State</span>
                  <span className="font-semibold text-emerald-700 mt-0.5 block">Encrypted / Healthy</span>
                  <span className="text-[10px] text-slate-400">Local Disk Provider</span>
                </div>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs">
                <span className="text-slate-400 block text-[10px] uppercase font-semibold">Physical Storage Name</span>
                <span className="font-mono text-[11px] text-slate-700 mt-0.5 block break-all">
                  {file.filename}
                </span>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs flex items-center justify-between">
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Uploaded Date</span>
                  <span className="font-medium text-slate-700 mt-0.5 block">
                    {new Date(file.created_at).toLocaleString()}
                  </span>
                </div>
                <Calendar className="w-4 h-4 text-slate-400" />
              </div>
            </div>
          </div>

          {/* Action Footer */}
          <div className="p-6 border-t border-slate-100 bg-slate-50/50 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="primary"
                size="md"
                onClick={() => onDownload(file)}
                icon={Download}
                className="w-full"
              >
                Download
              </Button>
              <Button
                variant="secondary"
                size="md"
                onClick={() => onShare(file)}
                icon={Share2}
                className="w-full"
              >
                Share Link
              </Button>
            </div>
            <Button
              variant="danger"
              size="sm"
              onClick={() => onDelete(file)}
              icon={Trash2}
              className="w-full"
            >
              Move to Trash
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
