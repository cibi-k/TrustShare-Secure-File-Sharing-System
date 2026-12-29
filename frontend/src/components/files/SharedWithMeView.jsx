import React, { useState } from 'react';
import {
  Download,
  Info,
  Lock,
  Users,
  Clock,
  Eye,
  File as GenericFile,
  CheckCircle2,
  AlertTriangle,
  Building2,
} from 'lucide-react';
import { Badge } from '../ui/ProgressBar';
import { Button } from '../ui/Button';
import { EditorialHeading } from '../ui/EditorialHeading';
import { SkeletonCard } from '../ui/SkeletonCard';

export const SharedWithMeView = ({
  items,
  loading,
  isExternal = false,
  onDownload,
  onPreview,
  onViewDetails,
  onAcceptInvitation,
  onDeclineInvitation,
  headingId,
}) => {
  const [filter, setFilter] = useState('all'); // 'all' | 'pending' | 'active' | 'unavailable'
  const [acceptingToken, setAcceptingToken] = useState(null);
  const [decliningToken, setDecliningToken] = useState(null);

  const formatBytes = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  const getStatusLabel = (item) => {
    if (item.status_label) return item.status_label;
    if (item.is_revoked) return 'revoked';
    if (item.is_expired) return 'expired';
    if (item.invitation_status === 'pending') return 'pending';
    return 'active';
  };

  const allItems = items || [];
  const pendingCount = allItems.filter((i) => getStatusLabel(i) === 'pending').length;
  const activeCount = allItems.filter((i) => getStatusLabel(i) === 'active').length;
  const unavailableCount = allItems.filter((i) => {
    const s = getStatusLabel(i);
    return s === 'expired' || s === 'revoked' || s === 'declined';
  }).length;

  const filteredItems = allItems.filter((item) => {
    const st = getStatusLabel(item);
    if (filter === 'pending') return st === 'pending';
    if (filter === 'active') return st === 'active';
    if (filter === 'unavailable') return st === 'expired' || st === 'revoked' || st === 'declined';
    return true;
  });

  const handleAccept = async (item) => {
    if (!onAcceptInvitation) return;
    setAcceptingToken(item.share_token);
    try {
      await onAcceptInvitation(item.share_token);
    } finally {
      setAcceptingToken(null);
    }
  };

  const handleDecline = async (item) => {
    if (!onDeclineInvitation) return;
    setDecliningToken(item.share_token);
    try {
      await onDeclineInvitation(item.share_token);
    } finally {
      setDecliningToken(null);
    }
  };

  const tabs = [
    { id: 'all', label: `All (${allItems.length})` },
    { id: 'pending', label: `Pending Invites (${pendingCount})` },
    { id: 'active', label: `Active Access (${activeCount})` },
    { id: 'unavailable', label: `Expired / Declined (${unavailableCount})` },
  ];

  return (
    <div className="space-y-6">
      <EditorialHeading
        headingId={headingId}
        kicker={isExternal ? 'External Collaborator Workspace' : 'Controlled Collaboration'}
        title={isExternal ? 'Shared With Me & Invitations' : 'Shared With Me'}
        subtitle={
          isExternal
            ? 'Invitation-scoped access to files shared with your verified email. Internal organization and private user folders remain isolated.'
            : 'Encrypted files shared with your account under viewer or editor policies.'
        }
      />

      {isExternal && (
        <div className="glass-panel rounded-2xl p-4 flex items-center gap-3 text-xs text-[#191A23] bg-[#F3F3F3]/80 border border-[#191A23]/20">
          <CheckCircle2 className="w-4 h-4 text-[#191A23] shrink-0" aria-hidden="true" />
          <span>
            External access is strictly limited to explicitly shared invitations below. Expired or revoked shares automatically lock file downloads.
          </span>
        </div>
      )}

      {allItems.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                filter === t.id
                  ? 'bg-[#B9FF66] text-[#191A23] border-[#191A23]'
                  : 'bg-white text-[#344256] border-[#E5E7EB] hover:bg-[#F3F3F3]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <SkeletonCard rows={4} label="Loading shared files..." />
      ) : filteredItems.length === 0 ? (
        <div className="glass-panel rounded-2xl p-12 text-center animate-fade-in">
          <div className="w-12 h-12 rounded-2xl bg-[#B9FF66] text-[#191A23] flex items-center justify-center mx-auto mb-3">
            <Users className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="font-serif text-lg font-semibold text-[#101722]">No shared files in this view</h2>
          <p className="text-xs text-[#344256] mt-1 max-w-xs mx-auto">
            {filter === 'all'
              ? 'When an individual user or organization sends a file-sharing invitation to your email, it appears here.'
              : 'Switch filters above to inspect other invitations or shared files.'}
          </p>
        </div>
      ) : (
        <div className="glass-panel rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="visually-hidden">Files shared with your account</caption>
              <thead>
                <tr className="border-b border-[#191A23]/12 bg-[#B9FF66]/25 text-[11px] font-semibold uppercase tracking-wider text-[#344256]">
                  <th scope="col" className="py-3 pl-5 pr-4">File</th>
                  <th scope="col" className="py-3 px-4 hidden sm:table-cell">Shared By</th>
                  <th scope="col" className="py-3 px-4">Permission &amp; Status</th>
                  <th scope="col" className="py-3 px-4 hidden md:table-cell">Expires</th>
                  <th scope="col" className="py-3 pr-5 pl-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB]/70">
                {filteredItems.map((item) => {
                  const statusLabel = getStatusLabel(item);
                  const isUnavailable = statusLabel === 'expired' || statusLabel === 'revoked';
                  const isPending = statusLabel === 'pending';

                  return (
                    <tr
                      key={item.permission_id}
                      className={`transition-colors duration-150 ${
                        isUnavailable ? 'bg-rose-50/35 opacity-80' : 'hover:bg-[#B9FF66]/30'
                      }`}
                    >
                      <td className="py-3.5 pl-5 pr-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                              isUnavailable ? 'bg-rose-100 text-rose-700' : 'bg-[#B9FF66] text-[#191A23]'
                            }`}
                          >
                            {isUnavailable ? (
                              <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                            ) : (
                              <GenericFile className="w-4 h-4" aria-hidden="true" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <button
                              type="button"
                              disabled={isUnavailable}
                              onClick={() => !isUnavailable && onViewDetails(item.file)}
                              className="font-medium text-[#101722] hover:text-[#191A23] truncate block max-w-[180px] sm:max-w-xs text-left disabled:cursor-not-allowed"
                            >
                              {item.file.original_name}
                            </button>
                            <div className="flex items-center flex-wrap gap-2 text-[11px] text-[#344256] font-mono">
                              <span>{formatBytes(item.file.file_size_bytes)}</span>
                              {item.file.is_encrypted && (
                                <span className="inline-flex items-center gap-0.5 text-[#191A23] font-sans font-semibold">
                                  <Lock className="w-2.5 h-2.5" aria-hidden="true" /> AES-256
                                </span>
                              )}
                              {item.organization_name && (
                                <span className="inline-flex items-center gap-0.5 text-[#344256] font-sans">
                                  <Building2 className="w-2.5 h-2.5" aria-hidden="true" /> {item.organization_name}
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
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge variant={item.access_level === 'editor' ? 'green' : 'gray'}>
                            {item.access_level}
                          </Badge>
                          {statusLabel === 'pending' && <Badge variant="amber">Pending</Badge>}
                          {statusLabel === 'declined' && <Badge variant="rose">Declined</Badge>}
                          {statusLabel === 'revoked' && <Badge variant="rose">Revoked</Badge>}
                          {statusLabel === 'expired' && <Badge variant="rose">Expired</Badge>}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-xs text-[#344256] hidden md:table-cell font-mono">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-[#344256]/60" aria-hidden="true" />
                          {item.expires_at ? new Date(item.expires_at).toLocaleDateString() : 'Never'}
                        </span>
                      </td>

                      <td className="py-3.5 pr-5 pl-4 text-right whitespace-nowrap">
                        {isUnavailable ? (
                          <span className="text-[11px] font-medium text-rose-700">
                            {statusLabel === 'declined'
                              ? 'Invitation declined'
                              : statusLabel === 'revoked'
                                ? 'Access revoked by owner'
                                : 'Invitation expired'}
                          </span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            {isPending && onAcceptInvitation && (
                              <Button
                                variant="primary"
                                size="sm"
                                isLoading={acceptingToken === item.share_token}
                                onClick={() => handleAccept(item)}
                              >
                                Accept Invite
                              </Button>
                            )}
                            {isPending && onDeclineInvitation && (
                              <Button
                                variant="secondary"
                                size="sm"
                                isLoading={decliningToken === item.share_token}
                                onClick={() => handleDecline(item)}
                              >
                                Decline
                              </Button>
                            )}
                            {onPreview && (
                              <button
                                type="button"
                                aria-label={`Preview ${item.file.original_name}`}
                                onClick={() => onPreview(item.file)}
                                className="p-1.5 text-[#344256]/70 hover:text-[#191A23] hover:bg-[#B9FF66]/75 rounded-lg transition-colors"
                              >
                                <Eye className="w-4 h-4" aria-hidden="true" />
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={`Download ${item.file.original_name}`}
                              onClick={() => onDownload(item.file)}
                              className="p-1.5 text-[#344256]/70 hover:text-[#191A23] hover:bg-[#B9FF66]/75 rounded-lg transition-colors"
                            >
                              <Download className="w-4 h-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Details for ${item.file.original_name}`}
                              onClick={() => onViewDetails(item.file)}
                              className="p-1.5 text-[#344256]/70 hover:text-[#101722] hover:bg-[#F3F3F3] rounded-lg transition-colors"
                            >
                              <Info className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
