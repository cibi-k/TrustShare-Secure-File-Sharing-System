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
        return { icon: UploadCloud, color: 'text-emerald-600 bg-emerald-50 border-emerald-200' };
      case 'DOWNLOAD':
        return { icon: Download, color: 'text-blue-600 bg-blue-50 border-blue-200' };
      case 'SHARE':
        return { icon: Share2, color: 'text-purple-600 bg-purple-50 border-purple-200' };
      case 'DELETE':
        return { icon: Trash2, color: 'text-rose-600 bg-rose-50 border-rose-200' };
      case 'LOGIN':
        return { icon: LogIn, color: 'text-teal-600 bg-teal-50 border-teal-200' };
      case 'REGISTER':
        return { icon: UserPlus, color: 'text-amber-600 bg-amber-50 border-amber-200' };
      default:
        return { icon: Activity, color: 'text-slate-600 bg-slate-50 border-slate-200' };
    }
  };

  const formatTime = (ts) => {
    if (!ts) return 'Recent';
    const date = new Date(ts);
    return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  };

  if (!activities || activities.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 text-center shadow-2xs">
        <Clock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
        <p className="text-xs text-slate-500">No activity logged yet.</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
        <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
          <Activity className="w-3.5 h-3.5 text-[#15803D]" />
          <span>Security Audit Trail</span>
        </h3>
        <span className="text-[10px] text-slate-400 font-medium">Real-time log</span>
      </div>

      <div className="space-y-3">
        {activities.map((act) => {
          const { icon: Icon, color } = getActionConfig(act.action);
          return (
            <div key={act.id} className="flex items-start gap-3">
              <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border mt-0.5 ${color}`}>
                <Icon className="w-3.5 h-3.5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-slate-800 truncate leading-snug">
                  {act.details || act.action}
                </p>
                <span className="text-[10px] text-slate-400">{formatTime(act.timestamp)}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
