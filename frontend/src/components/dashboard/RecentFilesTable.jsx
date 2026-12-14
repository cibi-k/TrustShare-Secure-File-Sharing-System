import React from 'react';
import {
  FileText,
  Image as ImageIcon,
  Film,
  Archive,
  Code2,
  File as GenericFile,
  Download,
  Share2,
  Trash2,
  Star,
  Info,
  UploadCloud,
  Lock,
  RotateCcw,
  Eye,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { SplitConfirmButton } from '../ui/SplitConfirmButton';

export const RecentFilesTable = ({
  files,
  onDownload,
  onPreview,
  onShare,
  onDelete,
  onRestore,
  onToggleStar,
  onViewDetails,
  onOpenUpload,
  isReadOnly = false,
  isTrashView = false,
  caption = 'Vault files and actions',
}) => {
  const getFileIcon = (mime = '', name = '') => {
    const lower = name.toLowerCase();
    if (mime.includes('image')) return <ImageIcon className="w-4 h-4 text-[#15803D]" aria-hidden="true" />;
    if (mime.includes('pdf') || mime.includes('word') || mime.includes('text') || lower.endsWith('.txt'))
      return <FileText className="w-4 h-4 text-[#166534]" aria-hidden="true" />;
    if (mime.includes('audio') || mime.includes('video'))
      return <Film className="w-4 h-4 text-[#15803D]" aria-hidden="true" />;
    if (mime.includes('zip') || mime.includes('tar') || mime.includes('rar') || lower.endsWith('.zip'))
      return <Archive className="w-4 h-4 text-[#166534]" aria-hidden="true" />;
    if (lower.endsWith('.py') || lower.endsWith('.js') || lower.endsWith('.ts') || lower.endsWith('.json'))
      return <Code2 className="w-4 h-4 text-[#15803D]" aria-hidden="true" />;
    return <GenericFile className="w-4 h-4 text-[#344256]" aria-hidden="true" />;
  };

  const formatBytes = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'Just now';
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  if (!files || files.length === 0) {
    return (
      <div className="glass-panel rounded-2xl p-10 sm:p-12 text-center animate-fade-in">
        <div className="w-12 h-12 rounded-2xl bg-[#DCFCE7] text-[#15803D] border border-[#15803D]/20 flex items-center justify-center mx-auto mb-3">
          <GenericFile className="w-5 h-5" aria-hidden="true" />
        </div>
        <h3 className="font-serif text-lg font-semibold text-[#101722]">No files in this view</h3>
        <p className="text-xs text-[#344256] mt-1 max-w-xs mx-auto leading-relaxed">
          {isReadOnly
            ? 'There are no files available in this workspace section.'
            : 'Upload an encrypted file to store, preview, verify, and share it securely.'}
        </p>
        {!isReadOnly && onOpenUpload && (
          <Button
            variant="primary"
            size="sm"
            icon={UploadCloud}
            onClick={onOpenUpload}
            className="mt-4"
          >
            Upload File
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="glass-panel rounded-2xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="visually-hidden">{caption}</caption>
          <thead>
            <tr className="border-b border-[#166534]/12 bg-[#DCFCE7]/25 text-[11px] font-semibold uppercase tracking-wider text-[#344256]">
              <th scope="col" className="py-3 pl-5 pr-4">File</th>
              <th scope="col" className="py-3 px-4">Size</th>
              <th scope="col" className="py-3 px-4 hidden sm:table-cell">Uploaded</th>
              <th scope="col" className="py-3 pr-5 pl-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB]/70">
            {files.map((file) => (
              <tr
                key={file.id}
                className="hover:bg-[#DCFCE7]/30 transition-colors duration-150 group"
              >
                <td className="py-3 pl-5 pr-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      disabled={isReadOnly}
                      onClick={() => onToggleStar(file)}
                      aria-label={
                        isReadOnly
                          ? 'Star disabled in read-only mode'
                          : file.is_starred
                          ? `Unstar ${file.original_name}`
                          : `Star ${file.original_name}`
                      }
                      className="text-[#344256]/35 hover:text-amber-500 transition-transform duration-150 hover:scale-110 p-1 disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                    >
                      <Star
                        aria-hidden="true"
                        className={`w-4 h-4 ${
                          file.is_starred ? 'text-amber-400 fill-amber-400' : ''
                        }`}
                      />
                    </button>

                    <div className="w-8 h-8 rounded-xl bg-[#DCFCE7]/75 border border-[#15803D]/15 flex items-center justify-center shrink-0">
                      {getFileIcon(file.mime_type, file.original_name)}
                    </div>

                    <button
                      type="button"
                      onClick={() => onViewDetails(file)}
                      className="truncate max-w-[140px] sm:max-w-xs text-left font-medium text-[#101722] hover:text-[#15803D] transition-colors inline-flex items-center gap-1.5"
                    >
                      <span className="truncate">{file.original_name}</span>
                      {file.is_encrypted && (
                        <Lock
                          className="w-3 h-3 text-[#15803D] shrink-0"
                          aria-label="AES-256-GCM Encrypted"
                        />
                      )}
                    </button>
                  </div>
                </td>

                <td className="py-3 px-4 font-mono text-[#344256] text-xs whitespace-nowrap">
                  {formatBytes(file.file_size_bytes)}
                </td>

                <td className="py-3 px-4 text-[#344256] text-xs hidden sm:table-cell whitespace-nowrap">
                  {formatDate(file.created_at)}
                </td>

                <td className="py-3 pr-5 pl-4 text-right whitespace-nowrap">
                  <div className="inline-flex items-center justify-end gap-1">
                    {!isTrashView && onPreview && (
                      <button
                        type="button"
                        aria-label={`Preview ${file.original_name}`}
                        onClick={() => onPreview(file)}
                        className="p-1.5 text-[#344256]/70 hover:text-[#15803D] hover:bg-[#DCFCE7]/75 rounded-lg transition-colors"
                      >
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                    {!isTrashView && (
                      <button
                        type="button"
                        aria-label={`Download ${file.original_name}`}
                        onClick={() => onDownload(file)}
                        className="p-1.5 text-[#344256]/70 hover:text-[#15803D] hover:bg-[#DCFCE7]/75 rounded-lg transition-colors"
                      >
                        <Download className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                    {!isTrashView && !isReadOnly && (
                      <button
                        type="button"
                        aria-label={`Share ${file.original_name}`}
                        onClick={() => onShare(file)}
                        className="p-1.5 text-[#344256]/70 hover:text-[#15803D] hover:bg-[#DCFCE7]/75 rounded-lg transition-colors"
                      >
                        <Share2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                    {isTrashView && !isReadOnly && onRestore && (
                      <button
                        type="button"
                        aria-label={`Restore ${file.original_name}`}
                        onClick={() => onRestore(file)}
                        className="p-1.5 text-[#344256]/70 hover:text-[#15803D] hover:bg-[#DCFCE7]/75 rounded-lg transition-colors"
                      >
                        <RotateCcw className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Inspect details of ${file.original_name}`}
                      onClick={() => onViewDetails(file)}
                      className="p-1.5 text-[#344256]/70 hover:text-[#101722] hover:bg-[#F7F8FA] rounded-lg transition-colors"
                    >
                      <Info className="w-4 h-4" aria-hidden="true" />
                    </button>
                    {!isReadOnly && (
                      <SplitConfirmButton
                        compact
                        icon={Trash2}
                        label={isTrashView ? 'Purge' : 'Trash'}
                        confirmLabel={isTrashView ? 'Delete' : 'Confirm'}
                        cancelLabel="Keep"
                        onConfirm={() => onDelete(file)}
                      />
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
