import React from 'react';
import {
  UploadCloud,
  Download,
  Share2,
  Trash2,
  LogIn,
  UserPlus,
  Clock,
  Activity
} from 'lucide-react';

export const RecentActivityList = ({ activities }) => {
  const getActionConfig = (action = '') => {
    switch (action.toUpperCase()) {
      case 'UPLOAD':
      case 'FILE_UPLOADED':
        return { icon: UploadCloud, color: 'text-[#15803D] bg-[#DCFCE7]/70' };
      case 'DOWNLOAD':
      case 'FILE_DOWNLOADED':
        return { icon: Download, color: 'text-[#166534] bg-[#DCFCE7]/70' };
      case 'SHARE':
      case 'FILE_SHARED':
      case 'PERMISSION_UPDATED':
        return { icon: Share2, color: 'text-[#15803D] bg-[#DCFCE7]/70' };
      case 'DELETE':
      case 'FILE_DELETED':
      case 'LOGIN_FAILED':
      case 'UNAUTHORIZED_ACCESS':
      case 'SHARE_REVOKED':
        return { icon: Trash2, color: 'text-rose-600 bg-rose-50' };
      case 'LOGIN':
      case 'LOGIN_SUCCESS':
        return { icon: LogIn, color: 'text-[#166534] bg-[#F0FDF4]' };
      case 'REGISTER':
        return { icon: UserPlus, color: 'text-[#15803D] bg-[#DCFCE7]/70' };
      default:
        return { icon: Activity, color: 'text-slate-600 bg-slate-100' };
    }
  };

  const formatTime = (ts) => {
    if (!ts) return 'Recent';
    const date = new Date(ts);
    return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  };

  if (!activities || activities.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 text-center">
        <Clock className="w-6 h-6 text-slate-300 mx-auto mb-2" />
        <p className="text-xs text-slate-500">No recent activity</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5">
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3.5">
        <h3 className="text-sm font-semibold text-slate-900">Recent Activity</h3>
        <span className="text-[11px] text-slate-400">Latest events</span>
      </div>

      <div className="space-y-3">
        {activities.slice(0, 6).map((act) => {
          const { icon: Icon, color } = getActionConfig(act.action);
          return (
            <div key={act.id} className="flex items-start gap-3">
              <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${color}`}>
                <Icon className="w-3.5 h-3.5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-slate-700 truncate leading-snug">
                  {act.details || act.action}
                </p>
                <span className="text-[11px] text-slate-400">{formatTime(act.timestamp)}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
