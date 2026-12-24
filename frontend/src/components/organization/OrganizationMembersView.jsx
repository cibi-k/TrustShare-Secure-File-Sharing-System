import React, { useEffect, useState } from 'react';
import {
  Users,
  UserPlus,
  Mail,
  Shield,
  Clock,
  CheckCircle2,
  Trash2,
} from 'lucide-react';
import api from '../../services/api';
import { EditorialHeading } from '../ui/EditorialHeading';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { Badge } from '../ui/ProgressBar';
import { SkeletonCard } from '../ui/SkeletonCard';
import { SplitConfirmButton } from '../ui/SplitConfirmButton';

export const OrganizationMembersView = ({ user, onToast, headingId }) => {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('member');
  const [inviting, setInviting] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);

  const memberRole = user?.organization?.member_role || 'member';
  const canManage = memberRole === 'owner' || memberRole === 'manager';
  const isOwner = memberRole === 'owner';

  const loadMembers = async () => {
    setLoading(true);
    try {
      const res = await api.get('/organizations/members');
      setMembers(res.data || []);
    } catch (err) {
      onToast?.(err.response?.data?.detail || 'Failed to load organization members.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMembers();
  }, [user?.organization?.id]);

  const handleInvite = async (e) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setInviting(true);
    try {
      await api.post('/organizations/members/invite', {
        email: inviteEmail.trim(),
        member_role: inviteRole,
      });
      setInviteEmail('');
      onToast?.(`Invitation sent to ${inviteEmail.trim()} (${inviteRole})`);
      loadMembers();
    } catch (err) {
      onToast?.(err.response?.data?.detail || 'Failed to invite team member.', 'error');
    } finally {
      setInviting(false);
    }
  };

  const handleRoleChange = async (member, newRole) => {
    setUpdatingId(member.id);
    try {
      const res = await api.patch(`/organizations/members/${member.id}`, {
        member_role: newRole,
      });
      setMembers((prev) => prev.map((m) => (m.id === member.id ? res.data : m)));
      onToast?.(`Updated ${member.invited_email} access level to ${newRole}`);
    } catch (err) {
      onToast?.(err.response?.data?.detail || 'Failed to update member access level.', 'error');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleRemoveMember = async (member) => {
    try {
      await api.delete(`/organizations/members/${member.id}`);
      setMembers((prev) => prev.filter((m) => m.id !== member.id));
      onToast?.(`Removed ${member.invited_email} from workspace`);
    } catch (err) {
      onToast?.(err.response?.data?.detail || 'Failed to remove member.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <EditorialHeading
        headingId={headingId}
        kicker={`${user?.organization?.name || 'Organization'} · Team Directory`}
        title="Organization Members & Access"
        subtitle="Invite company teammates, assign workspace access levels (Manager, Member, Viewer), and revoke access when roles change."
      />

      {canManage && (
        <form
          onSubmit={handleInvite}
          className="glass-panel rounded-2xl p-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
        >
          <div className="md:col-span-6">
            <Input
              label="Invite colleague by email"
              type="email"
              name="orgInviteEmail"
              icon={Mail}
              placeholder="teammate@company.com"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              required
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-semibold text-[#172235] mb-1.5">
              Access level
            </label>
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
              aria-label="Member access level"
              className="w-full px-3 py-2.5 text-sm bg-white border border-[#E5E7EB] rounded-xl text-[#101722] focus:outline-none focus:border-[#15803D]"
            >
              {isOwner && <option value="manager">Manager</option>}
              <option value="member">Member (Read/Write)</option>
              <option value="viewer">Viewer (Read-Only)</option>
            </select>
          </div>
          <div className="md:col-span-3">
            <Button
              type="submit"
              variant="primary"
              size="md"
              icon={UserPlus}
              isLoading={inviting}
              className="w-full"
            >
              Send Invite
            </Button>
          </div>
        </form>
      )}

      {loading ? (
        <SkeletonCard rows={4} label="Loading organization members..." />
      ) : (
        <div className="glass-panel rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#166534]/12 flex items-center justify-between bg-[#DCFCE7]/20">
            <h2 className="text-sm font-semibold text-[#101722] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
              <span>Workspace Collaborators ({members.length})</span>
            </h2>
            <Badge variant="green">{memberRole.toUpperCase()} ACCESS</Badge>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#166534]/10 text-[11px] font-semibold uppercase tracking-wider text-[#344256] bg-[#F7F8FA]">
                  <th className="py-3 pl-5 pr-4">Member</th>
                  <th className="py-3 px-4">Access Level</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 hidden sm:table-cell">Joined / Expires</th>
                  <th className="py-3 pr-5 pl-4 text-right">Governance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]/70">
                {members.map((m) => {
                  const rowIsOwner = m.member_role === 'owner';
                  const allowEditRow =
                    canManage &&
                    !rowIsOwner &&
                    (isOwner || m.member_role !== 'manager');

                  return (
                    <tr key={m.id} className="hover:bg-[#DCFCE7]/25 transition-colors">
                      <td className="py-3.5 pl-5 pr-4">
                        <div className="text-xs font-semibold text-[#101722]">
                          {m.full_name || m.invited_email}
                        </div>
                        <div className="text-[11px] text-[#344256]">{m.invited_email}</div>
                      </td>

                      <td className="py-3.5 px-4">
                        {allowEditRow ? (
                          <select
                            aria-label={`Role for ${m.invited_email}`}
                            disabled={updatingId === m.id}
                            value={m.member_role}
                            onChange={(e) => handleRoleChange(m, e.target.value)}
                            className="text-xs border border-[#E5E7EB] rounded-lg px-2.5 py-1 bg-white text-[#101722] focus:outline-none focus:border-[#15803D]"
                          >
                            {isOwner && <option value="manager">manager</option>}
                            <option value="member">member</option>
                            <option value="viewer">viewer</option>
                          </select>
                        ) : (
                          <Badge variant={rowIsOwner ? 'green' : 'gray'}>
                            <Shield className="w-3 h-3 mr-1 inline" aria-hidden="true" />
                            {m.member_role}
                          </Badge>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <Badge variant={m.status === 'active' ? 'green' : 'amber'}>
                          {m.status === 'active' ? (
                            <span className="inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" /> Pending Invite
                            </span>
                          )}
                        </Badge>
                      </td>

                      <td className="py-3.5 px-4 text-xs text-[#344256] hidden sm:table-cell font-mono">
                        {m.joined_at
                          ? new Date(m.joined_at).toLocaleDateString()
                          : m.expires_at
                            ? `Exp ${new Date(m.expires_at).toLocaleDateString()}`
                            : '—'}
                      </td>

                      <td className="py-3.5 pr-5 pl-4 text-right">
                        {allowEditRow ? (
                          <SplitConfirmButton
                            label="Remove"
                            confirmLabel="Confirm remove"
                            icon={Trash2}
                            onConfirm={() => handleRemoveMember(m)}
                          />
                        ) : (
                          <span className="text-[11px] text-[#344256]/60">
                            {rowIsOwner ? 'Workspace Owner' : 'Protected'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
