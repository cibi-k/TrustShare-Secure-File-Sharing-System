import React, { useState, useEffect, useCallback } from 'react';
import {
  HardDrive,
  Cloud,
  Database,
  RefreshCw,
  FileText,
  TrendingUp,
  AlertTriangle
} from 'lucide-react';
import api from '../../services/api';
import { Badge, ProgressBar } from '../ui/ProgressBar';
import { Button } from '../ui/Button';

export const StorageAnalyticsView = () => {
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (dateFrom) params.date_from = dateFrom;
      if (dateTo) params.date_to = dateTo;
      const res = await api.get('/analytics/storage', { params });
      setAnalytics(res.data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load storage analytics.');
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const formatBytes = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  const dbSum = analytics?.database_estimated_summary || {};
  const s3Info = analytics?.aws_s3_info || {};
  const categories = analytics?.storage_by_category || [];
  const maxCatBytes = Math.max(1, ...categories.map((c) => c.bytes || 0));
  const trends = (analytics?.upload_download_trends || []).slice(-10);
  const maxTrend = Math.max(1, ...trends.map((t) => Math.max(t.uploads || 0, t.downloads || 0)));

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#166534]/12">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#15803D]">
            Capacity &amp; Cloud Custody
          </p>
          <h1 id="workspace-view-heading" tabIndex={-1} className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-[#101722] mt-0.5 focus:outline-none">
            Storage Analytics &amp; Usage Monitoring
          </h1>
          <p className="text-sm text-[#344256] mt-1">
            PostgreSQL quota and category analytics paired transparently with live AWS S3 bucket object metrics
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="Analytics start date"
            className="text-xs border border-slate-200 rounded-xl px-3 py-1.5 text-slate-700 focus:outline-none focus:border-[#15803D]"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="Analytics end date"
            className="text-xs border border-slate-200 rounded-xl px-3 py-1.5 text-slate-700 focus:outline-none focus:border-[#15803D]"
          />
          <Button
            variant="secondary"
            size="sm"
            icon={RefreshCw}
            onClick={loadAnalytics}
            isLoading={loading}
          >
            Refresh
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Capacity KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Total Capacity</span>
            <HardDrive className="w-4 h-4 text-[#15803D]" />
          </div>
          <div className="text-2xl font-semibold text-slate-900">{formatBytes(dbSum.total_capacity_bytes)}</div>
          <p className="text-[11px] text-slate-400 mt-1">Across {dbSum.total_users ?? 0} account quotas</p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Total Used (DB Metadata)</span>
            <Database className="w-4 h-4 text-[#15803D]" />
          </div>
          <div className="text-2xl font-semibold text-slate-900">{formatBytes(dbSum.total_used_bytes)}</div>
          <ProgressBar progress={dbSum.utilization_percentage || 0} className="mt-2" />
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Available Storage</span>
            <HardDrive className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-semibold text-[#15803D]">{formatBytes(dbSum.available_bytes)}</div>
          <p className="text-[11px] text-slate-400 mt-1">{dbSum.utilization_percentage ?? 0}% overall quota used</p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Active Stored Files</span>
            <FileText className="w-4 h-4 text-[#15803D]" />
          </div>
          <div className="text-2xl font-semibold text-slate-900">{dbSum.total_stored_files ?? 0}</div>
          <p className="text-[11px] text-slate-400 mt-1">In Trash: {dbSum.trashed_files_count ?? 0}</p>
        </div>
      </div>

      {/* Live AWS S3 vs PostgreSQL Estimate Card */}
      <div className="bg-[#F0FDF4] rounded-2xl border border-[#BBF7D0] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Cloud className="w-4 h-4 text-[#15803D]" />
            <h2 className="text-sm font-semibold text-[#166534]">
              Live AWS S3 Bucket Inspection vs PostgreSQL Metadata
            </h2>
            <Badge variant={s3Info.status === 'connected' ? 'green' : 'amber'}>
              S3: {s3Info.status || 'checking'}
            </Badge>
          </div>
          <p className="text-xs text-slate-600">
            Bucket: <span className="font-mono font-medium">{s3Info.bucket || 'Not configured'}</span> ({s3Info.region}) · Prefix:{' '}
            <span className="font-mono">{s3Info.prefix || '/'}</span> · Auth: {s3Info.auth_mode}
          </p>
          <p className="text-[11px] text-slate-500">{s3Info.note}</p>
        </div>

        <div className="flex items-center gap-6 shrink-0 bg-white px-4 py-3 rounded-xl border border-[#DCFCE7]">
          <div>
            <span className="text-[11px] text-slate-400 block">Live S3 Objects</span>
            <span className="text-lg font-semibold text-slate-900">
              {s3Info.live_object_count !== null && s3Info.live_object_count !== undefined
                ? s3Info.live_object_count
                : 'N/A'}
            </span>
          </div>
          <div className="h-8 w-px bg-slate-200" />
          <div>
            <span className="text-[11px] text-slate-400 block">Live S3 Encrypted Bytes</span>
            <span className="text-lg font-semibold text-[#15803D]">
              {s3Info.live_encrypted_bytes !== null && s3Info.live_encrypted_bytes !== undefined
                ? formatBytes(s3Info.live_encrypted_bytes)
                : 'N/A'}
            </span>
          </div>
        </div>
      </div>

      {/* Category Chart & Upload/Download Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Storage by File Category</h2>
          <div className="space-y-3">
            {categories.map((c) => (
              <div key={c.category} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="capitalize font-medium text-slate-700">
                    {c.category} ({c.count} files)
                  </span>
                  <span className="font-mono text-slate-500">{formatBytes(c.bytes)}</span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#15803D] rounded-full transition-all"
                    style={{ width: `${c.bytes > 0 ? Math.max(4, Math.round((c.bytes / maxCatBytes) * 100)) : 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#15803D]" />
            <span>Upload &amp; Download Activity Trends</span>
          </h2>
          {trends.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">No upload/download trend events in selected range.</p>
          ) : (
            <div className="space-y-3">
              {trends.map((t) => (
                <div key={t.date} className="space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-600">
                    <span className="font-mono">{t.date}</span>
                    <span>{t.uploads} uploads · {t.downloads} downloads</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#15803D] rounded-full"
                        style={{ width: `${t.uploads > 0 ? Math.max(6, Math.round((t.uploads / maxTrend) * 100)) : 0}%` }}
                      />
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-sky-500 rounded-full"
                        style={{ width: `${t.downloads > 0 ? Math.max(6, Math.round((t.downloads / maxTrend) * 100)) : 0}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* User Storage Usage Table & Largest Files Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="text-sm font-semibold text-slate-900">Storage Usage by User</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-100 text-slate-500">
                <tr>
                  <th className="py-2.5 pl-5 pr-2">User</th>
                  <th className="py-2.5 px-2 text-right">Files</th>
                  <th className="py-2.5 pr-5 pl-2">Quota Utilization</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(analytics?.storage_by_user || []).map((u) => (
                  <tr key={u.user_id}>
                    <td className="py-2.5 pl-5 pr-2">
                      <div className="font-medium text-slate-800">{u.email}</div>
                      <div className="text-[11px] text-slate-400">{u.role}</div>
                    </td>
                    <td className="py-2.5 px-2 text-right text-slate-600">{u.file_count}</td>
                    <td className="py-2.5 pr-5 pl-2 min-w-[160px]">
                      <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                        <span>{formatBytes(u.used_bytes)}</span>
                        <span>{u.used_percentage}%</span>
                      </div>
                      <ProgressBar progress={u.used_percentage} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="text-sm font-semibold text-slate-900">Largest Stored Files</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-100 text-slate-500">
                <tr>
                  <th className="py-2.5 pl-5 pr-2">File</th>
                  <th className="py-2.5 px-2">Owner</th>
                  <th className="py-2.5 px-2">Vault</th>
                  <th className="py-2.5 pr-5 pl-2 text-right">Size</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(analytics?.largest_files || []).length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-400">
                      No stored files recorded yet.
                    </td>
                  </tr>
                ) : (
                  (analytics?.largest_files || []).map((f) => (
                    <tr key={f.id}>
                      <td className="py-2.5 pl-5 pr-2 font-medium text-slate-800 max-w-[160px] truncate">
                        {f.original_name}
                      </td>
                      <td className="py-2.5 px-2 text-slate-500 truncate max-w-[130px]">{f.owner_email}</td>
                      <td className="py-2.5 px-2">
                        <Badge variant={f.storage_provider === 's3' ? 'green' : 'gray'}>
                          {(f.storage_provider || 'local').toUpperCase()}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-5 pl-2 text-right font-mono text-slate-700 whitespace-nowrap">
                        {formatBytes(f.file_size_bytes)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
