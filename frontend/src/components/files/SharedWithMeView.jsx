import React from 'react';
import { Download, Info, Lock, Users, Clock, File as GenericFile } from 'lucide-react';
import { Badge } from '../ui/ProgressBar';

export const SharedWithMeView = ({ items, loading, onDownload, onViewDetails }) => {
  const formatBytes = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Shared with Me
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Files shared directly with your account by teammates
        </p>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center text-xs text-slate-400">
          Loading shared files...
        </div>
      ) : !items || items.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center animate-fade-in">
          <div className="w-12 h-12 rounded-2xl bg-[#DCFCE7]/70 text-[#15803D] flex items-center justify-center mx-auto mb-3">
            <Users className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-semibold text-slate-900">No shared files yet</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
            When another user shares a file with your email address, it will appear here.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/50 text-xs font-medium text-slate-500">
                  <th className="py-3 pl-5 pr-4">File</th>
                  <th className="py-3 px-4 hidden sm:table-cell">Shared By</th>
                  <th className="py-3 px-4">Access</th>
                  <th className="py-3 px-4 hidden md:table-cell">Expires</th>
                  <th className="py-3 pr-5 pl-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                  <tr
                    key={item.permission_id}
                    className="hover:bg-[#F0FDF4]/50 transition-colors duration-150"
                  >
                    <td className="py-3.5 pl-5 pr-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-[#DCFCE7]/60 text-[#15803D] flex items-center justify-center shrink-0">
                          <GenericFile className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => onViewDetails(item.file)}
                            className="font-medium text-slate-800 hover:text-[#15803D] truncate block max-w-[180px] sm:max-w-xs text-left"
                          >
                            {item.file.original_name}
                          </button>
                          <div className="flex items-center gap-2 text-[11px] text-slate-400">
                            <span>{formatBytes(item.file.file_size_bytes)}</span>
                            {item.file.is_encrypted && (
                              <span className="inline-flex items-center gap-0.5 text-[#15803D] font-medium">
                                <Lock className="w-2.5 h-2.5" /> AES-256
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 hidden sm:table-cell">
                      <div className="text-xs font-medium text-slate-800">
                        {item.shared_by_name}
                      </div>
                      <div className="text-[11px] text-slate-400">{item.shared_by_email}</div>
                    </td>

                    <td className="py-3.5 px-4">
                      <Badge variant={item.access_level === 'editor' ? 'green' : 'gray'}>
                        {item.access_level}
                      </Badge>
                    </td>

                    <td className="py-3.5 px-4 text-xs text-slate-500 hidden md:table-cell">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        {item.expires_at
                          ? new Date(item.expires_at).toLocaleDateString()
                          : 'Never'}
                      </span>
                    </td>

                    <td className="py-3.5 pr-5 pl-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          title="Download"
                          onClick={() => onDownload(item.file)}
                          className="p-1.5 text-slate-400 hover:text-[#15803D] hover:bg-[#DCFCE7]/70 rounded-lg transition-colors"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          title="Details"
                          onClick={() => onViewDetails(item.file)}
                          className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                        >
                          <Info className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
