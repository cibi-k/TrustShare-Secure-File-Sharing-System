import React, { useState, useEffect } from 'react';
import {
  Users2,
  FolderPlus,
  UserPlus,
  Trash2,
  Shield,
  FolderGit2,
} from 'lucide-react';
import api from '../../services/api';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Badge } from '../ui/ProgressBar';
import { SplitConfirmButton } from '../ui/SplitConfirmButton';

export const TeamsPanel = ({ user, onToast }) => {
  const [teams, setTeams] = useState([]);
  const [activeMembers, setActiveMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [teamName, setTeamName] = useState('');
  const [teamDescription, setTeamDescription] = useState('');
  const [creating, setCreating] = useState(false);
  const [assigningTeamId, setAssigningTeamId] = useState('');
  const [selectedUserIdByTeam, setSelectedUserIdByTeam] = useState({});
  const [selectedRoleByTeam, setSelectedRoleByTeam] = useState({});
  const [busyId, setBusyId] = useState('');

  const memberRole = user?.organization?.member_role || 'viewer';
  const canManage = memberRole === 'owner' || memberRole === 'manager';

  const fetchTeamsAndMembers = async () => {
    setLoading(true);
    try {
      const [teamsRes, orgRes] = await Promise.all([
        api.get('/organizations/teams'),
        api.get('/organizations/me'),
      ]);
      setTeams(teamsRes.data || []);
      const membersList = (orgRes.data?.members || []).filter(
        (m) => m.status === 'active' && m.user_id
      );
      setActiveMembers(membersList);
    } catch {
      setTeams([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTeamsAndMembers();
  }, [user?.organization?.id]);

  const handleCreateTeam = async (e) => {
    e.preventDefault();
    if (!teamName.trim()) return;
    setCreating(true);
    try {
      await api.post('/organizations/teams', {
        name: teamName.trim(),
        description: teamDescription.trim() || null,
      });
      setTeamName('');
      setTeamDescription('');
      onToast?.('Team created cleanly');
      await fetchTeamsAndMembers();
    } catch (err) {
      onToast?.(err.response?.data?.detail || 'Failed to create team.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleAssignMember = async (teamId) => {
    const uid = selectedUserIdByTeam[teamId];
    if (!uid) return;
    const roleVal = selectedRoleByTeam[teamId] || 'member';
    setAssigningTeamId(teamId);
    try {
      await api.post(`/organizations/teams/${teamId}/members`, {
        user_id: uid,
        team_role: roleVal,
      });
      setSelectedUserIdByTeam((prev) => ({ ...prev, [teamId]: '' }));
      onToast?.('Team member assigned');
      await fetchTeamsAndMembers();
    } catch (err) {
      onToast?.(err.response?.data?.detail || 'Failed to assign member.', 'error');
    } finally {
      setAssigningTeamId('');
    }
  };

  const handleTeamRoleUpdate = async (teamId, tmId, nextRole) => {
    setBusyId(tmId);
    try {
      await api.patch(`/organizations/teams/${teamId}/members/${tmId}`, {
        team_role: nextRole,
      });
      onToast?.('Team role updated');
      await fetchTeamsAndMembers();
    } catch (err) {
      onToast?.(err.response?.data?.detail || 'Failed to update team role.', 'error');
    } finally {
      setBusyId('');
    }
  };

  const handleRemoveTeamMember = async (teamId, tmId) => {
    setBusyId(tmId);
    try {
      await api.delete(`/organizations/teams/${teamId}/members/${tmId}`);
      onToast?.('Member removed from team');
      await fetchTeamsAndMembers();
    } catch (err) {
      onToast?.(err.response?.data?.detail || 'Failed to remove team member.', 'error');
    } finally {
      setBusyId('');
    }
  };

  const handleDeleteTeam = async (team) => {
    setBusyId(team.id);
    try {
      await api.delete(`/organizations/teams/${team.id}`);
      onToast?.(`Team "${team.name}" deleted`);
      await fetchTeamsAndMembers();
    } catch (err) {
      onToast?.(err.response?.data?.detail || 'Failed to delete team.', 'error');
    } finally {
      setBusyId('');
    }
  };

  return (
    <section aria-labelledby="org-teams-heading" className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#191A23]">
            Team Collaboration
          </span>
          <h2 id="org-teams-heading" className="font-serif text-xl font-semibold text-[#101722]">
            Organization Teams &amp; Permissions
          </h2>
          <p className="text-xs text-[#344256] mt-0.5">
            Group active workspace members into teams to streamline folder and file access.
          </p>
        </div>
        <Badge variant="green">
          {teams.length} team{teams.length === 1 ? '' : 's'}
        </Badge>
      </div>

      {canManage && (
        <form
          onSubmit={handleCreateTeam}
          className="glass-panel rounded-2xl p-4 sm:p-5 border border-[#191A23]/12 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
        >
          <div className="md:col-span-4">
            <Input
              label="New Team Name"
              type="text"
              placeholder="e.g. Security Engineering"
              icon={Users2}
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              required
            />
          </div>
          <div className="md:col-span-5">
            <Input
              label="Team Description (optional)"
              type="text"
              placeholder="Scope or department focus"
              value={teamDescription}
              onChange={(e) => setTeamDescription(e.target.value)}
            />
          </div>
          <div className="md:col-span-3">
            <Button
              type="submit"
              variant="primary"
              icon={FolderPlus}
              isLoading={creating}
              className="w-full"
            >
              Create Team
            </Button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="glass-panel rounded-2xl p-6 text-xs text-[#344256]">
          Loading organization teams...
        </div>
      ) : teams.length === 0 ? (
        <div className="glass-panel rounded-2xl p-8 text-center border border-[#191A23]/12">
          <Users2 className="w-8 h-8 text-[#191A23] mx-auto mb-2" aria-hidden="true" />
          <p className="text-sm font-semibold text-[#101722]">No teams configured yet</p>
          <p className="text-xs text-[#344256] mt-1">
            Create your first team above to organize collaborators and share folders cleanly.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {teams.map((team) => {
            const existingIds = new Set((team.members || []).map((tm) => tm.user_id));
            const availableToAdd = activeMembers.filter((m) => !existingIds.has(m.user_id));

            return (
              <div
                key={team.id}
                className="glass-panel rounded-2xl p-5 border border-[#191A23]/12 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-[#101722] flex items-center gap-2">
                        <span className="w-7 h-7 rounded-lg bg-[#B9FF66] text-[#191A23] inline-flex items-center justify-center">
                          <Users2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </span>
                        {team.name}
                      </h3>
                      {team.description && (
                        <p className="text-xs text-[#344256] mt-1">{team.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Badge variant="gray">
                        <FolderGit2 className="w-3 h-3 mr-1 inline" aria-hidden="true" />
                        {team.shared_folders_count || 0} shared folders
                      </Badge>
                    </div>
                  </div>

                  {/* Team Member List */}
                  <div className="divide-y divide-[#E5E7EB]/70 rounded-xl border border-[#E5E7EB] bg-white/80">
                    {(team.members || []).length === 0 ? (
                      <p className="p-3 text-xs text-[#344256]">No members assigned yet.</p>
                    ) : (
                      team.members.map((tm) => (
                        <div
                          key={tm.id}
                          className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-[#101722] truncate">{tm.full_name}</p>
                            <p className="text-[11px] text-[#344256] truncate">{tm.email}</p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {canManage ? (
                              <>
                                <select
                                  aria-label={`Team role for ${tm.email}`}
                                  disabled={busyId === tm.id}
                                  value={tm.team_role}
                                  onChange={(e) =>
                                    handleTeamRoleUpdate(team.id, tm.id, e.target.value)
                                  }
                                  className="text-[11px] border border-[#E5E7EB] rounded-lg px-2 py-1 bg-white text-[#101722] focus:outline-none focus:border-[#191A23]"
                                >
                                  <option value="admin">Team Admin</option>
                                  <option value="member">Member</option>
                                  <option value="viewer">Viewer</option>
                                </select>
                                <button
                                  type="button"
                                  disabled={busyId === tm.id}
                                  onClick={() => handleRemoveTeamMember(team.id, tm.id)}
                                  aria-label={`Remove ${tm.email} from ${team.name}`}
                                  className="p-1 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                  title="Remove from team"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </>
                            ) : (
                              <Badge variant={tm.team_role === 'admin' ? 'green' : 'gray'}>
                                <Shield className="w-3 h-3 mr-1 inline" aria-hidden="true" />
                                {tm.team_role}
                              </Badge>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {canManage && (
                  <div className="pt-3 border-t border-[#191A23]/10 space-y-2.5">
                    {availableToAdd.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label={`Select member to add to ${team.name}`}
                          value={selectedUserIdByTeam[team.id] || ''}
                          onChange={(e) =>
                            setSelectedUserIdByTeam((prev) => ({
                              ...prev,
                              [team.id]: e.target.value,
                            }))
                          }
                          className="flex-1 min-w-[150px] text-xs border border-[#E5E7EB] rounded-xl px-2.5 py-2 bg-white text-[#101722] focus:outline-none focus:border-[#191A23]"
                        >
                          <option value="">Select active member...</option>
                          {availableToAdd.map((m) => (
                            <option key={m.user_id} value={m.user_id}>
                              {m.full_name || m.invited_email} ({m.invited_email})
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label={`Assigned role for ${team.name}`}
                          value={selectedRoleByTeam[team.id] || 'member'}
                          onChange={(e) =>
                            setSelectedRoleByTeam((prev) => ({
                              ...prev,
                              [team.id]: e.target.value,
                            }))
                          }
                          className="text-xs border border-[#E5E7EB] rounded-xl px-2.5 py-2 bg-white text-[#101722] focus:outline-none focus:border-[#191A23]"
                        >
                          <option value="admin">Team Admin</option>
                          <option value="member">Member</option>
                          <option value="viewer">Viewer</option>
                        </select>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          icon={UserPlus}
                          disabled={!selectedUserIdByTeam[team.id]}
                          isLoading={assigningTeamId === team.id}
                          onClick={() => handleAssignMember(team.id)}
                        >
                          Add
                        </Button>
                      </div>
                    )}

                    <div className="flex justify-end">
                      <SplitConfirmButton
                        label="Delete Team"
                        confirmLabel="Confirm delete"
                        icon={Trash2}
                        onConfirm={() => handleDeleteTeam(team)}
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
