import React, { useState } from 'react';
import { Share2, Copy, Check, Shield, Clock } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import api from '../../services/api';

export const FileShareModal = ({ isOpen, onClose, file }) => {
  const [accessLevel, setAccessLevel] = useState('viewer');
  const [expiresInHours, setExpiresInHours] = useState(72);
  const [shareData, setShareData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const handleGenerateLink = async () => {
    if (!file) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.post(`/files/${file.id}/share`, {
        access_level: accessLevel,
        expires_in_hours: expiresInHours,
      });
      setShareData(res.data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to generate share link.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    if (shareData?.share_url) {
      navigator.clipboard.writeText(shareData.share_url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const resetState = () => {
    setShareData(null);
    setCopied(false);
    setError('');
    onClose();
  };

  const permissions = [
    { id: 'viewer', label: 'Viewer', desc: 'Can view and download' },
    { id: 'editor', label: 'Editor', desc: 'Collaborator access' },
  ];

  const expirations = [
    { hours: 24, label: '24 hours' },
    { hours: 72, label: '3 days' },
    { hours: 168, label: '7 days' },
    { hours: 720, label: '30 days' },
  ];

  return (
    <Modal isOpen={isOpen} onClose={resetState} title="Share File">
      <div className="space-y-5">
        <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
          <p className="text-[11px] font-medium text-slate-400">File</p>
          <p className="text-sm font-semibold text-slate-900 truncate mt-0.5">
            {file?.original_name}
          </p>
        </div>

        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-medium animate-fade-in">
            {error}
          </div>
        )}

        {!shareData ? (
          <div className="space-y-4">
            {/* Permissions */}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Permission
              </label>
              <div className="grid grid-cols-2 gap-2">
                {permissions.map((perm) => (
                  <button
                    key={perm.id}
                    type="button"
                    onClick={() => setAccessLevel(perm.id)}
                    className={`p-3 rounded-xl border text-left transition-all duration-150 ${
                      accessLevel === perm.id
                        ? 'bg-[#DCFCE7]/70 border-[#15803D] text-[#166534]'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-semibold">{perm.label}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{perm.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Expiry */}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Link expiry
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {expirations.map((exp) => (
                  <button
                    key={exp.hours}
                    type="button"
                    onClick={() => setExpiresInHours(exp.hours)}
                    className={`py-2 px-2.5 rounded-xl border text-xs font-medium transition-all duration-150 ${
                      expiresInHours === exp.hours
                        ? 'bg-[#DCFCE7] border-[#15803D] text-[#166534] font-semibold'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {exp.label}
                  </button>
                ))}
              </div>
            </div>

            <Button
              variant="primary"
              onClick={handleGenerateLink}
              isLoading={loading}
              className="w-full"
              icon={Share2}
            >
              Generate Share Link
            </Button>
          </div>
        ) : (
          <div className="space-y-4 animate-fade-in">
            <div className="p-3.5 bg-[#F0FDF4] border border-[#DCFCE7] rounded-xl">
              <p className="text-xs font-medium text-[#166534] mb-2">Share link ready</p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareData.share_url}
                  className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-700 font-mono select-all focus:outline-none focus:border-[#15803D]"
                />
                <Button
                  variant="subtle"
                  size="sm"
                  onClick={handleCopy}
                  icon={copied ? Check : Copy}
                >
                  {copied ? 'Copied' : 'Copy'}
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-[#15803D]" />
                {shareData.access_level} access
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                Expires{' '}
                {shareData.expires_at
                  ? new Date(shareData.expires_at).toLocaleDateString()
                  : 'Never'}
              </span>
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <Button variant="secondary" onClick={resetState}>
                Done
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
