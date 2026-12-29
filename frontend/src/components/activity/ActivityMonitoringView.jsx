import React, { useState, useEffect, useCallback } from 'react';
import {
  Activity,
  FileText,
  LogIn,
  ShieldAlert,
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  AlertTriangle
} from 'lucide-react';
import api from '../../services/api';
import { Badge } from '../ui/ProgressBar';
import { Button } from '../ui/Button';
import { isAdminRole } from '../../utils/seo';

const ACTIVITY_TYPE_OPTIONS = [
  { value: '', label: 'All Activity Types' },
  { value: 'LOGIN_SUCCESS', label: 'LOGIN_SUCCESS' },
  { value: 'LOGIN_FAILED', label: 'LOGIN_FAILED' },
  { value: 'LOGOUT', label: 'LOGOUT' },
  { value: 'REGISTER', label: 'REGISTER' },
  { value: 'FILE_UPLOADED', label: 'FILE_UPLOADED' },
  { value: 'FILE_DOWNLOADED', label: 'FILE_DOWNLOADED' },
  { value: 'FILE_ACCESSED', label: 'FILE_ACCESSED' },
  { value: 'FILE_DELETED', label: 'FILE_DELETED' },
  { value: 'FILE_SHARED', label: 'FILE_SHARED' },
  { value: 'PERMISSION_UPDATED', label: 'PERMISSION_UPDATED' },
  { value: 'SHARE_REVOKED', label: 'SHARE_REVOKED' },
  { value: 'UNAUTHORIZED_ACCESS', label: 'UNAUTHORIZED_ACCESS' },
  { value: 'FOLDER_CREATED', label: 'FOLDER_CREATED' },
  { value: 'FOLDER_DELETED', label: 'FOLDER_DELETED' },
  { value: 'INTEGRITY_VERIFY', label: 'INTEGRITY_VERIFY' },
  { value: 'S3_PRESIGNED_URL', label: 'S3_PRESIGNED_URL' },
  { value: 'USER_STATUS_CHANGE', label: 'USER_STATUS_CHANGE' },
];

