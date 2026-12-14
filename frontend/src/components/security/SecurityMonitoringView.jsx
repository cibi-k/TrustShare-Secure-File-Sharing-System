import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldAlert,
  Search,
  RefreshCw,
  CheckCircle2,
  Eye,
  ScanSearch,
  ChevronLeft,
  ChevronRight,
  AlertTriangle
} from 'lucide-react';
import api from '../../services/api';
import { Badge } from '../ui/ProgressBar';
import { Button } from '../ui/Button';

export const SecurityMonitoringView = ({ onToast }) => {
  const [severity, setSeverity] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 12;

  const [data, setData] = useState({
    items: [],
    total: 0,
    page: 1,
    total_pages: 1,
    counts: { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0, open_count: 0, total: 0 },
  });
  const [thresholds, setThresholds] = useState(null);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState('');

  const loadSecurityData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, page_size: pageSize };
      if (severity) params.severity = severity;
      if (statusFilter) params.status = statusFilter;
      if (search.trim()) params.search = search.trim();

      const [evRes, thRes] = await Promise.all([
        api.get('/security/events', { params }),
        api.get('/security/thresholds'),
      ]);
      setData(evRes.data);
      setThresholds(thRes.data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load security monitoring events.');
    } finally {
      setLoading(false);
    }
  }, [severity, statusFilter, search, page]);

  useEffect(() => {
    loadSecurityData();
  }, [loadSecurityData]);

  const handleRunScan = async () => {
    setScanning(true);
    try {
      const res = await api.post('/security/evaluate');
      if (onToast) onToast(res.data?.message || 'Security detection scan complete');
      loadSecurityData();
    } catch (err) {
      if (onToast) onToast(err.response?.data?.detail || 'Failed to run detection scan', 'error');
    } finally {
      setScanning(false);
    }
  };

  const handleUpdateStatus = async (ev, nextStatus) => {
    try {
      await api.patch(`/security/events/${ev.id}/status`, { status: nextStatus });
      if (onToast) onToast(`Event marked ${nextStatus}`);
      loadSecurityData();
    } catch (err) {
      if (onToast) onToast(err.response?.data?.detail || 'Could not update event status', 'error');
    }
  };

  const getSeverityBadge = (sev = 'LOW') => {
    const s = sev.toUpperCase();
    if (s === 'CRITICAL' || s === 'HIGH') return 'rose';
    if (s === 'MEDIUM') return 'amber';
    return 'blue';
  };

  const counts = data.counts || {};

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#166534]/12">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#15803D]">
            Explainable Threat Rules
          </p>
          <h1 id="workspace-view-heading" tabIndex={-1} className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-[#101722] mt-0.5 focus:outline-none">
            Security Center &amp; Suspicious Activity Detection
          </h1>
          <p className="text-sm text-[#344256] mt-1">
            Rolling-window rule detection persisted in PostgreSQL with deduplication and admin triage controls
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            icon={ScanSearch}
            onClick={handleRunScan}
            isLoading={scanning}
          >
            Run Detection Scan
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={RefreshCw}
            onClick={loadSecurityData}
            isLoading={loading}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Severity Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { key: 'CRITICAL', label: 'Critical Alerts', variant: 'rose' },
          { key: 'HIGH', label: 'High Severity', variant: 'rose' },
          { key: 'MEDIUM', label: 'Medium Severity', variant: 'amber' },
          { key: 'LOW', label: 'Low Severity', variant: 'blue' },
        ].map((card) => (
          <div key={card.key} className="bg-white rounded-2xl p-4 border border-slate-200/80">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-500">{card.label}</span>
              <Badge variant={card.variant}>{card.key}</Badge>
            </div>
            <div className="text-2xl font-semibold text-slate-900">{counts[card.key] ?? 0}</div>
          </div>
        ))}
      </div>

      {/* Active Threshold Configuration Info */}
      {thresholds && (
        <div className="bg-[#F0FDF4] border border-[#DCFCE7] rounded-2xl px-4 py-3 text-[11px] text-[#166534] flex flex-wrap gap-x-5 gap-y-1">
          <span className="font-semibold">Active Detection Rules ({thresholds.window_seconds}s rolling window):</span>
          <span>Failed Logins &ge; {thresholds.failed_login_threshold}</span>
          <span>Unauthorized File Access &ge; {thresholds.unauthorized_access_threshold}</span>
          <span>Invalid Share Probes &ge; {thresholds.invalid_share_probe_threshold}</span>
          <span>Download Burst &ge; {thresholds.download_burst_threshold}</span>
          <span>Permission Changes &ge; {thresholds.permission_change_threshold}</span>
          <span>Multi-IP Access &ge; {thresholds.account_distinct_ip_threshold}</span>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search event type, user, IP, detection reason..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-[#15803D]"
          />
        </div>

        <select
          value={severity}
          onChange={(e) => {
            setSeverity(e.target.value);
            setPage(1);
          }}
          aria-label="Filter security events by severity"
          className="text-xs border border-slate-200 rounded-xl px-3 py-2 bg-white text-slate-700 focus:outline-none focus:border-[#15803D]"
        >
          <option value="">All Severities</option>
          <option value="CRITICAL">CRITICAL</option>
          <option value="HIGH">HIGH</option>
          <option value="MEDIUM">MEDIUM</option>
          <option value="LOW">LOW</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter security events by status"
          className="text-xs border border-slate-200 rounded-xl px-3 py-2 bg-white text-slate-700 focus:outline-none focus:border-[#15803D]"
        >
          <option value="">All Statuses</option>
          <option value="OPEN">OPEN</option>
          <option value="ACKNOWLEDGED">ACKNOWLEDGED</option>
          <option value="RESOLVED">RESOLVED</option>
        </select>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Security Events Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50/80 border-b border-slate-100 text-slate-500 font-medium">
              <tr>
                <th className="py-3 pl-5 pr-3">Severity &amp; Rule</th>
                <th className="py-3 px-3">User / IP</th>
                <th className="py-3 px-3">Reason for Detection</th>
                <th className="py-3 px-3 text-center">Hits</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3">Last Seen</th>
                <th className="py-3 pr-5 pl-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && data.items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    Loading security monitoring events...
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    <ShieldAlert className="w-6 h-6 text-slate-300 mx-auto mb-2" />
                    No suspicious activity events matching current filters.
                  </td>
                </tr>
              ) : (
                data.items.map((ev) => (
                  <tr key={ev.id} className="hover:bg-[#F0FDF4]/40 transition-colors">
                    <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                      <div className="flex flex-col gap-1">
                        <Badge variant={getSeverityBadge(ev.severity)}>{ev.severity}</Badge>
                        <span className="font-semibold text-slate-800">{ev.event_type}</span>
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-medium text-slate-800">{ev.username || 'Anonymous'}</div>
                      <div className="text-[11px] font-mono text-slate-400">{ev.ip_address || '—'}</div>
                    </td>
                    <td className="py-3 px-3 text-slate-600 max-w-xs">
                      <div className="font-medium text-slate-700">{ev.description}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{ev.detection_reason}</div>
                    </td>
                    <td className="py-3 px-3 text-center font-mono font-semibold text-slate-700">
                      {ev.occurrence_count}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <Badge variant={ev.status === 'OPEN' ? 'rose' : ev.status === 'ACKNOWLEDGED' ? 'amber' : 'green'}>
                        {ev.status}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 text-slate-400 whitespace-nowrap">
                      {ev.last_seen_at ? new Date(ev.last_seen_at).toLocaleString() : 'Recent'}
                    </td>
                    <td className="py-3 pr-5 pl-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {ev.status === 'OPEN' && (
                          <button
                            type="button"
                            onClick={() => handleUpdateStatus(ev, 'ACKNOWLEDGED')}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium"
                          >
                            <Eye className="w-3 h-3" /> Ack
                          </button>
                        )}
                        {ev.status !== 'RESOLVED' && (
                          <button
                            type="button"
                            onClick={() => handleUpdateStatus(ev, 'RESOLVED')}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] hover:bg-[#DCFCE7] text-[#166534] font-medium"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Resolve
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 bg-slate-50/40">
          <span>
            Page {data.page} of {data.total_pages} ({data.total} total)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={data.page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Previous
            </button>
            <button
              type="button"
              disabled={data.page >= data.total_pages || loading}
              onClick={() => setPage((p) => Math.min(data.total_pages, p + 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 disabled:opacity-40"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
