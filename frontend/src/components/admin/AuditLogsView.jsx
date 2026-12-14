import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  AlertTriangle,
  Lock
} from 'lucide-react';
import api from '../../services/api';
import { Badge } from '../ui/ProgressBar';
import { Button } from '../ui/Button';

const AUDIT_EVENT_OPTIONS = [
  { value: '', label: 'All Audit Events' },
  { value: 'LOGIN_SUCCESS', label: 'LOGIN_SUCCESS' },
  { value: 'LOGIN_FAILED', label: 'LOGIN_FAILED' },
  { value: 'LOGOUT', label: 'LOGOUT' },
  { value: 'FILE_UPLOADED', label: 'FILE_UPLOADED' },
  { value: 'FILE_DOWNLOADED', label: 'FILE_DOWNLOADED' },
  { value: 'FILE_DELETED', label: 'FILE_DELETED' },
  { value: 'FILE_SHARED', label: 'FILE_SHARED' },
  { value: 'PERMISSION_UPDATED', label: 'PERMISSION_UPDATED' },
  { value: 'SHARE_REVOKED', label: 'SHARE_REVOKED' },
  { value: 'UNAUTHORIZED_ACCESS', label: 'UNAUTHORIZED_ACCESS' },
  { value: 'FILE_ACCESSED', label: 'FILE_ACCESSED' },
  { value: 'INTEGRITY_VERIFY', label: 'INTEGRITY_VERIFY' },
  { value: 'S3_PRESIGNED_URL', label: 'S3_PRESIGNED_URL' },
  { value: 'USER_STATUS_CHANGE', label: 'USER_STATUS_CHANGE' },
  { value: 'REGISTER', label: 'REGISTER' },
];

