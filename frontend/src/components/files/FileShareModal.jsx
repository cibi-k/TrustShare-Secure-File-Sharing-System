import React, { useState } from 'react';
import { Share2, Copy, Check, Shield, Clock, ExternalLink } from 'lucide-react';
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

  return (
    <Modal isOpen={isOpen} onClose={resetState} title="Share File Securely">
      <div className="space-y-4">
        <div>
          <p className="text-xs text-slate-500 font-medium">Target Asset</p>
          <p className="text-sm font-semibold text-slate-800 truncate">{file?.original_name}</p>
        </div>

        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-medium">
            {error}
          </div>
        )}

        {!shareData ? (
          <div className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Permission Level
              </label>
              <select
                value={accessLevel}
                onChange={(e) => setAccessLevel(e.target.value)}
                className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:border-[#15803D]"
              >
                <option value="viewer">Viewer (Read and Download Only)</option>
                <option value="editor">Editor (Collaborative Permission)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Link Expiration
              </label>
              <select
                value={expiresInHours}
                onChange={(e) => setExpiresInHours(Number(e.target.value))}
                className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:border-[#15803D]"
              >
                <option value={24}>24 Hours</option>
                <option value={72}>3 Days (Recommended)</option>
                <option value={168}>7 Days</option>
                <option value={720}>30 Days</option>
              </select>
            </div>

            <div className="pt-2">
              <Button
                variant="primary"
                onClick={handleGenerateLink}
                isLoading={loading}
                className="w-full"
                icon={Share2}
              >
                Generate Expiring Link
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3 pt-1">
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl">
              <p className="text-xs font-medium text-emerald-800 mb-1.5">Public Shareable Link:</p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareData.share_url}
                  className="w-full text-xs bg-white border border-emerald-300 rounded-lg px-3 py-2 text-slate-700 font-mono select-all focus:outline-none"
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

            <div className="text-[11px] text-slate-500 space-y-1">
              <p className="flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-[#15803D]" />
                <span>Access: {shareData.access_level.toUpperCase()}</span>
              </p>
              <p className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  Expires:{' '}
                  {shareData.expires_at ? new Date(shareData.expires_at).toLocaleString() : 'Never'}
                </span>
              </p>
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
