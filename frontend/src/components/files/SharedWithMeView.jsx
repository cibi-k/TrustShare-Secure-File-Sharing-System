import React from 'react';
import { Download, Info, Lock, Users, Clock, Eye, File as GenericFile } from 'lucide-react';
import { Badge } from '../ui/ProgressBar';
import { EditorialHeading } from '../ui/EditorialHeading';
import { SkeletonCard } from '../ui/SkeletonCard';

export const SharedWithMeView = ({ items, loading, onDownload, onPreview, onViewDetails, headingId }) => {
  const formatBytes = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  return (
    <div className="space-y-6">
      <EditorialHeading
        headingId={headingId}
        kicker="Controlled Collaboration"
        title="Shared With Me"
        subtitle="Encrypted files explicitly shared with your account by teammates under viewer or editor policies."
      />

      {loading ? (
        <SkeletonCard rows={4} label="Loading shared files..." />
      ) : !items || items.length === 0 ? (
        <div className="glass-panel rounded-2xl p-12 text-center animate-fade-in">
          <div className="w-12 h-12 rounded-2xl bg-[#DCFCE7] text-[#15803D] flex items-center justify-center mx-auto mb-3">
            <Users className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="font-serif text-lg font-semibold text-[#101722]">No shared files yet</h2>
          <p className="text-xs text-[#344256] mt-1 max-w-xs mx-auto">
            When another user grants your email address access to a vault object, it appears here automatically.
          </p>
        </div>
      ) : (
        <div className="glass-panel rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="visually-hidden">Files shared with your account</caption>
              <thead>
                <tr className="border-b border-[#166534]/12 bg-[#DCFCE7]/25 text-[11px] font-semibold uppercase tracking-wider text-[#344256]">
                  <th scope="col" className="py-3 pl-5 pr-4">File</th>
                  <th scope="col" className="py-3 px-4 hidden sm:table-cell">Shared By</th>
                  <th scope="col" className="py-3 px-4">Access</th>
                  <th scope="col" className="py-3 px-4 hidden md:table-cell">Expires</th>
                  <th scope="col" className="py-3 pr-5 pl-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]/70">
                {items.map((item) => (
                  <tr
                    key={item.permission_id}
                    className="hover:bg-[#DCFCE7]/30 transition-colors duration-150"
                  >
                    <td className="py-3.5 pl-5 pr-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-[#DCFCE7] text-[#15803D] flex items-center justify-center shrink-0">
                          <GenericFile className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => onViewDetails(item.file)}
                            className="font-medium text-[#101722] hover:text-[#15803D] truncate block max-w-[180px] sm:max-w-xs text-left"
                          >
                            {item.file.original_name}
                          </button>
                          <div className="flex items-center gap-2 text-[11px] text-[#344256] font-mono">
                            <span>{formatBytes(item.file.file_size_bytes)}</span>
                            {item.file.is_encrypted && (
                              <span className="inline-flex items-center gap-0.5 text-[#15803D] font-sans font-semibold">
                                <Lock className="w-2.5 h-2.5" aria-hidden="true" /> AES-256
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 hidden sm:table-cell">
                      <div className="text-xs font-medium text-[#101722]">{item.shared_by_name}</div>
                      <div className="text-[11px] text-[#344256]">{item.shared_by_email}</div>
                    </td>

                    <td className="py-3.5 px-4">
                      <Badge variant={item.access_level === 'editor' ? 'green' : 'gray'}>
                        {item.access_level}
                      </Badge>
                    </td>

                    <td className="py-3.5 px-4 text-xs text-[#344256] hidden md:table-cell font-mono">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#344256]/60" aria-hidden="true" />
                        {item.expires_at ? new Date(item.expires_at).toLocaleDateString() : 'Never'}
                      </span>
                    </td>

                    <td className="py-3.5 pr-5 pl-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {onPreview && (
                          <button
                            type="button"
                            aria-label={`Preview ${item.file.original_name}`}
                            onClick={() => onPreview(item.file)}
                            className="p-1.5 text-[#344256]/70 hover:text-[#15803D] hover:bg-[#DCFCE7]/75 rounded-lg transition-colors"
                          >
                            <Eye className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={`Download ${item.file.original_name}`}
                          onClick={() => onDownload(item.file)}
                          className="p-1.5 text-[#344256]/70 hover:text-[#15803D] hover:bg-[#DCFCE7]/75 rounded-lg transition-colors"
                        >
                          <Download className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Details for ${item.file.original_name}`}
                          onClick={() => onViewDetails(item.file)}
                          className="p-1.5 text-[#344256]/70 hover:text-[#101722] hover:bg-[#F7F8FA] rounded-lg transition-colors"
                        >
                          <Info className="w-4 h-4" aria-hidden="true" />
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
