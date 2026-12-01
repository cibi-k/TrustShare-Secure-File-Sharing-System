import React, { useState, useEffect } from 'react';
import {
  FolderLock,
  Download,
  ShieldCheck,
  Lock,
  Clock,
  AlertCircle,
  ArrowLeft,
  FileText
} from 'lucide-react';
import api from '../../services/api';
import { Button } from '../ui/Button';
import { Badge } from '../ui/ProgressBar';

export const SharedLinkLanding = ({ shareToken, onBackToApp }) => {
  const [metadata, setMetadata] = useState(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchSharedInfo = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await api.get(`/files/shared/${shareToken}`);
        setMetadata(res.data);
      } catch (err) {
        setError(
          err.response?.data?.detail ||
            'This share link is invalid, expired, or has been revoked.'
        );
      } finally {
        setLoading(false);
      }
    };
    if (shareToken) {
      fetchSharedInfo();
    }
  }, [shareToken]);

  const handleDownload = async () => {
    if (!metadata) return;
    setDownloading(true);
    try {
      const response = await api.get(`/files/shared/${shareToken}`, {
        params: { download: true },
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', metadata.file_name);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to download shared file.');
    } finally {
      setDownloading(false);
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
    <div className="min-h-screen bg-white relative flex items-center justify-center p-4 sm:p-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(220,252,231,0.55),_transparent_60%)]"
      />

      <div className="relative z-10 w-full max-w-md bg-white rounded-2xl border border-slate-200/80 shadow-lg shadow-slate-200/40 p-7 sm:p-8 animate-slide-up">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#15803D] text-white flex items-center justify-center">
              <FolderLock className="w-4 h-4" />
            </div>
            <span className="font-semibold text-base text-slate-900">TrustShare</span>
          </div>
          <Badge variant="green">Shared File</Badge>
        </div>

        {loading ? (
          <div className="py-10 text-center space-y-3">
            <div className="w-8 h-8 border-2 border-[#15803D] border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs text-slate-500">Verifying share token...</p>
          </div>
        ) : error ? (
          <div className="py-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">Link Unavailable</h2>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">{error}</p>
            </div>
            <Button variant="secondary" size="sm" icon={ArrowLeft} onClick={onBackToApp}>
              Go to TrustShare
            </Button>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="p-4 bg-[#F0FDF4] border border-[#DCFCE7] rounded-2xl flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-white text-[#15803D] flex items-center justify-center shrink-0 border border-[#DCFCE7]">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-semibold text-slate-900 break-all">
                  {metadata.file_name}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {formatBytes(metadata.file_size_bytes)} · {metadata.mime_type}
                </p>
                <p className="text-[11px] text-[#166534] font-medium mt-1">
                  Shared by {metadata.shared_by}
                </p>
              </div>
            </div>

            <div className="space-y-2 text-xs text-slate-600">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="inline-flex items-center gap-1.5 text-slate-500">
                  <Lock className="w-3.5 h-3.5 text-[#15803D]" /> Storage Encryption
                </span>
                <span className="font-medium text-[#166534]">
                  {metadata.is_encrypted ? metadata.encryption_algorithm : 'Standard'}
                </span>
              </div>

              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="inline-flex items-center gap-1.5 text-slate-500">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#15803D]" /> Access Level
                </span>
                <span className="font-medium capitalize text-slate-800">
                  {metadata.access_level}
                </span>
              </div>

              <div className="flex items-center justify-between py-1.5">
                <span className="inline-flex items-center gap-1.5 text-slate-500">
                  <Clock className="w-3.5 h-3.5 text-slate-400" /> Link Expires
                </span>
                <span className="font-medium text-slate-700">
                  {metadata.expires_at
                    ? new Date(metadata.expires_at).toLocaleString()
                    : 'Never'}
                </span>
              </div>
            </div>

            {metadata.file_hash && (
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider block">
                  SHA-256 Checksum
                </span>
                <span className="text-[11px] font-mono text-slate-600 break-all mt-0.5 block">
                  {metadata.file_hash}
                </span>
              </div>
            )}

            <Button
              variant="primary"
              size="lg"
              icon={Download}
              isLoading={downloading}
              onClick={handleDownload}
              className="w-full"
            >
              Decrypt &amp; Download File
            </Button>

            <button
              type="button"
              onClick={onBackToApp}
              className="w-full text-center text-xs text-slate-500 hover:text-[#15803D] font-medium transition-colors pt-1"
            >
              Sign in to TrustShare
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
