import React, { useState, useEffect, useCallback } from 'react';
import {
  Bell,
  CheckCheck,
  Check,
  ShieldAlert,
  RefreshCw,
  Search,
  ChevronLeft,
  ChevronRight,
  AlertTriangle
} from 'lucide-react';
import api from '../../services/api';
import { Badge } from '../ui/ProgressBar';
import { Button } from '../ui/Button';
import { isAdminRole } from '../../utils/seo';

const NOTIFICATION_TYPES = [
  { value: '', label: 'All Notification Types' },
  { value: 'FILE_SHARED', label: 'FILE_SHARED' },
  { value: 'SHARE_INVITATION', label: 'SHARE_INVITATION' },
  { value: 'PERMISSION_CHANGED', label: 'PERMISSION_CHANGED' },
  { value: 'SHARE_REVOKED', label: 'SHARE_REVOKED' },
  { value: 'UPLOAD_COMPLETED', label: 'UPLOAD_COMPLETED' },
  { value: 'ACCOUNT_ACTIVITY', label: 'ACCOUNT_ACTIVITY' },
  { value: 'SUSPICIOUS_LOGIN', label: 'SUSPICIOUS_LOGIN' },
  { value: 'SECURITY_WARNING', label: 'SECURITY_WARNING' },
  { value: 'ADMIN_ALERT', label: 'ADMIN_ALERT' },
  { value: 'SHARE_EXPIRING', label: 'SHARE_EXPIRING' },
];

