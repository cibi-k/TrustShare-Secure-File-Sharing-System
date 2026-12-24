import React, { useEffect, useState } from 'react';
import { Activity, Search, RefreshCw } from 'lucide-react';
import api from '../../services/api';
import { EditorialHeading } from '../ui/EditorialHeading';
import { Badge } from '../ui/ProgressBar';
import { Button } from '../ui/Button';
import { SkeletonCard } from '../ui/SkeletonCard';

export const OrganizationActivityView = ({ user, headingId }) => {
  const [data, setData] = useState(null);
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadActivities = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/organizations/activities', {
        params: {
          page,
          page_size: 15,
          search: search.trim() || undefined,
          activity_type: actionFilter || undefined,
        },
      });
      setData(res.data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Organization Owner or Manager access required.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadActivities();
  }, [page, actionFilter]);

  const items = data?.items || [];
  const totalPages = data?.total_pages || 1;

  return (
    <div className="space-y-6">
      <EditorialHeading
        headingId={headingId}
        kicker={`${user?.organization?.name || 'Organization'} · Workspace Audit Stream`}
        title="Organization Activity History"
        subtitle="Audit log scoped strictly to your organization workspace: member invitations, file uploads, internal/external shares, and permission updates."
        actions={
          <Button variant="secondary" size="sm" icon={RefreshCw} onClick={loadActivities} isLoading={loading}>
            Refresh
          </Button>
        }
      />

      <div className="glass-panel rounded-2xl p-4 flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-[#344256]/60 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                setPage(1);
                loadActivities();
              }
            }}
            placeholder="Search member email, file name, or event..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#E5E7EB] rounded-xl focus:outline-none focus:border-[#15803D]"
          />
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={actionFilter}
            onChange={(e) => {
              setPage(1);
              setActionFilter(e.target.value);
            }}
            aria-label="Filter organization actions"
            className="text-xs border border-[#E5E7EB] rounded-xl px-3 py-2 bg-white text-[#101722] focus:outline-none focus:border-[#15803D] flex-1 sm:flex-none"
          >
            <option value="">All Organization Events</option>
            <option value="FILE_UPLOADED">FILE_UPLOADED</option>
            <option value="FILE_DOWNLOADED">FILE_DOWNLOADED</option>
            <option value="FILE_SHARED">FILE_SHARED</option>
            <option value="SHARE_REVOKED">SHARE_REVOKED</option>
            <option value="ORG_MEMBER_INVITED">ORG_MEMBER_INVITED</option>
            <option value="ORG_MEMBER_JOINED">ORG_MEMBER_JOINED</option>
            <option value="PERMISSION_UPDATED">PERMISSION_UPDATED</option>
            <option value="ORG_UPDATED">ORG_UPDATED</option>
          </select>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setPage(1);
              loadActivities();
            }}
          >
            Filter
          </Button>
        </div>
      </div>

      {error ? (
        <div className="p-6 glass-panel rounded-2xl text-xs text-rose-700 font-medium">{error}</div>
      ) : loading ? (
        <SkeletonCard rows={5} label="Loading organization activity..." />
      ) : items.length === 0 ? (
        <div className="glass-panel rounded-2xl p-12 text-center">
          <Activity className="w-8 h-8 text-[#15803D] mx-auto mb-2" aria-hidden="true" />
          <h2 className="font-serif text-lg font-semibold text-[#101722]">No activity recorded yet</h2>
          <p className="text-xs text-[#344256] mt-1">
            Team uploads, folder updates, member invitations, and external share events will appear here.
          </p>
        </div>
      ) : (
        <div className="glass-panel rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#166534]/12 bg-[#DCFCE7]/25 text-[11px] font-semibold uppercase tracking-wider text-[#344256]">
                  <th className="py-3 pl-5 pr-3">Event</th>
                  <th className="py-3 px-3">Actor</th>
                  <th className="py-3 px-3">Details</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 pr-5 pl-3 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]/70">
                {items.map((row) => (
                  <tr key={row.id} className="hover:bg-[#DCFCE7]/20">
                    <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                      <Badge variant={row.status === 'DENIED' || row.status === 'FAILURE' ? 'rose' : 'green'}>
                        {row.action}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 font-medium text-[#101722] whitespace-nowrap">
                      {row.user_email}
                    </td>
                    <td className="py-3 px-3 text-[#344256] max-w-md truncate">{row.details}</td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className="font-mono text-[11px] text-[#344256]">{row.status}</span>
                    </td>
                    <td className="py-3 pr-5 pl-3 text-right text-[#344256] font-mono whitespace-nowrap">
                      {row.created_at ? new Date(row.created_at).toLocaleString() : 'Recent'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="px-5 py-3 border-t border-[#E5E7EB] flex items-center justify-between text-xs">
              <span className="text-[#344256]">
                Page {page} of {totalPages}
              </span>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </Button>
                <Button variant="secondary" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
