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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#191A23]/12">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#191A23] bg-[#B9FF66] px-2.5 py-1 rounded-full mb-2">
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
        {[
          {
            label: 'Total Audit Records',
            value: summary.total_activities ?? 0,
            hint: 'Immutable ledger entries',
            accent: 'text-[#191A23]',
            pill: 'bg-[#B9FF66] text-[#191A23]',
            icon: ShieldCheck,
          },
          {
            label: 'Unauthorized Access',
            value: summary.unauthorized_attempts ?? 0,
            hint: 'Denied RBAC / portal checks',
            accent: (summary.unauthorized_attempts || 0) > 0 ? 'text-rose-600' : 'text-[#191A23]',
            pill: (summary.unauthorized_attempts || 0) > 0 ? 'bg-rose-50 text-rose-700' : 'bg-[#F3F3F3] text-[#191A23]',
            icon: AlertTriangle,
          },
          {
            label: 'Failed Logins',
            value: summary.failed_logins ?? 0,
            hint: 'Rejected sign-in attempts',
            accent: (summary.failed_logins || 0) > 0 ? 'text-rose-600' : 'text-[#191A23]',
            pill: (summary.failed_logins || 0) > 0 ? 'bg-rose-50 text-rose-700' : 'bg-[#F3F3F3] text-[#191A23]',
            icon: Lock,
          },
          {
            label: 'Sharing & Permissions',
            value: summary.sharing_activities ?? 0,
            hint: 'Grants, links & updates',
            accent: 'text-[#191A23]',
            pill: 'bg-[#191A23] text-[#B9FF66]',
            icon: RefreshCw,
          },
        ].map((kpi, idx) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="clay-soft-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 animate-slide-up"
              style={{ animationDelay: `${idx * 55}ms` }}
            >
              <div className="flex items-start justify-between gap-2 mb-3">
                <span className="text-xs font-semibold text-[#191A23]/70 leading-tight">{kpi.label}</span>
                <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${kpi.pill}`}>
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
              <div className={`text-3xl font-bold tracking-tight ${kpi.accent}`}>{kpi.value}</div>
              <span className="text-[11px] text-[#191A23]/55 mt-1">{kpi.hint}</span>
            </div>
          );
        })}
      </div>

      {/* Organized 2-Row Search & Filters */}
      <div className="clay-soft-card rounded-2xl p-4 space-y-3 animate-slide-up" style={{ animationDelay: '180ms' }}>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#191A23]/45 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search user, event description, resource, IP..."
              className="w-full pl-10 pr-3.5 py-2.5 text-xs rounded-xl border border-[#191A23]/15 bg-white text-[#191A23] placeholder:text-[#191A23]/45 focus:outline-none focus:border-[#191A23] focus:ring-2 focus:ring-[#B9FF66]/60 transition-all"
            />
          </div>

          {(search || eventType || statusFilter || dateFrom || dateTo) && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#191A23] bg-[#B9FF66]/45 hover:bg-[#B9FF66] px-3.5 py-2.5 rounded-xl border border-[#191A23]/20 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset ({data.total})
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select
            value={eventType}
            onChange={(e) => {
              setEventType(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by audit event type"
            className="w-full min-w-0 text-xs border border-[#191A23]/15 rounded-xl px-3 py-2.5 bg-white text-[#191A23] focus:outline-none focus:border-[#191A23] focus:ring-2 focus:ring-[#B9FF66]/60 transition-all"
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
            className="w-full min-w-0 text-xs border border-[#191A23]/15 rounded-xl px-3 py-2.5 bg-white text-[#191A23] focus:outline-none focus:border-[#191A23] focus:ring-2 focus:ring-[#B9FF66]/60 transition-all"
          >
            <option value="">All Statuses</option>
            <option value="SUCCESS">SUCCESS</option>
            <option value="FAILURE">FAILURE</option>
            <option value="DENIED">DENIED</option>
          </select>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            aria-label="Audit start date"
            className="w-full min-w-0 text-xs border border-[#191A23]/15 rounded-xl px-3 py-2.5 bg-white text-[#191A23] focus:outline-none focus:border-[#191A23] focus:ring-2 focus:ring-[#B9FF66]/60 transition-all"
          />

          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
            aria-label="Audit end date"
            className="w-full min-w-0 text-xs border border-[#191A23]/15 rounded-xl px-3 py-2.5 bg-white text-[#191A23] focus:outline-none focus:border-[#191A23] focus:ring-2 focus:ring-[#B9FF66]/60 transition-all"
          />
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Audit Records Table */}
      <div className="clay-soft-card rounded-2xl overflow-hidden animate-slide-up" style={{ animationDelay: '220ms' }}>
        <div className="px-5 py-3.5 border-b border-[#191A23]/10 flex items-center justify-between bg-white/60">
          <h2 className="font-serif text-base font-semibold text-[#191A23]">Immutable Event Ledger</h2>
          <span className="font-mono text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#B9FF66]/45 text-[#191A23]">
            {data.total} record(s)
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#B9FF66]/20 border-b border-[#191A23]/10 text-[#191A23]/75 text-[11px] font-bold uppercase tracking-wider">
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
            <tbody className="divide-y divide-[#191A23]/8 bg-white">
              {loading && data.items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[#191A23]/55">
                    Loading audit trail...
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[#191A23]/55">
                    No audit log entries found for the selected criteria.
                  </td>
                </tr>
              ) : (
                data.items.map((log, idx) => (
                  <tr
                    key={log.id}
                    className="hover:bg-[#B9FF66]/18 transition-colors animate-fade-in"
                    style={{ animationDelay: `${Math.min(idx * 25, 250)}ms` }}
                  >
                    <td className="py-3.5 pl-5 pr-3 whitespace-nowrap">
                      <Badge variant={getEventVariant(log.event_type || log.action)}>
                        {log.event_type || log.action}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap font-semibold text-[#191A23]">
                      {log.user_email || log.username || 'System'}
                    </td>
                    <td className="py-3.5 px-3 text-[#191A23]/75 max-w-xs truncate" title={log.details || ''}>
                      {log.details}
                    </td>
                    <td className="py-3.5 px-3 text-[#191A23]/65 font-mono text-[11px] max-w-[160px] truncate" title={log.resource || ''}>
                      {log.resource || '—'}
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <Badge variant={getStatusVariant(log.status)}>{log.status || 'SUCCESS'}</Badge>
                    </td>
                    <td className="py-3.5 px-3 text-[#191A23]/55 font-mono text-[11px] hidden lg:table-cell whitespace-nowrap">
                      {log.ip_address || '—'}
                    </td>
                    <td className="py-3.5 pr-5 pl-3 text-right text-[#191A23]/60 font-mono text-[11px] whitespace-nowrap">
                      {log.created_at ? new Date(log.created_at).toLocaleString() : 'Recent'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-5 py-3.5 border-t border-[#191A23]/10 flex items-center justify-between text-xs text-[#191A23]/70 bg-[#F3F3F3]/65">
          <span>
            Page <strong className="text-[#191A23]">{data.page}</strong> of{' '}
            <strong className="text-[#191A23]">{data.total_pages}</strong> ({data.total} total)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={data.page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#191A23]/15 bg-white font-medium text-[#191A23] hover:bg-[#B9FF66]/45 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Previous
            </button>
            <button
              type="button"
              disabled={data.page >= data.total_pages || loading}
              onClick={() => setPage((p) => Math.min(data.total_pages, p + 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#191A23]/15 bg-white font-medium text-[#191A23] hover:bg-[#B9FF66]/45 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
