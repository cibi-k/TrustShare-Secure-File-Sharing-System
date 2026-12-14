import React, { useState, useEffect } from 'react';
import {
  X,
  FileCheck2,
  Copy,
  Check,
  ShieldCheck,
  Calendar,
  Download,
  Share2,
  Trash2,
  Lock,
  Pencil,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Cloud,
  ExternalLink,
  Eye
} from 'lucide-react';
import api from '../../services/api';
import { Button } from '../ui/Button';
import { SplitConfirmButton } from '../ui/SplitConfirmButton';

export const FileDetailsDrawer = ({
  isOpen,
  onClose,
  file,
  folders = [],
  currentUserId,
  onDownload,
  onPreview,
  onShare,
  onDelete,
  onRestore,
  onRename,
  onMoveFolder,
  isReadOnly = false
}) => {
  const [copiedHash, setCopiedHash] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [newName, setNewName] = useState('');
  const [savingRename, setSavingRename] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState(null);
  const [verifyError, setVerifyError] = useState('');
  const [presigning, setPresigning] = useState(false);
  const [presignedData, setPresignedData] = useState(null);
  const [presignError, setPresignError] = useState('');

  useEffect(() => {
    if (file) {
      setNewName(file.original_name || '');
      setIsRenaming(false);
      setVerifyResult(null);
      setVerifyError('');
      setPresignedData(null);
      setPresignError('');
    }
  }, [file]);

  const handleGeneratePresignedUrl = async () => {
    setPresigning(true);
    setPresignError('');
    try {
      const res = await api.get(`/files/${file.id}/presigned-url`);
      setPresignedData(res.data);
    } catch (err) {
      setPresignError(err.response?.data?.detail || 'Failed to generate presigned S3 URL.');
    } finally {
      setPresigning(false);
    }
  };

  if (!isOpen || !file) return null;

  const isOwner = !currentUserId || file.owner_id === currentUserId;

  const copyHash = () => {
    if (file.file_hash) {
      navigator.clipboard.writeText(file.file_hash);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 2000);
    }
  };

  const handleVerifyIntegrity = async () => {
    setVerifying(true);
    setVerifyError('');
    try {
      const res = await api.post(`/files/${file.id}/verify`);
      setVerifyResult(res.data);
    } catch (err) {
      setVerifyError(err.response?.data?.detail || 'Integrity check failed.');
    } finally {
      setVerifying(false);
    }
  };

  const handleRenameSubmit = async (e) => {
    e.preventDefault();
    if (!newName.trim() || newName.trim() === file.original_name) {
      setIsRenaming(false);
      return;
    }
    setSavingRename(true);
    try {
      await onRename?.(file, newName.trim());
      setIsRenaming(false);
    } finally {
      setSavingRename(false);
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
              <h3 className="font-semibold text-slate-900 text-sm">File Details &amp; Security</h3>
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
            {/* File Name + Inline Rename */}
            <div>
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-400 font-medium">File name</p>
                {!isReadOnly && isOwner && !isRenaming && onRename && (
                  <button
                    type="button"
                    onClick={() => setIsRenaming(true)}
                    className="text-xs text-[#15803D] hover:underline font-medium inline-flex items-center gap-1"
                  >
                    <Pencil className="w-3 h-3" /> Rename
                  </button>
                )}
              </div>

              {isRenaming ? (
                <form onSubmit={handleRenameSubmit} className="mt-1.5 flex items-center gap-2">
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    autoFocus
                    className="flex-1 text-sm border border-[#15803D] rounded-xl px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#DCFCE7]"
                  />
                  <Button type="submit" size="sm" isLoading={savingRename}>
                    Save
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setIsRenaming(false);
                      setNewName(file.original_name);
                    }}
                  >
                    Cancel
                  </Button>
                </form>
              ) : (
                <h2 className="text-base font-semibold text-slate-900 mt-0.5 break-all">
                  {file.original_name}
                </h2>
              )}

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
                <span className="text-slate-400 block text-[11px] font-medium">Encryption</span>
                <span className="font-semibold text-[#15803D] mt-0.5 inline-flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  {file.is_encrypted ? (file.encryption_algorithm || 'AES-256-GCM') : 'Unencrypted'}
                </span>
              </div>

              <div className="col-span-2 p-3.5 bg-slate-50/80 rounded-xl border border-slate-100 flex items-center justify-between">
                <div>
                  <span className="text-slate-400 block text-[11px] font-medium">Storage Vault</span>
                  <span className="font-semibold text-slate-800 mt-0.5 inline-flex items-center gap-1.5">
                    <Cloud className="w-3.5 h-3.5 text-[#15803D]" />
                    {file.storage_provider === 's3' ? 'AWS S3 Private Bucket' : 'Local Encrypted Vault'}
                  </span>
                </div>
                {file.storage_provider === 's3' && (
                  <Button
                    variant="subtle"
                    size="sm"
                    onClick={handleGeneratePresignedUrl}
                    isLoading={presigning}
                  >
                    Presigned URL
                  </Button>
                )}
              </div>
            </div>

            {presignedData && (
              <div className="p-3.5 bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl text-[11px] space-y-1.5 animate-fade-in">
                <div className="flex items-center justify-between text-[#166534] font-semibold">
                  <span>AWS S3 Presigned Link ({presignedData.expires_in_seconds}s TTL)</span>
                  <a
                    href={presignedData.presigned_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#15803D] hover:underline"
                  >
                    Open <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <p className="font-mono text-[10px] text-slate-600 break-all bg-white p-2 rounded-lg border border-[#DCFCE7]">
                  {presignedData.presigned_url}
                </p>
              </div>
            )}

            {presignError && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-[11px] text-rose-700 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{presignError}</span>
              </div>
            )}

            {/* Folder Assignment */}
            {!isReadOnly && isOwner && !file.is_trashed && onMoveFolder && (
              <div>
                <label className="block text-xs font-medium text-slate-500 mb-1.5">
                  Folder Location
                </label>
                <select
                  value={file.folder_id || ''}
                  onChange={(e) => onMoveFolder(file, e.target.value)}
                  className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 bg-white text-slate-700 focus:outline-none focus:border-[#15803D]"
                >
                  <option value="">All Folders (Root)</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="p-3.5 bg-slate-50/80 rounded-xl border border-slate-100 text-xs flex items-center justify-between">
              <div>
                <span className="text-slate-400 block text-[11px] font-medium">Uploaded</span>
                <span className="font-medium text-slate-700 mt-0.5 block">
                  {new Date(file.created_at).toLocaleString()}
                </span>
              </div>
              <Calendar className="w-4 h-4 text-slate-400" />
            </div>

            {/* SHA-256 Hash & Live Integrity Verification */}
            <div className="p-4 bg-[#F0FDF4] border border-[#DCFCE7] rounded-2xl space-y-2.5">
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

              <Button
                variant="subtle"
                size="sm"
                onClick={handleVerifyIntegrity}
                isLoading={verifying}
                className="w-full"
              >
                Verify Encryption &amp; Integrity Now
              </Button>

              {verifyResult && (
                <div className="p-2.5 bg-white border border-[#BBF7D0] rounded-xl text-[11px] text-[#166534] flex items-start gap-2 animate-fade-in">
                  <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">
                      {verifyResult.integrity_verified
                        ? 'SHA-256 & Ciphertext Integrity Verified'
                        : 'Checksum Mismatch Detected'}
                    </p>
                    <p className="text-slate-500 mt-0.5">
                      Algorithm: {verifyResult.encryption_algorithm} · Checked{' '}
                      {new Date(verifyResult.verified_at).toLocaleTimeString()}
                    </p>
                  </div>
                </div>
              )}

              {verifyError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-[11px] text-rose-700 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{verifyError}</span>
                </div>
              )}
            </div>
          </div>

          {/* Action Footer */}
          <div className="p-5 border-t border-slate-100 space-y-2">
            {file.is_trashed && !isReadOnly && isOwner && onRestore ? (
              <Button
                variant="primary"
                size="md"
                onClick={() => {
                  onRestore(file);
                  onClose();
                }}
                icon={RotateCcw}
                className="w-full"
              >
                Restore from Trash
              </Button>
            ) : (
              <div className={`grid ${isReadOnly || !isOwner ? 'grid-cols-2' : 'grid-cols-3'} gap-2`}>
                {onPreview && (
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => {
                      onClose();
                      onPreview(file);
                    }}
                    icon={Eye}
                    className="w-full"
                  >
                    Preview
                  </Button>
                )}
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => onDownload(file)}
                  icon={Download}
                  className="w-full"
                >
                  Download
                </Button>
                {!isReadOnly && isOwner && (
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
            )}

            {!isReadOnly && isOwner && (
              <div className="pt-1 flex justify-center">
                <SplitConfirmButton
                  onConfirm={() => onDelete(file)}
                  icon={Trash2}
                  label={file.is_trashed ? 'Delete Permanently' : 'Move to Trash'}
                  confirmLabel={file.is_trashed ? 'Confirm Delete' : 'Confirm Trash'}
                  cancelLabel="Cancel"
                  className="w-full justify-center py-2"
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
