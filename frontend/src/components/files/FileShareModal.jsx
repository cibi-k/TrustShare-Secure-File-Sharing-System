import React, { useState, useEffect } from 'react';
import { Share2, Copy, Check, Shield, Clock, Mail, Ban, ExternalLink } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import api from '../../services/api';

export const FileShareModal = ({ isOpen, onClose, file, isOrganization = false }) => {
  const [accessLevel, setAccessLevel] = useState('viewer');
  const [shareScope, setShareScope] = useState(isOrganization ? 'internal' : 'external');
  const [expiresInHours, setExpiresInHours] = useState(72);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [orgTeams, setOrgTeams] = useState([]);
  const [shareData, setShareData] = useState(null);
  const [existingShares, setExistingShares] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingShares, setLoadingShares] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const fetchShares = async () => {
    if (!file) return;
    setLoadingShares(true);
    try {
      const res = await api.get(`/files/${file.id}/shares`);
      setExistingShares(res.data);
    } catch {
      setExistingShares([]);
    } finally {
      setLoadingShares(false);
    }
  };

  useEffect(() => {
    if (isOpen && file) {
      const orgContext = Boolean(file.organization_id || isOrganization);
      setShareScope(orgContext ? 'internal' : 'external');
      setSelectedTeamId('');
      fetchShares();
      if (orgContext) {
        api
          .get('/organizations/teams')
          .then((res) => setOrgTeams(res.data || []))
          .catch(() => setOrgTeams([]));
      } else {
        setOrgTeams([]);
      }
    }
  }, [isOpen, file, isOrganization]);

  const handleGenerateLink = async () => {
    if (!file) return;
    setLoading(true);
    setError('');
    try {
      const payload = {
        access_level: accessLevel,
        expires_in_hours: expiresInHours,
      };
      if (file.organization_id || isOrganization) {
        payload.share_scope = shareScope;
        if (shareScope === 'internal' && selectedTeamId) {
          payload.team_id = selectedTeamId;
        }
      }
      if (recipientEmail.trim() && !(shareScope === 'internal' && selectedTeamId)) {
        payload.shared_with_email = recipientEmail.trim();
      }
      const res = await api.post(`/files/${file.id}/share`, payload);
      setShareData(res.data);
      setRecipientEmail('');
      setSelectedTeamId('');
      fetchShares();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to generate share link.');
    } finally {
      setLoading(false);
    }
  };

  const handleRevokeShare = async (permissionId) => {
    try {
      await api.delete(`/files/shares/${permissionId}`);
      fetchShares();
      if (shareData?.permission_id === permissionId) {
        setShareData(null);
      }
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to revoke share link.');
    }
  };

  const getWebShareUrl = (token) => `${window.location.origin}/?share=${token}`;

  const handleCopy = (token) => {
    const url = getWebShareUrl(token);
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const resetState = () => {
    setShareData(null);
    setRecipientEmail('');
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

  const activeShares = existingShares.filter((s) => !s.is_revoked);

  return (
    <Modal isOpen={isOpen} onClose={resetState} title="Share File">
      <div className="space-y-4">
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
            {(file?.organization_id || isOrganization) && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Sharing Scope
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'internal', label: 'Internal Team', desc: 'Share with org colleagues' },
                    { id: 'external', label: 'External Invitation', desc: 'Email external partner' },
                  ].map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => setShareScope(sc.id)}
                      className={`p-2.5 rounded-xl border text-left transition-all ${
                        shareScope === sc.id
                          ? 'bg-[#B9FF66]/70 border-[#191A23] text-[#191A23]'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs font-semibold">{sc.label}</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">{sc.desc}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(file?.organization_id || isOrganization) && shareScope === 'internal' && orgTeams.length > 0 && (
              <div>
                <label
                  htmlFor="file-share-team-select"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Target Organization Team (optional)
                </label>
                <select
                  id="file-share-team-select"
                  value={selectedTeamId}
                  onChange={(e) => setSelectedTeamId(e.target.value)}
                  className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2.5 bg-white text-slate-800 focus:outline-none focus:border-[#191A23]"
                >
                  <option value="">Share by email or internal link instead</option>
                  {orgTeams.map((t) => (
                    <option key={t.id} value={t.id}>
                      Team: {t.name} ({t.member_count} member{t.member_count === 1 ? '' : 's'})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {!(file?.organization_id || isOrganization ? shareScope === 'internal' && selectedTeamId : false) && (
              <Input
                label={
                  (file?.organization_id || isOrganization) && shareScope === 'internal'
                    ? 'Teammate email (optional for org link)'
                    : 'Recipient email (optional — sends invitation)'
                }
                type="email"
                name="recipientEmail"
                icon={Mail}
                placeholder={shareScope === 'external' ? 'partner@external.com' : 'teammate@company.com'}
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
              />
            )}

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
                        ? 'bg-[#B9FF66]/70 border-[#191A23] text-[#191A23]'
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
                        ? 'bg-[#B9FF66] border-[#191A23] text-[#191A23] font-semibold'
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
            <div className="p-3.5 bg-[#F3F3F3] border border-[#B9FF66] rounded-xl">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-medium text-[#191A23]">Share link ready</p>
                <a
                  href={getWebShareUrl(shareData.share_token)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] text-[#191A23] hover:underline inline-flex items-center gap-1 font-medium"
                >
                  Open <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={getWebShareUrl(shareData.share_token)}
                  className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-700 font-mono select-all focus:outline-none focus:border-[#191A23]"
                />
                <Button
                  variant="subtle"
                  size="sm"
                  onClick={() => handleCopy(shareData.share_token)}
                  icon={copied ? Check : Copy}
                >
                  {copied ? 'Copied' : 'Copy'}
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-[#191A23]" />
                {shareData.access_level} access
                {shareData.shared_with_email ? ` (${shareData.shared_with_email})` : ''}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                Expires{' '}
                {shareData.expires_at
                  ? new Date(shareData.expires_at).toLocaleDateString()
                  : 'Never'}
              </span>
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button variant="ghost" size="sm" onClick={() => setShareData(null)}>
                Create another
              </Button>
              <Button variant="secondary" size="sm" onClick={resetState}>
                Done
              </Button>
            </div>
          </div>
        )}

        {/* Active Share Links List with Revoke */}
        {activeShares.length > 0 && (
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <p className="text-xs font-medium text-slate-500">
              Active Share Links ({activeShares.length})
            </p>
            <div className="space-y-1.5 max-h-32 overflow-y-auto">
              {activeShares.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 text-xs"
                >
                  <div className="min-w-0 flex-1 flex items-center gap-1.5 overflow-hidden">
                    <span className="font-medium text-slate-700 capitalize shrink-0">
                      {s.access_level}
                    </span>
                    <span className="text-slate-400 shrink-0">·</span>
                    <span className="text-slate-500 truncate">
                      {s.team_id
                        ? `Team: ${orgTeams.find((t) => t.id === s.team_id)?.name || 'Org Team'}`
                        : s.shared_with_email || `Token ${s.share_token.slice(0, 8)}...`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRevokeShare(s.id)}
                    className="text-rose-600 hover:bg-rose-50 px-2 py-1 rounded-lg font-medium inline-flex items-center gap-1 transition-colors shrink-0"
                  >
                    <Ban className="w-3 h-3" /> Revoke
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
