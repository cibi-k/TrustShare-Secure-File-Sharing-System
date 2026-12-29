import React, { useState, useEffect } from 'react';
import { FolderLock, Users2, UserCheck, Ban, ShieldCheck } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Badge } from '../ui/ProgressBar';
import api from '../../services/api';

export const FolderShareModal = ({ isOpen, onClose, folder, onToast }) => {
  const [targetType, setTargetType] = useState('team'); // 'team' | 'member'
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [accessLevel, setAccessLevel] = useState('viewer');
  const [teams, setTeams] = useState([]);
  const [members, setMembers] = useState([]);
  const [shares, setShares] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const loadFolderShareContext = async () => {
    if (!folder) return;
    setLoading(true);
    setError('');
    try {
      const [sharesRes, teamsRes, orgRes] = await Promise.all([
        api.get(`/folders/${folder.id}/shares`),
        api.get('/organizations/teams'),
        api.get('/organizations/me'),
      ]);
      setShares(sharesRes.data || []);
      const teamList = teamsRes.data || [];
      setTeams(teamList);
      if (!selectedTeamId && teamList.length > 0) {
        setSelectedTeamId(teamList[0].id);
      }
      const memberList = (orgRes.data?.members || []).filter(
        (m) => m.status === 'active' && m.user_id
      );
      setMembers(memberList);
      if (!selectedUserId && memberList.length > 0) {
        setSelectedUserId(memberList[0].user_id);
      }
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to load folder sharing permissions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && folder) {
      loadFolderShareContext();
    }
  }, [isOpen, folder?.id]);

  const handleShareFolder = async (e) => {
    e.preventDefault();
    if (!folder) return;
    setError('');
    const payload = { access_level: accessLevel };
    if (targetType === 'team') {
      if (!selectedTeamId) {
        setError('Please select a team to share this folder with.');
        return;
      }
      payload.team_id = selectedTeamId;
    } else {
      if (!selectedUserId) {
        setError('Please select an organization member.');
        return;
      }
      payload.shared_with_user_id = selectedUserId;
    }

    setSubmitting(true);
    try {
      await api.post(`/folders/${folder.id}/share`, payload);
      onToast?.(`Folder "${folder.name}" shared cleanly`);
      await loadFolderShareContext();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to share folder.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevokeShare = async (shareId) => {
    try {
      await api.delete(`/folders/shares/${shareId}`);
      onToast?.('Folder share revoked');
      await loadFolderShareContext();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to revoke folder share.');
    }
  };

  if (!folder) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Share Folder: "${folder.name}"`}>
      <div className="space-y-4">
        <div className="p-3.5 rounded-xl bg-[#F8FAF8] border border-[#191A23]/15 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#B9FF66] text-[#191A23] flex items-center justify-center shrink-0">
            <FolderLock className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#101722] truncate">{folder.name}</p>
            <p className="text-[11px] text-[#344256]">
              Grant viewer or editor permissions to organization teams or workspace members.
            </p>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleShareFolder} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-[#101722] mb-1.5">
              Share With
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTargetType('team')}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  targetType === 'team'
                    ? 'bg-[#B9FF66]/65 border-[#191A23] text-[#191A23]'
                    : 'bg-white border-[#E5E7EB] text-[#344256]'
                }`}
              >
                <div className="text-xs font-semibold inline-flex items-center gap-1.5">
                  <Users2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Team
                </div>
              </button>
              <button
                type="button"
                onClick={() => setTargetType('member')}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  targetType === 'member'
                    ? 'bg-[#B9FF66]/65 border-[#191A23] text-[#191A23]'
                    : 'bg-white border-[#E5E7EB] text-[#344256]'
                }`}
              >
                <div className="text-xs font-semibold inline-flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  Org Member
                </div>
              </button>
            </div>
          </div>

          {targetType === 'team' ? (
            <div>
              <label
                htmlFor="folder-share-team-select"
                className="block text-xs font-medium text-[#101722] mb-1.5"
              >
                Select Team
              </label>
              <select
                id="folder-share-team-select"
                value={selectedTeamId}
                onChange={(e) => setSelectedTeamId(e.target.value)}
                className="w-full text-xs border border-[#E5E7EB] rounded-xl px-3 py-2.5 bg-white text-[#101722] focus:outline-none focus:border-[#191A23]"
              >
                {teams.length === 0 ? (
                  <option value="">No active teams available</option>
                ) : (
                  teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.member_count} member{t.member_count === 1 ? '' : 's'})
                    </option>
                  ))
                )}
              </select>
            </div>
          ) : (
            <div>
              <label
                htmlFor="folder-share-member-select"
                className="block text-xs font-medium text-[#101722] mb-1.5"
              >
                Select Active Member
              </label>
              <select
                id="folder-share-member-select"
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="w-full text-xs border border-[#E5E7EB] rounded-xl px-3 py-2.5 bg-white text-[#101722] focus:outline-none focus:border-[#191A23]"
              >
                {members.length === 0 ? (
                  <option value="">No active members available</option>
                ) : (
                  members.map((m) => (
                    <option key={m.user_id} value={m.user_id}>
                      {m.full_name || m.invited_email} ({m.invited_email})
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#101722] mb-1.5">
              Access Permission
            </label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'viewer', label: 'Viewer', desc: 'Read & download files' },
                { id: 'editor', label: 'Editor', desc: 'Upload & manage folder' },
              ].map((perm) => (
                <button
                  key={perm.id}
                  type="button"
                  onClick={() => setAccessLevel(perm.id)}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    accessLevel === perm.id
                      ? 'bg-[#B9FF66]/65 border-[#191A23] text-[#191A23]'
                      : 'bg-white border-[#E5E7EB] text-[#344256]'
                  }`}
                >
                  <div className="text-xs font-semibold">{perm.label}</div>
                  <div className="text-[10.5px] opacity-80">{perm.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <Button
            type="submit"
            variant="primary"
            icon={ShieldCheck}
            isLoading={submitting}
            disabled={loading}
            className="w-full"
          >
            Grant Folder Access
          </Button>
        </form>

        {/* Active Folder Shares */}
        <div className="pt-3 border-t border-[#E5E7EB] space-y-2">
          <p className="text-xs font-semibold text-[#344256]">
            Active Folder Shares ({shares.filter((s) => !s.is_revoked).length})
          </p>
          {loading ? (
            <p className="text-xs text-[#344256]">Loading permissions...</p>
          ) : shares.filter((s) => !s.is_revoked).length === 0 ? (
            <p className="text-xs text-[#344256]/80">This folder has no explicit team/member shares yet.</p>
          ) : (
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {shares
                .filter((s) => !s.is_revoked)
                .map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F8FAF8] border border-[#E5E7EB] text-xs"
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <Badge variant="green">{s.access_level}</Badge>
                      <span className="font-medium text-[#101722] truncate">
                        {s.team_name ? `Team: ${s.team_name}` : s.shared_with_email || 'Member'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRevokeShare(s.id)}
                      className="text-rose-600 hover:bg-rose-50 px-2 py-1 rounded-lg font-medium inline-flex items-center gap-1 shrink-0"
                    >
                      <Ban className="w-3 h-3" aria-hidden="true" />
                      Revoke
                    </button>
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