export const NotificationsView = ({ currentUser, onUnreadCountChange, onToast }) => {
  const isAdmin = isAdminRole(currentUser);
  const [viewMode, setViewMode] = useState('mine'); // 'mine' | 'admin-security'
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [typeFilter, setTypeFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 12;

  const [data, setData] = useState({
    items: [],
    total: 0,
    unread_count: 0,
    page: 1,
    total_pages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const endpoint =
        viewMode === 'admin-security' && isAdmin ? '/notifications/admin/security' : '/notifications';
      const params = { page, page_size: pageSize };
      if (viewMode === 'mine' && unreadOnly) params.unread_only = true;
      if (typeFilter) params.notification_type = typeFilter;
      if (search.trim()) params.search = search.trim();

      const res = await api.get(endpoint, { params });
      setData(res.data);
      if (viewMode === 'mine' && onUnreadCountChange) {
        onUnreadCountChange(res.data.unread_count ?? 0);
      }
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [viewMode, isAdmin, unreadOnly, typeFilter, search, page, onUnreadCountChange]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleMarkRead = async (notif) => {
    if (notif.is_read) return;
    try {
      await api.patch(`/notifications/${notif.id}/read`);
      loadNotifications();
    } catch (err) {
      if (onToast) onToast(err.response?.data?.detail || 'Could not mark notification read', 'error');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      if (onToast) onToast('All notifications marked as read');
      loadNotifications();
    } catch (err) {
      if (onToast) onToast(err.response?.data?.detail || 'Failed to mark all as read', 'error');
    }
  };

  const getSeverityBadge = (sev = 'INFO') => {
    const s = sev.toUpperCase();
    if (s === 'CRITICAL' || s === 'HIGH') return 'rose';
    if (s === 'MEDIUM') return 'amber';
    if (s === 'LOW') return 'blue';
    return 'green';
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#191A23]/12">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#191A23]">
            Event Dispatch &amp; Security Alerts
          </p>
          <h1 id="workspace-view-heading" tabIndex={-1} className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-[#101722] mt-0.5 focus:outline-none">
            Notifications &amp; Security Alerts
          </h1>
          <p className="text-sm text-[#344256] mt-1">
            {viewMode === 'admin-security' && isAdmin
              ? 'System-wide security alerts and suspicious login/access notifications'
              : 'In-app file shares, expiration reminders, uploads, and account security alerts'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
              <button
                type="button"
                onClick={() => {
                  setViewMode('mine');
                  setPage(1);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                  viewMode === 'mine' ? 'bg-[#B9FF66] text-[#191A23] font-semibold' : 'text-slate-600'
                }`}
              >
                My Notifications
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode('admin-security');
                  setPage(1);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                  viewMode === 'admin-security'
                    ? 'bg-[#B9FF66] text-[#191A23] font-semibold'
                    : 'text-slate-600'
                }`}
              >
                System Security Alerts
              </button>
            </div>
          )}

          {viewMode === 'mine' && (
            <Button
              variant="secondary"
              size="sm"
              icon={CheckCheck}
              onClick={handleMarkAllRead}
              disabled={!data.unread_count}
            >
              Mark All Read ({data.unread_count})
            </Button>
          )}

          <Button
            variant="secondary"
            size="sm"
            icon={RefreshCw}
            onClick={loadNotifications}
            isLoading={loading}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search notification title, details, or resource..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-[#191A23]"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter notifications by type"
          className="text-xs border border-slate-200 rounded-xl px-3 py-2 bg-white text-slate-700 focus:outline-none focus:border-[#191A23]"
        >
          {NOTIFICATION_TYPES.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        {viewMode === 'mine' && (
          <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={unreadOnly}
              onChange={(e) => {
                setUnreadOnly(e.target.checked);
                setPage(1);
              }}
              className="rounded border-slate-300 text-[#191A23] focus:ring-[#191A23]"
            />
            <span>Unread Only</span>
          </label>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Uncongested Claymorphic Notification Cards */}
      <div className="space-y-3">
        {loading && data.items.length === 0 ? (
          <div className="glass-panel rounded-2xl p-10 text-center text-xs text-slate-400">Loading notifications...</div>
        ) : data.items.length === 0 ? (
          <div className="glass-panel rounded-2xl p-10 text-center space-y-2">
            <Bell className="w-7 h-7 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-600">No notifications found</p>
            <p className="text-xs text-slate-400">
              {unreadOnly ? 'All notifications are currently marked as read.' : 'Real file and security notifications will appear here.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {data.items.map((n) => {
              const isHigh = n.severity === 'CRITICAL' || n.severity === 'HIGH';
              return (
                <div
                  key={n.id}
                  className={`glass-panel rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all duration-150 ${
                    !n.is_read ? '!border-l-4 !border-l-[#B9FF66]' : 'opacity-90'
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 mt-0.5 border ${
                        isHigh
                          ? 'bg-rose-50 text-rose-600 border-rose-200'
                          : 'bg-[#B9FF66] text-[#191A23] border-[#191A23]/20'
                      }`}
                    >
                      {isHigh ? (
                        <ShieldAlert className="w-5 h-5" />
                      ) : (
                        <Bell className="w-4 h-4" />
                      )}
                    </div>

                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {!n.is_read && (
                          <span className="w-2 h-2 rounded-full bg-[#B9FF66] border border-[#191A23] inline-block" title="Unread" />
                        )}
                        <span className="text-sm font-bold text-[#191A23]">{n.title}</span>
                        <Badge variant={getSeverityBadge(n.severity)}>{n.notification_type}</Badge>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{n.description}</p>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 font-mono">
                        <span>{n.created_at ? new Date(n.created_at).toLocaleString() : 'Recent'}</span>
                        {n.resource && <span className="truncate max-w-sm">Resource: {n.resource}</span>}
                      </div>
                    </div>
                  </div>

                  {viewMode === 'mine' && (
                    <div className="shrink-0">
                      {n.is_read ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 px-3 py-1.5 rounded-xl bg-[#F3F3F3]">
                          <Check className="w-3.5 h-3.5" /> Read
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleMarkRead(n)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#191A23] bg-[#F3F3F3] hover:bg-[#B9FF66] px-3.5 py-2 rounded-xl border border-[#191A23]/20 transition-colors"
                        >
                          <Check className="w-3.5 h-3.5" /> Mark Read
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="glass-panel rounded-2xl px-5 py-3.5 flex items-center justify-between text-xs text-slate-600">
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
