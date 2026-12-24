import React, { useEffect, useState } from 'react';
import { Copy, Check, Link2, RefreshCw, ShieldOff, Clock, Globe, Mail } from 'lucide-react';
import api from '../../services/api';
import { EditorialHeading } from '../ui/EditorialHeading';
import { Button } from '../ui/Button';
import { Badge } from '../ui/ProgressBar';
import { SkeletonCard } from '../ui/SkeletonCard';

export const SharedByMeView = ({
  onToast,
  onOpenDetails,
  isReadOnly = false,
  workspaceMode = 'personal',
  organizationId = null,
  headingId,
}) => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [onlyActive, setOnlyActive] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const loadShares = async () => {
    setLoading(true);
    try {
      const res = await api.get('/files/shared-by-me', {
        params: {
          include_inactive: !onlyActive,
          workspace: workspaceMode,
          organization_id: workspaceMode === 'organization' ? organizationId || undefined : undefined,
        },
      });
      setItems(res.data || []);
    } catch (err) {
      onToast?.(err.response?.data?.detail || 'Failed to load outbound shares.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadShares();
  }, [onlyActive, workspaceMode, organizationId]);

  const copyShareUrl = (item) => {
    const publicUrl = `${window.location.origin}/?share=${item.share_token}`;
    navigator.clipboard.writeText(publicUrl);
    setCopiedId(item.permission_id);
    onToast?.('Share link copied to clipboard');
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handlePermissionChange = async (item, newLevel) => {
    if (isReadOnly || item.is_revoked) return;
    setBusyId(item.permission_id);
    try {
      await api.patch(`/files/${item.file.id}/shares/${item.permission_id}`, {
        access_level: newLevel,
      });
      setItems((prev) =>
        prev.map((row) =>
          row.permission_id === item.permission_id ? { ...row, access_level: newLevel } : row
        )
      );
      onToast?.(`Updated access level to ${newLevel}`);
    } catch (err) {
      onToast?.(err.response?.data?.detail || 'Failed to update access level.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRevoke = async (item) => {
    if (isReadOnly || item.is_revoked) return;
    setBusyId(item.permission_id);
    try {
      await api.delete(`/files/shares/${item.permission_id}`);
      onToast?.(`Revoked share for "${item.file.original_name}"`);
      await loadShares();
    } catch (err) {
      onToast?.(err.response?.data?.detail || 'Failed to revoke share link.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const filtered = items.filter((item) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      item.file.original_name.toLowerCase().includes(q) ||
      (item.shared_with_email || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <EditorialHeading
        headingId={headingId}
        kicker="Outbound Access Governance"
        title="Shared By Me"
        subtitle="Audit, adjust viewer/editor permissions, copy active links, or immediately revoke files you shared."
        actions={
          <Button variant="secondary" size="sm" icon={RefreshCw} onClick={loadShares} isLoading={loading}>
            Refresh
          </Button>
        }
      />

      <div className="glass-panel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by file name or recipient email..."
          className="w-full sm:max-w-xs text-xs border border-[#E5E7EB] rounded-xl px-3.5 py-2 bg-white text-[#101722] focus:outline-none focus:border-[#15803D]"
        />
        <label className="inline-flex items-center gap-2 text-xs text-[#344256] font-medium cursor-pointer">
          <input
            type="checkbox"
            checked={onlyActive}
            onChange={(e) => setOnlyActive(e.target.checked)}
            className="rounded border-slate-300 text-[#15803D] focus:ring-[#15803D]"
          />
          Show only active shares
        </label>
      </div>

      {loading ? (
        <SkeletonCard rows={4} label="Loading outbound shares..." />
      ) : filtered.length === 0 ? (
        <div className="glass-panel rounded-2xl p-12 text-center animate-fade-in">
          <div className="w-12 h-12 rounded-2xl bg-[#DCFCE7] text-[#15803D] flex items-center justify-center mx-auto mb-3">
            <Link2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="font-serif text-lg font-semibold text-[#101722]">No shared links found</h2>
          <p className="text-xs text-[#344256] mt-1 max-w-sm mx-auto">
            Files you share via user email or expiring link appear here with live revocation controls.
          </p>
        </div>
      ) : (
        <div className="glass-panel rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#166534]/12 bg-[#DCFCE7]/25 text-[11px] font-semibold uppercase tracking-wider text-[#344256]">
                  <th className="py-3 pl-5 pr-4">File</th>
                  <th className="py-3 px-4">Recipient</th>
                  <th className="py-3 px-4">Permission</th>
                  <th className="py-3 px-4 hidden md:table-cell">Expires</th>
                  <th className="py-3 px-4">State</th>
                  <th className="py-3 pr-5 pl-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]/70">
                {filtered.map((item) => {
                  const statusLabel = item.is_revoked ? 'Revoked' : item.is_expired ? 'Expired' : 'Active';
                  return (
                    <tr key={item.permission_id} className="hover:bg-[#DCFCE7]/25 transition-colors">
                      <td className="py-3.5 pl-5 pr-4">
                        <button
                          type="button"
                          onClick={() => onOpenDetails?.(item.file)}
                          className="text-xs font-semibold text-[#101722] hover:text-[#15803D] text-left truncate max-w-[200px] block"
                        >
                          {item.file.original_name}
                        </button>
                        <span className="text-[11px] text-[#344256] font-mono">
                          {new Date(item.created_at).toLocaleDateString()}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#344256]">
                        {item.shared_with_email ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Mail className="w-3.5 h-3.5 text-[#15803D]" />
                            {item.shared_with_email}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-slate-500">
                            <Globe className="w-3.5 h-3.5" />
                            Public Token Link
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          aria-label={`Access level for ${item.file.original_name}`}
                          disabled={isReadOnly || item.is_revoked || busyId === item.permission_id}
                          value={item.access_level}
                          onChange={(e) => handlePermissionChange(item, e.target.value)}
                          className="text-xs border border-[#E5E7EB] rounded-lg px-2 py-1 bg-white text-[#101722] focus:outline-none focus:border-[#15803D] disabled:opacity-50"
                        >
                          <option value="viewer">Viewer</option>
                          <option value="editor">Editor</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#344256] hidden md:table-cell font-mono">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-[#344256]/60" />
                          {item.expires_at ? new Date(item.expires_at).toLocaleString() : 'No expiry'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge variant={statusLabel === 'Active' ? 'green' : statusLabel === 'Revoked' ? 'rose' : 'gray'}>
                          {statusLabel}
                        </Badge>
                      </td>
                      <td className="py-3.5 pr-5 pl-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {!item.is_revoked && !item.is_expired && (
                            <button
                              type="button"
                              onClick={() => copyShareUrl(item)}
                              aria-label={`Copy share link for ${item.file.original_name}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border border-[#E5E7EB] hover:bg-[#DCFCE7]/60 text-[#166534] transition-colors"
                            >
                              {copiedId === item.permission_id ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              Copy
                            </button>
                          )}
                          {!isReadOnly && !item.is_revoked && (
                            <button
                              type="button"
                              disabled={busyId === item.permission_id}
                              onClick={() => handleRevoke(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 disabled:opacity-50 transition-colors"
                            >
                              <ShieldOff className="w-3.5 h-3.5" />
                              Revoke
                            </button>
                          )}
                        </div>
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