export const ActivityMonitoringView = ({ currentUser }) => {
  const isAdmin = isAdminRole(currentUser);
  const [scope, setScope] = useState(isAdmin ? 'all' : 'mine');
  const [search, setSearch] = useState('');
  const [activityType, setActivityType] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 12;

  const [data, setData] = useState({
    items: [],
    total: 0,
    page: 1,
    total_pages: 1,
    summary: {
      total_activities: 0,
      login_activities: 0,
      failed_logins: 0,
      file_activities: 0,
      sharing_activities: 0,
      unauthorized_attempts: 0,
    },
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadActivities = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { scope: isAdmin ? scope : 'mine', page, page_size: pageSize };
      if (search.trim()) params.search = search.trim();
      if (activityType) params.activity_type = activityType;
      if (statusFilter) params.status = statusFilter;
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;

      const res = await api.get('/activities', { params });
      setData(res.data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Unable to load activity monitoring records.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, scope, search, activityType, statusFilter, dateFrom, dateTo, page]);

  useEffect(() => {
    loadActivities();
  }, [loadActivities]);

  const handleResetFilters = () => {
    setSearch('');
    setActivityType('');
    setStatusFilter('');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };

  const getStatusVariant = (status = 'SUCCESS') => {
    const s = status.toUpperCase();
    if (s === 'FAILURE' || s === 'DENIED') return 'rose';
    return 'green';
  };

  const getActionVariant = (action = '') => {
    const a = action.toUpperCase();
    if (a.includes('FAILED') || a.includes('UNAUTHORIZED') || a.includes('DELETE') || a.includes('REVOKE')) {
      return 'rose';
    }
    if (a.includes('SHARE') || a.includes('PERMISSION')) return 'blue';
    return 'green';
  };

  const summary = data.summary || {};

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#191A23]/12">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#191A23]">
            Centralized Event Stream
          </p>
          <h1 id="workspace-view-heading" tabIndex={-1} className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-[#101722] mt-0.5 focus:outline-none">
            Activity Monitoring
          </h1>
          <p className="text-sm text-[#344256] mt-1">
            {scope === 'all' && isAdmin
              ? 'System-wide monitoring of user sessions, file workflows, and access outcomes'
              : 'Real-time history of your logins, previews, file operations, and sharing activity'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isAdmin && (
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
              <button
                type="button"
                onClick={() => {
                  setScope('all');
                  setPage(1);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                  scope === 'all' ? 'bg-[#B9FF66] text-[#191A23] font-semibold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                System-Wide
              </button>
              <button
                type="button"
                onClick={() => {
                  setScope('mine');
                  setPage(1);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                  scope === 'mine' ? 'bg-[#B9FF66] text-[#191A23] font-semibold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                My Activity
              </button>
            </div>
          )}

          <Button
            variant="secondary"
            size="sm"
            icon={RefreshCw}
            onClick={loadActivities}
            isLoading={loading}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Total Activities</span>
            <Activity className="w-4 h-4 text-[#191A23]" />
          </div>
          <div className="text-2xl font-semibold text-slate-900">{summary.total_activities ?? 0}</div>
          <p className="text-[11px] text-slate-400 mt-1">Recorded in PostgreSQL</p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">File Activities</span>
            <FileText className="w-4 h-4 text-[#191A23]" />
          </div>
          <div className="text-2xl font-semibold text-slate-900">{summary.file_activities ?? 0}</div>
          <p className="text-[11px] text-slate-400 mt-1">Uploads, downloads &amp; verification</p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Login Activity</span>
            <LogIn className="w-4 h-4 text-[#191A23]" />
          </div>
          <div className="text-2xl font-semibold text-slate-900">{summary.login_activities ?? 0}</div>
          <p className="text-[11px] text-slate-400 mt-1">Logins, logouts &amp; signups</p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Failed Logins &amp; Denials</span>
            <ShieldAlert className={`w-4 h-4 ${(summary.failed_logins || 0) > 0 ? 'text-rose-500' : 'text-slate-400'}`} />
          </div>
          <div className="text-2xl font-semibold text-slate-900">
            {(summary.failed_logins ?? 0) + (summary.unauthorized_attempts ?? 0)}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Failed logins: {summary.failed_logins ?? 0} · Denied: {summary.unauthorized_attempts ?? 0}
          </p>
        </div>
      </div>

      {/* Uncongested Two-Row Filters (Zero Overflow) */}
      <div className="glass-panel rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="relative md:col-span-6">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search user, file, description, IP..."
              className="w-full pl-9 pr-3 py-2.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-[#191A23]"
            />
          </div>

          <select
            value={activityType}
            onChange={(e) => {
              setActivityType(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by activity type"
            className="md:col-span-3 text-xs border border-slate-200 rounded-xl px-3 py-2.5 bg-white text-slate-700 focus:outline-none focus:border-[#191A23]"
          >
            {ACTIVITY_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by status"
            className="md:col-span-3 text-xs border border-slate-200 rounded-xl px-3 py-2.5 bg-white text-slate-700 focus:outline-none focus:border-[#191A23]"
          >
            <option value="">All Statuses</option>
            <option value="SUCCESS">SUCCESS</option>
            <option value="FAILURE">FAILURE</option>
            <option value="DENIED">DENIED</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              aria-label="Start date"
              className="text-xs border border-slate-200 rounded-xl px-3 py-2 text-slate-700 focus:outline-none focus:border-[#191A23]"
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              aria-label="End date"
              className="text-xs border border-slate-200 rounded-xl px-3 py-2 text-slate-700 focus:outline-none focus:border-[#191A23]"
            />
          </div>

          {(search || activityType || statusFilter || dateFrom || dateTo) && (
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span>{data.total} matching</span>
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#F3F3F3] hover:bg-[#B9FF66] text-[#191A23] font-semibold transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset Filters
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Activity Table */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead className="bg-[#F3F3F3] border-b border-[#191A23]/12 text-[#191A23] font-bold">
              <tr>
                <th className="py-3.5 pl-5 pr-3">Activity</th>
                {scope === 'all' && isAdmin && <th className="py-3.5 px-3">User</th>}
                <th className="py-3.5 px-3">Description</th>
                <th className="py-3.5 px-3">Resource</th>
                <th className="py-3.5 px-3">Status</th>
                <th className="py-3.5 px-3 hidden xl:table-cell">IP Address</th>
                <th className="py-3.5 pr-5 pl-3 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && data.items.length === 0 ? (
                <tr>
                  <td colSpan={scope === 'all' && isAdmin ? 7 : 6} className="py-10 text-center text-slate-400">
                    Loading activity history...
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={scope === 'all' && isAdmin ? 7 : 6} className="py-10 text-center text-slate-400">
                    No activity records match the selected filters.
                  </td>
                </tr>
              ) : (
                data.items.map((item) => (
                  <tr key={item.id} className="hover:bg-[#F3F3F3]/60 transition-colors">
                    <td className="py-3.5 pl-5 pr-3 whitespace-nowrap">
                      <Badge variant={getActionVariant(item.action)}>{item.action}</Badge>
                    </td>
                    {scope === 'all' && isAdmin && (
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <div className="font-semibold text-[#191A23]">{item.user_email}</div>
                      </td>
                    )}
                    <td className="py-3.5 px-3 text-slate-600 max-w-[240px] truncate" title={item.details || ''}>
                      {item.details || item.action}
                    </td>
                    <td className="py-3.5 px-3 text-slate-500 max-w-[160px] truncate" title={item.resource || ''}>
                      {item.resource || '—'}
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <Badge variant={getStatusVariant(item.status)}>{item.status || 'SUCCESS'}</Badge>
                    </td>
                    <td className="py-3 px-3 text-slate-400 font-mono hidden lg:table-cell whitespace-nowrap">
                      {item.ip_address || '—'}
                    </td>
                    <td className="py-3 pr-5 pl-3 text-right text-slate-400 whitespace-nowrap">
                      {item.created_at ? new Date(item.created_at).toLocaleString() : 'Recent'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 bg-slate-50/40">
          <span>
            Page {data.page} of {data.total_pages} ({data.total} total)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={data.page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Previous
            </button>
            <button
              type="button"
              disabled={data.page >= data.total_pages || loading}
              onClick={() => setPage((p) => Math.min(data.total_pages, p + 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