export const AuditLogsView = () => {
  const [search, setSearch] = useState('');
  const [eventType, setEventType] = useState('');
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
      failed_logins: 0,
      unauthorized_attempts: 0,
      sharing_activities: 0,
      file_activities: 0,
    },
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAuditLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, page_size: pageSize };
      if (search.trim()) params.search = search.trim();
      if (eventType) params.event_type = eventType;
      if (statusFilter) params.status = statusFilter;
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;

      const res = await api.get('/audit-logs', { params });
      setData(res.data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load administrator audit logs.');
    } finally {
      setLoading(false);
    }
  }, [search, eventType, statusFilter, dateFrom, dateTo, page]);

  useEffect(() => {
    loadAuditLogs();
  }, [loadAuditLogs]);

  const resetFilters = () => {
    setSearch('');
    setEventType('');
    setStatusFilter('');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };

  const getEventVariant = (eventName = '') => {
    const e = eventName.toUpperCase();
    if (e === 'LOGIN_FAILED' || e === 'UNAUTHORIZED_ACCESS' || e === 'FILE_DELETED' || e === 'SHARE_REVOKED') {
      return 'rose';
    }
    if (e === 'FILE_SHARED' || e === 'PERMISSION_UPDATED') return 'blue';
    return 'green';
  };

  const getStatusVariant = (status = 'SUCCESS') => {
    const s = status.toUpperCase();
    return s === 'FAILURE' || s === 'DENIED' ? 'rose' : 'green';
  };

  const summary = data.summary || {};

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#166534]/12">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#166534] bg-[#DCFCE7] px-2.5 py-1 rounded-full mb-2">
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Admin-Only Immutable Security Trail</span>
          </div>
          <h1 id="workspace-view-heading" tabIndex={-1} className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-[#101722] focus:outline-none">
            Audit Logs
          </h1>
          <p className="text-sm text-[#344256] mt-1">
            Tamper-resistant security &amp; compliance records stored in PostgreSQL
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          icon={RefreshCw}
          onClick={loadAuditLogs}
          isLoading={loading}
        >
          Refresh
        </Button>
      </div>

      {/* Audit Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Total Audit Records</span>
            <ShieldCheck className="w-4 h-4 text-[#15803D]" />
          </div>
          <div className="text-2xl font-semibold text-slate-900">{summary.total_activities ?? 0}</div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <span className="text-xs font-medium text-slate-500 block mb-1.5">Unauthorized Access</span>
          <div className={`text-2xl font-semibold ${(summary.unauthorized_attempts || 0) > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
            {summary.unauthorized_attempts ?? 0}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <span className="text-xs font-medium text-slate-500 block mb-1.5">Failed Logins</span>
          <div className={`text-2xl font-semibold ${(summary.failed_logins || 0) > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
            {summary.failed_logins ?? 0}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <span className="text-xs font-medium text-slate-500 block mb-1.5">Sharing &amp; Permissions</span>
          <div className="text-2xl font-semibold text-slate-900">{summary.sharing_activities ?? 0}</div>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search user, event description, resource, IP..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-[#15803D]"
            />
          </div>

          <select
            value={eventType}
            onChange={(e) => {
              setEventType(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by audit event type"
            className="text-xs border border-slate-200 rounded-xl px-3 py-2 bg-white text-slate-700 focus:outline-none focus:border-[#15803D]"
          >
            {AUDIT_EVENT_OPTIONS.map((opt) => (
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
            aria-label="Filter by audit status"
            className="text-xs border border-slate-200 rounded-xl px-3 py-2 bg-white text-slate-700 focus:outline-none focus:border-[#15803D]"
          >
            <option value="">All Statuses</option>
            <option value="SUCCESS">SUCCESS</option>
            <option value="FAILURE">FAILURE</option>
            <option value="DENIED">DENIED</option>
          </select>

          <div className="flex items-center gap-2">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              aria-label="Audit start date"
              className="w-full text-xs border border-slate-200 rounded-xl px-2.5 py-2 text-slate-700 focus:outline-none focus:border-[#15803D]"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              aria-label="Audit end date"
              className="w-full text-xs border border-slate-200 rounded-xl px-2.5 py-2 text-slate-700 focus:outline-none focus:border-[#15803D]"
            />
          </div>
        </div>

        {(search || eventType || statusFilter || dateFrom || dateTo) && (
          <div className="flex items-center justify-between pt-1 text-xs text-slate-500">
            <span>Filtered results: {data.total}</span>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-[#15803D] hover:text-[#166534] font-medium"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Filters
            </button>
          </div>
        )}
      </div>

      {/* Error State */}
      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Audit Records Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 border-b border-slate-100 text-slate-500 font-medium">
              <tr>
                <th className="py-3 pl-5 pr-3">Event Type</th>
                <th className="py-3 px-3">User</th>
                <th className="py-3 px-3">Description</th>
                <th className="py-3 px-3">Resource</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3 hidden lg:table-cell">IP</th>
                <th className="py-3 pr-5 pl-3 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && data.items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    Loading audit trail...
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    No audit log entries found for the selected criteria.
                  </td>
                </tr>
              ) : (
                data.items.map((log) => (
                  <tr key={log.id} className="hover:bg-[#F0FDF4]/40 transition-colors">
                    <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                      <Badge variant={getEventVariant(log.event_type || log.action)}>
                        {log.event_type || log.action}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap font-medium text-slate-800">
                      {log.user_email || log.username || 'System'}
                    </td>
                    <td className="py-3 px-3 text-slate-600 max-w-xs truncate" title={log.details || ''}>
                      {log.details}
                    </td>
                    <td className="py-3 px-3 text-slate-500 max-w-[160px] truncate" title={log.resource || ''}>
                      {log.resource || '—'}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <Badge variant={getStatusVariant(log.status)}>{log.status || 'SUCCESS'}</Badge>
                    </td>
                    <td className="py-3 px-3 text-slate-400 font-mono hidden lg:table-cell whitespace-nowrap">
                      {log.ip_address || '—'}
                    </td>
                    <td className="py-3 pr-5 pl-3 text-right text-slate-400 whitespace-nowrap">
                      {log.created_at ? new Date(log.created_at).toLocaleString() : 'Recent'}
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
