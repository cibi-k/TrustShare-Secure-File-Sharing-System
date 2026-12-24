import React, { useState, useEffect } from 'react';
import {
  Users,
  ShieldCheck,
  Database,
  Activity,
  Lock,
  RefreshCw,
  UserCheck,
  UserX,
  Cloud,
  Building2,
  Files,
  Mail,
  Ban,
} from 'lucide-react';
import api from '../../services/api';
import { Badge } from '../ui/ProgressBar';
import { Button } from '../ui/Button';

export const AdminGovernanceView = ({ currentUser, onToast }) => {
  const [adminTab, setAdminTab] = useState('accounts'); // 'accounts' | 'organizations' | 'oversight' | 'email-audit'
  const [users, setUsers] = useState([]);
  const [organizations, setOrganizations] = useState([]);
  const [oversight, setOversight] = useState(null);
  const [emailLogsData, setEmailLogsData] = useState(null);
  const [userSearch, setUserSearch] = useState('');
  const [auditLogs, setAuditLogs] = useState([]);
  const [health, setHealth] = useState(null);
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState(null);

  const quotaOptions = [
    { label: '256 MB', bytes: 256 * 1024 * 1024 },
    { label: '512 MB', bytes: 512 * 1024 * 1024 },
    { label: '1 GB', bytes: 1024 * 1024 * 1024 },
    { label: '2 GB', bytes: 2 * 1024 * 1024 * 1024 },
    { label: '5 GB', bytes: 5 * 1024 * 1024 * 1024 },
    { label: '10 GB', bytes: 10 * 1024 * 1024 * 1024 },
  ];

  const loadGovernanceData = async () => {
    setLoading(true);
    try {
      const [usersRes, orgsRes, oversightRes, emailRes, logsRes, healthRes] = await Promise.all([
        api.get('/auth/users'),
        api.get('/organizations/admin/all'),
        api.get('/files/admin/oversight', { params: { limit: 40 } }),
        api.get('/notifications/admin/email-logs', { params: { limit: 40 } }),
        api.get('/auth/audit-logs', {
          params: actionFilter ? { action: actionFilter, limit: 40 } : { limit: 40 },
        }),
        api.get('/health/databases'),
      ]);
      setUsers(usersRes.data || []);
      setOrganizations(orgsRes.data || []);
      setOversight(oversightRes.data || null);
      setEmailLogsData(emailRes.data || null);
      setAuditLogs(logsRes.data || []);
      setHealth(healthRes.data || null);
    } catch (err) {
      onToast?.(err.response?.data?.detail || 'Failed to load admin governance data.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGovernanceData();
  }, [actionFilter]);

  const handleToggleUserStatus = async (targetUser) => {
    setTogglingId(targetUser.id);
    try {
      const res = await api.patch(`/auth/users/${targetUser.id}/status`, {
        is_active: !targetUser.is_active,
      });
      setUsers((prev) => prev.map((u) => (u.id === targetUser.id ? res.data : u)));
      onToast?.(
        `${res.data.is_active ? 'Activated' : 'Deactivated'} ${res.data.email}`
      );
      loadGovernanceData();
    } catch (err) {
      onToast?.(err.response?.data?.detail || 'Failed to update user status.', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const handleUpdateUserGovernance = async (targetUser, patch) => {
    setTogglingId(targetUser.id);
    try {
      const res = await api.patch(`/auth/users/${targetUser.id}`, patch);
      setUsers((prev) => prev.map((u) => (u.id === targetUser.id ? res.data : u)));
      onToast?.(`Updated governance settings for ${res.data.email}`);
      loadGovernanceData();
    } catch (err) {
      onToast?.(err.response?.data?.detail || 'Failed to update user governance.', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const handleUpdateOrgGovernance = async (org, patch) => {
    setTogglingId(org.id);
    try {
      const res = await api.patch(`/organizations/admin/${org.id}`, patch);
      setOrganizations((prev) => prev.map((o) => (o.id === org.id ? res.data : o)));
      onToast?.(`Updated organization '${org.name}'`);
      loadGovernanceData();
    } catch (err) {
      onToast?.(err.response?.data?.detail || 'Failed to update organization.', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const handleAdminRevokeShare = async (shareId) => {
    setTogglingId(shareId);
    try {
      await api.delete(`/files/shares/${shareId}`);
      onToast?.('Share link revoked by Administrator');
      loadGovernanceData();
    } catch (err) {
      onToast?.(err.response?.data?.detail || 'Failed to revoke share link.', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const filteredUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.email.toLowerCase().includes(q) ||
      u.full_name.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q)
    );
  });

  const formatBytes = (bytes) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  const dbRel = health?.databases?.relational_postgresql;
  const dbMongo = health?.databases?.document_mongodb;
  const dbRedis = health?.databases?.cache_redis;
  const enc = health?.encryption;
  const storageInfo = health?.storage;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#166534]/12">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#15803D]">
            Account &amp; RBAC Administration
          </p>
          <h1 id="workspace-view-heading" tabIndex={-1} className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-[#101722] mt-0.5 focus:outline-none">
            User Governance &amp; System Posture
          </h1>
          <p className="text-sm text-[#344256] mt-1">
            Manage registered accounts, monitor database health, and inspect audit logs
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          icon={RefreshCw}
          onClick={loadGovernanceData}
          isLoading={loading}
        >
          Refresh
        </Button>
      </div>

      {/* Infrastructure & Encryption Status Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Encryption Engine</span>
            <Lock className="w-4 h-4 text-[#15803D]" />
          </div>
          <div className="text-sm font-semibold text-slate-900">
            {enc?.enabled ? enc.algorithm : 'Disabled'}
          </div>
          <p className="text-[11px] text-[#15803D] mt-1 font-medium">
            {enc?.key_ready ? '256-bit key loaded cleanly' : 'Key unavailable'}
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Relational DB</span>
            <Database className="w-4 h-4 text-[#15803D]" />
          </div>
          <div className="text-sm font-semibold text-slate-900 uppercase">
            {dbRel?.dialect || 'Checking...'}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            Status: <span className="font-semibold text-[#15803D]">{dbRel?.status || '—'}</span>
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">MongoDB Audit Store</span>
            <ShieldCheck className="w-4 h-4 text-slate-500" />
          </div>
          <div className="text-sm font-semibold text-slate-900 capitalize">
            {dbMongo?.status || 'Checking...'}
          </div>
          <p className="text-[11px] text-slate-400 mt-1 truncate">
            {dbMongo?.status === 'connected'
              ? `DB: ${dbMongo.database}`
              : 'Fallback to SQL AuditLog'}
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Redis Session Cache</span>
            <Activity className="w-4 h-4 text-slate-500" />
          </div>
          <div className="text-sm font-semibold text-slate-900 capitalize">
            {dbRedis?.status || 'Checking...'}
          </div>
          <p className="text-[11px] text-slate-400 mt-1 truncate">
            {dbRedis?.status === 'connected'
              ? 'Live session & rate-limit cache'
              : 'Fallback to DB/memory store'}
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Storage Engine</span>
            <Cloud className="w-4 h-4 text-[#15803D]" />
          </div>
          <div className="text-sm font-semibold text-slate-900">
            {storageInfo?.active_provider === 's3' ? 'AWS S3' : 'Local Vault'}
          </div>
          <p className="text-[11px] text-slate-400 mt-1 truncate">
            {storageInfo?.aws_s3?.status === 'connected'
              ? `S3 connected (${storageInfo.aws_s3.bucket})`
              : storageInfo?.aws_s3?.configured
                ? `S3 status: ${storageInfo.aws_s3.status}`
                : 'Local disk (S3 ready for keys)'}
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'accounts', label: `Accounts (${users.length})`, icon: Users },
          { id: 'organizations', label: `Organizations (${organizations.length})`, icon: Building2 },
          { id: 'oversight', label: `Files & Sharing (${oversight?.summary?.total_files || 0})`, icon: Files },
          { id: 'email-audit', label: 'Email Delivery & Audit', icon: Mail },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setAdminTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                adminTab === tab.id
                  ? 'bg-[#DCFCE7] text-[#166534] border-[#15803D]'
                  : 'bg-white text-[#344256] border-[#E5E7EB] hover:bg-[#F7F8FA]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Users Table */}
      {adminTab === 'accounts' && (
      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Users className="w-4 h-4 text-[#15803D]" />
            <span>Registered Accounts ({filteredUsers.length} / {users.length})</span>
          </h2>
          <input
            type="search"
            value={userSearch}
            onChange={(e) => setUserSearch(e.target.value)}
            placeholder="Search user name, email, role..."
            aria-label="Search registered users"
            className="text-xs border border-slate-200 rounded-xl px-3 py-1.5 bg-white text-slate-700 w-full sm:w-64 focus:outline-none focus:border-[#15803D]"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/50 text-xs font-medium text-slate-500">
                <th className="py-3 pl-5 pr-4">User</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4 hidden sm:table-cell">Storage &amp; Quota</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 pr-5 pl-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsers.map((u) => {
                const isSelf = u.id === currentUser?.id;
                const matchedQuota = quotaOptions.some((q) => q.bytes === u.storage_quota_bytes);
                return (
                  <tr key={u.id} className="hover:bg-[#F0FDF4]/40 transition-colors">
                    <td className="py-3 pl-5 pr-4">
                      <div className="text-xs font-semibold text-slate-900">{u.full_name}</div>
                      <div className="text-[11px] text-slate-500">{u.email}</div>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        aria-label={`Role for ${u.email}`}
                        disabled={isSelf || togglingId === u.id}
                        value={u.role}
                        onChange={(e) => handleUpdateUserGovernance(u, { role: e.target.value })}
                        className="text-xs border border-slate-200 rounded-lg px-2 py-1 bg-white text-slate-800 focus:outline-none focus:border-[#15803D] disabled:opacity-50"
                      >
                        <option value="User">User (Individual)</option>
                        <option value="Organization">Organization</option>
                        <option value="External">External</option>
                        <option value="Guest">Guest (Legacy Ext)</option>
                        <option value="Admin">Admin</option>
                      </select>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 hidden sm:table-cell">
                      <div className="flex items-center gap-2">
                        <span className="font-mono">{formatBytes(u.storage_used_bytes)} /</span>
                        <select
                          aria-label={`Quota for ${u.email}`}
                          disabled={togglingId === u.id}
                          value={u.storage_quota_bytes}
                          onChange={(e) =>
                            handleUpdateUserGovernance(u, {
                              storage_quota_bytes: Number(e.target.value),
                            })
                          }
                          className="text-xs border border-slate-200 rounded-lg px-2 py-1 bg-white text-slate-700 focus:outline-none focus:border-[#15803D] disabled:opacity-50"
                        >
                          {!matchedQuota && (
                            <option value={u.storage_quota_bytes}>
                              {formatBytes(u.storage_quota_bytes)}
                            </option>
                          )}
                          {quotaOptions.map((opt) => (
                            <option key={opt.bytes} value={opt.bytes}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant={u.is_active ? 'green' : 'rose'}>
                        {u.is_active ? 'Active' : 'Disabled'}
                      </Badge>
                    </td>
                    <td className="py-3 pr-5 pl-4 text-right">
                      <button
                        type="button"
                        disabled={isSelf || togglingId === u.id}
                        onClick={() => handleToggleUserStatus(u)}
                        title={isSelf ? 'Cannot deactivate current admin session' : u.is_active ? 'Deactivate user' : 'Activate user'}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 hover:bg-slate-50 text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      >
                        {u.is_active ? (
                          <>
                            <UserX className="w-3.5 h-3.5 text-rose-500" />
                            <span>Disable</span>
                          </>
                        ) : (
                          <>
                            <UserCheck className="w-3.5 h-3.5 text-[#15803D]" />
                            <span>Enable</span>
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* Organizations Management Tab */}
      {adminTab === 'organizations' && (
      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#15803D]" />
            <span>Registered Organizations ({organizations.length})</span>
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/50 text-xs font-medium text-slate-500">
                <th className="py-3 pl-5 pr-4">Organization</th>
                <th className="py-3 px-4">Owner</th>
                <th className="py-3 px-4">Members / Files</th>
                <th className="py-3 px-4">Storage &amp; Quota</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 pr-5 pl-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {organizations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                    No organizations registered yet.
                  </td>
                </tr>
              ) : (
                organizations.map((org) => (
                  <tr key={org.id} className="hover:bg-[#F0FDF4]/40 transition-colors">
                    <td className="py-3 pl-5 pr-4">
                      <div className="text-xs font-semibold text-slate-900">{org.name}</div>
                      <div className="text-[11px] text-slate-500">{org.business_email}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">
                      <div>{org.owner_name || '—'}</div>
                      <div className="text-[11px] text-slate-400">{org.owner_email || ''}</div>
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-700">
                      {org.member_count} members · {org.file_count} files · {org.active_shares_count} shares
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-600">
                      {formatBytes(org.storage_used_bytes)} / {formatBytes(org.storage_quota_bytes)}
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant={org.is_active ? 'green' : 'rose'}>
                        {org.is_active ? 'Active' : 'Suspended'}
                      </Badge>
                    </td>
                    <td className="py-3 pr-5 pl-4 text-right">
                      <button
                        type="button"
                        disabled={togglingId === org.id}
                        onClick={() => handleUpdateOrgGovernance(org, { is_active: !org.is_active })}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 hover:bg-slate-50 text-slate-700"
                      >
                        {org.is_active ? 'Suspend' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* Files & Sharing Oversight Tab */}
      {adminTab === 'oversight' && (
      <div className="space-y-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Files className="w-4 h-4 text-[#15803D]" />
              <span>Active &amp; Recent Share Invitations ({oversight?.shares?.length || 0})</span>
            </h2>
            <div className="text-xs text-slate-500 font-mono">
              {oversight?.summary?.active_shares || 0} active / {oversight?.summary?.revoked_shares || 0} revoked
            </div>
          </div>
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-100 text-slate-500">
                <tr>
                  <th className="py-2.5 pl-5 pr-3">File</th>
                  <th className="py-2.5 px-3">Owner</th>
                  <th className="py-2.5 px-3">Recipient &amp; Scope</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 pr-5 pl-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(oversight?.shares || []).map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pl-5 pr-3 font-medium text-slate-800">{s.file_name}</td>
                    <td className="py-2.5 px-3 text-slate-600">{s.owner_email}</td>
                    <td className="py-2.5 px-3 text-slate-600">
                      {s.shared_with_email || 'Public Token'} · <span className="uppercase">{s.share_scope}</span> ({s.access_level})
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge variant={s.is_revoked || s.is_expired ? 'rose' : 'green'}>
                        {s.is_revoked ? 'Revoked' : s.is_expired ? 'Expired' : s.invitation_status}
                      </Badge>
                    </td>
                    <td className="py-2.5 pr-5 pl-3 text-right">
                      {!s.is_revoked && (
                        <button
                          type="button"
                          disabled={togglingId === s.id}
                          onClick={() => handleAdminRevokeShare(s.id)}
                          className="text-rose-600 hover:bg-rose-50 px-2 py-1 rounded-lg font-medium inline-flex items-center gap-1"
                        >
                          <Ban className="w-3 h-3" /> Force Revoke
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      )}

      {/* Email Delivery & System Audit Trail */}
      {adminTab === 'email-audit' && (
      <div className="space-y-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#15803D]" />
              <span>Resend Transactional Email Delivery Status</span>
            </h2>
            <Badge variant={emailLogsData?.posture?.configured ? 'green' : 'amber'}>
              {emailLogsData?.posture?.status || 'UNKNOWN'}
            </Badge>
          </div>
          <p className="text-xs text-slate-600">{emailLogsData?.posture?.detail}</p>
          <div className="overflow-x-auto max-h-60 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-100 text-slate-500">
                <tr>
                  <th className="py-2 pl-3 pr-2">Type</th>
                  <th className="py-2 px-2">Recipient</th>
                  <th className="py-2 px-2">Status</th>
                  <th className="py-2 pr-3 pl-2 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(emailLogsData?.items || []).map((em) => (
                  <tr key={em.id}>
                    <td className="py-2 pl-3 pr-2 font-medium text-slate-800">{em.email_type}</td>
                    <td className="py-2 px-2 text-slate-600">{em.recipient_email}</td>
                    <td className="py-2 px-2">
                      <Badge variant={em.status === 'SENT' ? 'green' : em.status === 'FAILED' ? 'rose' : 'gray'}>
                        {em.status}
                      </Badge>
                    </td>
                    <td className="py-2 pr-3 pl-2 text-right text-slate-400">
                      {em.created_at ? new Date(em.created_at).toLocaleString() : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

      {/* Audit Logs */}
      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#15803D]" />
            <span>System Audit Trail ({auditLogs.length})</span>
          </h2>

          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            aria-label="Filter audit actions"
            className="text-xs border border-slate-200 rounded-xl px-3 py-1.5 bg-white text-slate-700 focus:outline-none focus:border-[#15803D]"
          >
            <option value="">All Actions</option>
            <option value="LOGIN_SUCCESS">LOGIN_SUCCESS</option>
            <option value="LOGIN_FAILED">LOGIN_FAILED</option>
            <option value="LOGOUT">LOGOUT</option>
            <option value="REGISTER">REGISTER</option>
            <option value="FILE_UPLOADED">FILE_UPLOADED</option>
            <option value="FILE_DOWNLOADED">FILE_DOWNLOADED</option>
            <option value="FILE_SHARED">FILE_SHARED</option>
            <option value="PERMISSION_UPDATED">PERMISSION_UPDATED</option>
            <option value="SHARE_REVOKED">SHARE_REVOKED</option>
            <option value="INTEGRITY_VERIFY">INTEGRITY_VERIFY</option>
            <option value="S3_PRESIGNED_URL">S3_PRESIGNED_URL</option>
            <option value="FILE_DELETED">FILE_DELETED</option>
            <option value="UNAUTHORIZED_ACCESS">UNAUTHORIZED_ACCESS</option>
          </select>
        </div>

        <div className="overflow-x-auto max-h-80 overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-100 text-slate-500">
              <tr>
                <th className="py-2.5 pl-5 pr-3">Action</th>
                <th className="py-2.5 px-3">User</th>
                <th className="py-2.5 px-3">Details</th>
                <th className="py-2.5 pr-5 pl-3 text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 pl-5 pr-3 whitespace-nowrap">
                    <Badge variant={log.action.includes('DELETE') || log.action.includes('REVOKE') ? 'rose' : 'green'}>
                      {log.action}
                    </Badge>
                  </td>
                  <td className="py-2.5 px-3 text-slate-700 font-medium whitespace-nowrap">
                    {log.user_email}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 max-w-sm truncate">
                    {log.details}
                  </td>
                  <td className="py-2.5 pr-5 pl-3 text-right text-slate-400 whitespace-nowrap">
                    {log.created_at ? new Date(log.created_at).toLocaleString() : 'Recent'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      </div>
      )}
    </div>
  );
};
