import React from 'react';
import {
  UploadCloud,
  Download,
  Share2,
  Trash2,
  LogIn,
  UserPlus,
  Clock,
  Activity,
  Bell,
  ShieldAlert,
  ArrowRight,
} from 'lucide-react';
import { Badge } from '../ui/ProgressBar';
import { isAdminRole } from '../../utils/seo';

export const RecentActivityList = ({
  activities,
  notifications = [],
  userRole = 'User',
  onOpenNotifications,
  onOpenActivities,
  onOpenSecurityCenter,
}) => {
  const getActionConfig = (action = '') => {
    switch (action.toUpperCase()) {
      case 'UPLOAD':
      case 'FILE_UPLOADED':
        return { icon: UploadCloud, color: 'text-[#15803D] bg-[#DCFCE7]' };
      case 'DOWNLOAD':
      case 'FILE_DOWNLOADED':
      case 'FILE_ACCESSED':
        return { icon: Download, color: 'text-[#166534] bg-[#DCFCE7]' };
      case 'SHARE':
      case 'FILE_SHARED':
      case 'PERMISSION_UPDATED':
        return { icon: Share2, color: 'text-[#15803D] bg-[#DCFCE7]' };
      case 'DELETE':
      case 'FILE_DELETED':
      case 'LOGIN_FAILED':
      case 'UNAUTHORIZED_ACCESS':
      case 'SHARE_REVOKED':
        return { icon: Trash2, color: 'text-rose-700 bg-rose-50' };
      case 'LOGIN':
      case 'LOGIN_SUCCESS':
        return { icon: LogIn, color: 'text-[#166534] bg-[#DCFCE7]/70' };
      case 'REGISTER':
        return { icon: UserPlus, color: 'text-[#15803D] bg-[#DCFCE7]' };
      default:
        return { icon: Activity, color: 'text-[#344256] bg-[#F7F8FA]' };
    }
  };

  const formatTime = (ts) => {
    if (!ts) return 'Recent';
    return new Date(ts).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="space-y-4">
      {/* Recent Activity Card */}
      <div className="glass-panel rounded-2xl p-5">
        <div className="flex items-center justify-between pb-3 border-b border-[#166534]/12 mb-3.5">
          <div>
            <h2 className="font-serif text-base font-semibold text-[#101722]">Recent Activity</h2>
            <p className="text-[11px] text-[#344256]/75">Recorded account operations</p>
          </div>
          {onOpenActivities && (
            <button
              type="button"
              onClick={onOpenActivities}
              className="text-xs font-semibold text-[#15803D] hover:text-[#166534] inline-flex items-center gap-1"
            >
              Timeline <ArrowRight className="w-3 h-3" aria-hidden="true" />
            </button>
          )}
        </div>

        {!activities || activities.length === 0 ? (
          <div className="py-6 text-center">
            <Clock className="w-6 h-6 text-[#344256]/35 mx-auto mb-2" aria-hidden="true" />
            <p className="text-xs text-[#344256]">No activity recorded yet</p>
          </div>
        ) : (
          <div className="space-y-3">
            {activities.slice(0, 5).map((act) => {
              const { icon: Icon, color } = getActionConfig(act.action);
              return (
                <div key={act.id} className="flex items-start gap-3">
                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${color}`}>
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-[#101722] truncate leading-snug">
                      {act.details || act.action}
                    </p>
                    <span className="text-[10px] font-mono text-[#344256]/70">
                      {formatTime(act.timestamp)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Recent Notifications / Security Snapshot */}
      <div className="glass-panel rounded-2xl p-5">
        <div className="flex items-center justify-between pb-3 border-b border-[#166534]/12 mb-3.5">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
            <h2 className="font-serif text-base font-semibold text-[#101722]">Recent Alerts</h2>
          </div>
          {onOpenNotifications && (
            <button
              type="button"
              onClick={onOpenNotifications}
              className="text-xs font-semibold text-[#15803D] hover:text-[#166534]"
            >
              Center
            </button>
          )}
        </div>

        {notifications && notifications.length > 0 ? (
          <div className="space-y-2.5">
            {notifications.slice(0, 3).map((n) => (
              <div
                key={n.id}
                className={`p-3 rounded-xl border ${
                  !n.is_read
                    ? 'bg-[#DCFCE7]/40 border-[#15803D]/25'
                    : 'bg-white/60 border-[#E5E7EB]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#101722] truncate">{n.title}</p>
                  <Badge variant={n.severity === 'HIGH' || n.severity === 'CRITICAL' ? 'rose' : 'green'}>
                    {n.severity}
                  </Badge>
                </div>
                <p className="text-[11px] text-[#344256] mt-1 line-clamp-2">{n.description}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[#344256] py-3 text-center">No recent notifications.</p>
        )}

        {isAdminRole({ role: userRole }) && onOpenSecurityCenter && (
          <button
            type="button"
            onClick={onOpenSecurityCenter}
            className="mt-3 w-full py-2 px-3 rounded-xl bg-[#0B2418] text-[#DCFCE7] hover:bg-[#166534] text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors"
          >
            <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
            Open Security Center
          </button>
        )}
      </div>
    </div>
  );
};
