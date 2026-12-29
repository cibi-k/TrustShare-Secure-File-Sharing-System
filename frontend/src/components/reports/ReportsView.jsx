import React, { useState, useEffect, useCallback } from 'react';
import {
  FileBarChart2,
  ShieldCheck,
  Download,
  RefreshCw,
  Users,
  AlertTriangle,
  RotateCcw
} from 'lucide-react';
import api from '../../services/api';
import { Badge } from '../ui/ProgressBar';
import { Button } from '../ui/Button';

export const ReportsView = ({ onToast }) => {
  const [reportTab, setReportTab] = useState('file-activity'); // 'file-activity' | 'security'
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [userId, setUserId] = useState('');
  const [eventType, setEventType] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [users, setUsers] = useState([]);

  const [fileReport, setFileReport] = useState(null);
  const [securityReport, setSecurityReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/auth/users')
      .then((res) => setUsers(res.data || []))
      .catch(() => {});
  }, []);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, page_size: pageSize };
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;
      if (userId) params.user_id = userId;
      if (eventType) params.event_type = eventType;
      if (search.trim()) params.search = search.trim();

      const [fRes, sRes] = await Promise.all([
        api.get('/reports/file-activity', { params }),
        api.get('/reports/security', { params }),
      ]);
      setFileReport(fRes.data);
      setSecurityReport(sRes.data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to generate reports.');
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, userId, eventType, search, page]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleDownloadCsv = async () => {
    setExporting(true);
    try {
      const params = {};
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;
      if (userId) params.user_id = userId;
      if (eventType) params.event_type = eventType;
      if (search.trim()) params.search = search.trim();

      const endpoint =
        reportTab === 'file-activity' ? '/reports/file-activity/export' : '/reports/security/export';
      const res = await api.get(endpoint, { params, responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv;charset=utf-8;' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute(
        'download',
        reportTab === 'file-activity' ? 'trustshare_file_activity_report.csv' : 'trustshare_security_report.csv'
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      if (onToast) onToast('CSV report downloaded');
    } catch (err) {
      if (onToast) onToast(err.response?.data?.detail || 'Failed to export CSV report', 'error');
    } finally {
      setExporting(false);
    }
  };

  const resetFilters = () => {
    setDateFrom('');
    setDateTo('');
    setUserId('');
    setEventType('');
    setSearch('');
    setPage(1);
  };

  const fSummary = fileReport?.summary || {};
  const sSummary = securityReport?.summary || {};

  const fileTimeline = (fileReport?.activity_by_date || []).slice(-10);
  const maxFileDay = Math.max(1, ...fileTimeline.map((d) => d.total || 0));

  const secTimeline = (securityReport?.security_activity_over_time || []).slice(-10);
  const maxSecDay = Math.max(
    1,
    ...secTimeline.map(
      (d) =>
        (d.successful_logins || 0) +
        (d.failed_logins || 0) +
        (d.unauthorized_access || 0) +
        (d.suspicious_events || 0)
    )
  );

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#191A23]/12">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#191A23]">
            Compliance &amp; Export
          </p>
          <h1 id="workspace-view-heading" tabIndex={-1} className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-[#101722] mt-0.5 focus:outline-none">
            File Activity &amp; Security Reports
          </h1>
          <p className="text-sm text-[#344256] mt-1">
            Generated dynamically from live PostgreSQL audit trails &amp; security events
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setReportTab('file-activity')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                reportTab === 'file-activity' ? 'bg-[#B9FF66] text-[#191A23] font-semibold' : 'text-slate-600'
              }`}
            >
              File Activity Report
            </button>
            <button
              type="button"
              onClick={() => setReportTab('security')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                reportTab === 'security' ? 'bg-[#B9FF66] text-[#191A23] font-semibold' : 'text-slate-600'
              }`}
            >
              Security Report
            </button>
          </div>

          <Button
            variant="primary"
            size="sm"
            icon={Download}
            onClick={handleDownloadCsv}
            isLoading={exporting}
          >
            Export CSV
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={RefreshCw}
            onClick={loadReports}
            isLoading={loading}
          >
            Generate
          </Button>
        </div>
      </div>

      {/* Organized 2-Row Filters */}
      <div className="clay-soft-card rounded-2xl p-4 space-y-3 animate-slide-up" style={{ animationDelay: '60ms' }}>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search resource, file name, or user email..."
            aria-label="Search report records"
            className="flex-1 min-w-0 text-xs border border-[#191A23]/15 rounded-xl px-3.5 py-2.5 bg-white text-[#191A23] placeholder:text-[#191A23]/45 focus:outline-none focus:border-[#191A23] focus:ring-2 focus:ring-[#B9FF66]/60 transition-all"
          />
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#191A23] bg-[#B9FF66]/40 hover:bg-[#B9FF66] py-2.5 px-4 rounded-xl border border-[#191A23]/20 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Clear Filters
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="Report start date"
            className="w-full min-w-0 text-xs border border-[#191A23]/15 rounded-xl px-3 py-2.5 bg-white text-[#191A23] focus:outline-none focus:border-[#191A23] focus:ring-2 focus:ring-[#B9FF66]/60 transition-all"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="Report end date"
            className="w-full min-w-0 text-xs border border-[#191A23]/15 rounded-xl px-3 py-2.5 bg-white text-[#191A23] focus:outline-none focus:border-[#191A23] focus:ring-2 focus:ring-[#B9FF66]/60 transition-all"
          />
          <select
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            aria-label="Filter report by user"
            className="w-full min-w-0 text-xs border border-[#191A23]/15 rounded-xl px-3 py-2.5 bg-white text-[#191A23] focus:outline-none focus:border-[#191A23] focus:ring-2 focus:ring-[#B9FF66]/60 transition-all"
          >
            <option value="">All Users</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.email} ({u.role})
              </option>
            ))}
          </select>
          <select
            value={eventType}
            onChange={(e) => setEventType(e.target.value)}
            aria-label="Filter report by event type"
            className="w-full min-w-0 text-xs border border-[#191A23]/15 rounded-xl px-3 py-2.5 bg-white text-[#191A23] focus:outline-none focus:border-[#191A23] focus:ring-2 focus:ring-[#B9FF66]/60 transition-all"
          >
            <option value="">All Relevant Events</option>
            <option value="FILE_UPLOADED">FILE_UPLOADED</option>
            <option value="FILE_DOWNLOADED">FILE_DOWNLOADED</option>
            <option value="FILE_SHARED">FILE_SHARED</option>
            <option value="FILE_DELETED">FILE_DELETED</option>
            <option value="LOGIN_SUCCESS">LOGIN_SUCCESS</option>
            <option value="LOGIN_FAILED">LOGIN_FAILED</option>
            <option value="UNAUTHORIZED_ACCESS">UNAUTHORIZED_ACCESS</option>
            <option value="PERMISSION_UPDATED">PERMISSION_UPDATED</option>
            <option value="SHARE_REVOKED">SHARE_REVOKED</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {reportTab === 'file-activity' ? (
        <div className="space-y-6">
          {/* File Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Uploaded Files', val: fSummary.total_uploaded ?? 0, dot: 'bg-[#B9FF66]' },
              { label: 'Downloaded Files', val: fSummary.total_downloaded ?? 0, dot: 'bg-[#191A23]' },
              { label: 'Shared Files', val: fSummary.total_shared ?? 0, dot: 'bg-[#B9FF66]' },
              { label: 'Deleted Files', val: fSummary.total_deleted ?? 0, dot: 'bg-[#191A23]/40' },
              { label: 'Succeeded Ops', val: fSummary.success_count ?? 0, accent: 'text-[#191A23]', dot: 'bg-[#B9FF66]' },
              { label: 'Failed Ops', val: fSummary.failure_count ?? 0, accent: (fSummary.failure_count || 0) > 0 ? 'text-rose-600' : 'text-[#191A23]', dot: (fSummary.failure_count || 0) > 0 ? 'bg-rose-500' : 'bg-[#191A23]/25' },
            ].map((card, idx) => (
              <div
                key={card.label}
                className="clay-soft-card rounded-2xl p-4 transition-all duration-200 hover:-translate-y-0.5 animate-slide-up"
                style={{ animationDelay: `${idx * 45}ms` }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#191A23]/65 block">{card.label}</span>
                  <span className={`w-2 h-2 rounded-full shrink-0 ${card.dot}`} aria-hidden="true" />
                </div>
                <span className={`text-2xl sm:text-[26px] font-bold tracking-tight mt-1.5 block ${card.accent || 'text-[#191A23]'}`}>
                  {card.val}
                </span>
              </div>
            ))}
          </div>

          {/* Chart: File Activity By Date + Most Active Users */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="clay-soft-card rounded-2xl p-5 space-y-4 animate-slide-up" style={{ animationDelay: '180ms' }}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#191A23] flex items-center gap-2">
                  <span className="w-7 h-7 rounded-xl bg-[#B9FF66] text-[#191A23] flex items-center justify-center shrink-0">
                    <FileBarChart2 className="w-4 h-4" />
                  </span>
                  <span>File Activity by Date</span>
                </h2>
                <span className="text-[11px] font-medium text-[#191A23]/55">Uploads · Downloads · Shares</span>
              </div>
              {fileTimeline.length === 0 ? (
                <p className="text-xs text-[#191A23]/50 py-8 text-center">No file events in selected range.</p>
              ) : (
                <div className="space-y-3.5">
                  {fileTimeline.map((d, idx) => (
                    <div key={d.date} className="space-y-1.5 group">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-mono font-semibold text-[#191A23]">{d.date}</span>
                        <span className="text-[#191A23]/65">
                          <strong className="text-[#191A23]">{d.total}</strong> ops ({d.uploads} up · {d.downloads} dl · {d.shares} sh · {d.deletes} del)
                        </span>
                      </div>
                      <div className="w-full h-3 bg-[#191A23]/10 rounded-full overflow-hidden p-0.5">
                        <div
                          className="h-full bg-gradient-to-r from-[#191A23] to-[#B9FF66] rounded-full transition-all duration-500 animate-bar-grow origin-left"
                          style={{
                            width: `${Math.max(8, Math.round((d.total / maxFileDay) * 100))}%`,
                            animationDelay: `${idx * 65}ms`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="clay-soft-card rounded-2xl p-5 space-y-4 animate-slide-up" style={{ animationDelay: '220ms' }}>
              <h2 className="text-sm font-bold text-[#191A23] flex items-center gap-2">
                <span className="w-7 h-7 rounded-xl bg-[#191A23] text-[#B9FF66] flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </span>
                <span>Most Active Users (File Operations)</span>
              </h2>
              {(fileReport?.activity_by_user || []).length === 0 ? (
                <p className="text-xs text-[#191A23]/50 py-8 text-center">No user file operations recorded.</p>
              ) : (
                <div className="space-y-3">
                  {(() => {
                    const usersList = fileReport?.activity_by_user || [];
                    const maxUserOps = Math.max(1, ...usersList.map((u) => u.total || 0));
                    return usersList.map((u, idx) => (
                      <div
                        key={u.user_id || idx}
                        className="p-3 rounded-xl bg-white border border-[#191A23]/10 hover:border-[#191A23]/35 transition-all space-y-2 animate-fade-in"
                        style={{ animationDelay: `${idx * 50}ms` }}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#191A23] truncate">{u.email}</span>
                          <span className="px-2 py-0.5 rounded-full bg-[#B9FF66] text-[#191A23] font-bold text-[11px] shrink-0">
                            {u.total} ops
                          </span>
                        </div>
                        <div className="w-full h-2 bg-[#F3F3F3] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#191A23] rounded-full animate-bar-grow origin-left"
                            style={{
                              width: `${Math.max(8, Math.round(((u.total || 0) / maxUserOps) * 100))}%`,
                              animationDelay: `${idx * 65}ms`,
                            }}
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[10.5px] text-[#191A23]/65 font-medium">
                          <span>Up: <strong className="text-[#191A23]">{u.uploads}</strong></span>
                          <span>Dl: <strong className="text-[#191A23]">{u.downloads}</strong></span>
                          <span>Share: <strong className="text-[#191A23]">{u.shares}</strong></span>
                          <span>Del: <strong className="text-[#191A23]">{u.deletes}</strong></span>
                        </div>
                      </div>
                    ));
                  })()}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Security Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Successful Logins', val: sSummary.successful_logins ?? 0, accent: 'text-[#191A23]', dot: 'bg-[#B9FF66]' },
              { label: 'Failed Logins', val: sSummary.failed_logins ?? 0, accent: (sSummary.failed_logins || 0) > 0 ? 'text-rose-600' : 'text-[#191A23]', dot: (sSummary.failed_logins || 0) > 0 ? 'bg-rose-500' : 'bg-[#191A23]/25' },
              { label: 'Unauthorized Access', val: sSummary.unauthorized_access ?? 0, accent: (sSummary.unauthorized_access || 0) > 0 ? 'text-rose-600' : 'text-[#191A23]', dot: (sSummary.unauthorized_access || 0) > 0 ? 'bg-rose-500' : 'bg-[#191A23]/25' },
              { label: 'Permission Changes', val: sSummary.permission_changes ?? 0, dot: 'bg-[#191A23]' },
              { label: 'Share Revocations', val: sSummary.share_revocations ?? 0, dot: 'bg-[#191A23]/40' },
              { label: 'Suspicious Events', val: sSummary.suspicious_events ?? 0, accent: (sSummary.suspicious_events || 0) > 0 ? 'text-amber-600' : 'text-[#191A23]', dot: (sSummary.suspicious_events || 0) > 0 ? 'bg-amber-500' : 'bg-[#191A23]/25' },
            ].map((card, idx) => (
              <div
                key={card.label}
                className="clay-soft-card rounded-2xl p-4 transition-all duration-200 hover:-translate-y-0.5 animate-slide-up"
                style={{ animationDelay: `${idx * 45}ms` }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#191A23]/65 block">{card.label}</span>
                  <span className={`w-2 h-2 rounded-full shrink-0 ${card.dot}`} aria-hidden="true" />
                </div>
                <span className={`text-2xl sm:text-[26px] font-bold tracking-tight mt-1.5 block ${card.accent || 'text-[#191A23]'}`}>
                  {card.val}
                </span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Severity Breakdown */}
            <div className="clay-soft-card rounded-2xl p-5 space-y-4 animate-slide-up" style={{ animationDelay: '180ms' }}>
              <h2 className="text-sm font-bold text-[#191A23] flex items-center gap-2">
                <span className="w-7 h-7 rounded-xl bg-[#B9FF66] text-[#191A23] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </span>
                <span>Security Events by Severity</span>
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((sev) => (
                  <div key={sev} className="p-3.5 rounded-xl bg-white border border-[#191A23]/10 text-center transition-transform hover:-translate-y-0.5">
                    <Badge variant={sev === 'CRITICAL' || sev === 'HIGH' ? 'rose' : sev === 'MEDIUM' ? 'amber' : 'blue'}>
                      {sev}
                    </Badge>
                    <div className="text-2xl font-bold text-[#191A23] mt-2">
                      {securityReport?.events_by_severity?.[sev] ?? 0}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Security Activity Over Time */}
            <div className="clay-soft-card rounded-2xl p-5 space-y-4 animate-slide-up" style={{ animationDelay: '220ms' }}>
              <h2 className="text-sm font-bold text-[#191A23]">Security Activity Over Time</h2>
              {secTimeline.length === 0 ? (
                <p className="text-xs text-[#191A23]/50 py-8 text-center">No security activity recorded in range.</p>
              ) : (
                <div className="space-y-3">
                  {secTimeline.map((d, idx) => {
                    const tot =
                      (d.successful_logins || 0) +
                      (d.failed_logins || 0) +
                      (d.unauthorized_access || 0) +
                      (d.suspicious_events || 0);
                    return (
                      <div key={d.date} className="space-y-1.5">
                        <div className="flex justify-between text-[11px]">
                          <span className="font-mono font-semibold text-[#191A23]">{d.date}</span>
                          <span className="text-[#191A23]/65">
                            {d.successful_logins} ok · {d.failed_logins} fail · {d.unauthorized_access} denied · {d.suspicious_events} alerts
                          </span>
                        </div>
                        <div className="w-full h-3 bg-[#191A23]/10 rounded-full overflow-hidden p-0.5">
                          <div
                            className="h-full bg-gradient-to-r from-[#191A23] to-[#B9FF66] rounded-full animate-bar-grow origin-left"
                            style={{
                              width: `${Math.max(8, Math.round((tot / maxSecDay) * 100))}%`,
                              animationDelay: `${idx * 65}ms`,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Paginated Report Ledger */}
      {(() => {
        const rows =
          reportTab === 'file-activity'
            ? fileReport?.recent_operations || []
            : securityReport?.security_events || [];
        const pag =
          reportTab === 'file-activity'
            ? fileReport?.operations_pagination
            : securityReport?.events_pagination;
        const totalPages = pag?.total_pages || 1;
        const totalRows = pag?.total ?? rows.length;
        return (
          <div className="glass-panel rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between">
              <h2 className="font-serif text-base font-semibold text-[#101722]">
                {reportTab === 'file-activity' ? 'Detailed File Operations' : 'Detailed Security Detections'}
              </h2>
              <span className="font-mono text-xs text-[#344256]">{totalRows} matching record(s)</span>
            </div>
            {rows.length === 0 ? (
              <p className="p-8 text-center text-xs text-[#344256]">No records match the current filters.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] bg-[#B9FF66]/25 text-[11px] font-semibold uppercase tracking-wider text-[#344256]">
                      <th scope="col" className="py-2.5 pl-5 pr-3">Event</th>
                      <th scope="col" className="py-2.5 px-3">Actor</th>
                      <th scope="col" className="py-2.5 px-3">Resource</th>
                      <th scope="col" className="py-2.5 px-3">{reportTab === 'file-activity' ? 'Status' : 'Severity'}</th>
                      <th scope="col" className="py-2.5 pr-5 pl-3 text-right">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E7EB]/70">
                    {rows.map((r) => (
                      <tr key={r.id} className="hover:bg-[#B9FF66]/25 transition-colors">
                        <td className="py-2.5 pl-5 pr-3 font-mono font-semibold text-[#101722]">{r.event_type}</td>
                        <td className="py-2.5 px-3 text-[#344256]">{r.user_email || r.username}</td>
                        <td className="py-2.5 px-3 text-[#101722] max-w-[200px] truncate">{r.resource}</td>
                        <td className="py-2.5 px-3">
                          <Badge variant={r.status === 'FAILURE' || r.severity === 'HIGH' || r.severity === 'CRITICAL' ? 'rose' : 'green'}>
                            {reportTab === 'file-activity' ? r.status : r.severity}
                          </Badge>
                        </td>
                        <td className="py-2.5 pr-5 pl-3 text-right font-mono text-[#344256]">
                          {(r.created_at || r.detected_at) ? new Date(r.created_at || r.detected_at).toLocaleString() : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="px-5 py-3 border-t border-[#E5E7EB] flex items-center justify-between text-xs text-[#344256] bg-[#F3F3F3]/80">
              <span>
                Page {pag?.page || page} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </Button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
