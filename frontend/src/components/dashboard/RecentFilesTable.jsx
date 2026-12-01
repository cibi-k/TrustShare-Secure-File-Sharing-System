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
  RotateCcw
} from 'lucide-react';
import { Button } from '../ui/Button';

export const RecentFilesTable = ({
  files,
  onDownload,
  onShare,
  onDelete,
  onRestore,
  onToggleStar,
  onViewDetails,
  onOpenUpload,
  isReadOnly = false,
  isTrashView = false
}) => {
  const getFileIcon = (mime = '', name = '') => {
    const lower = name.toLowerCase();
    if (mime.includes('image')) return <ImageIcon className="w-4 h-4 text-[#15803D]" />;
    if (mime.includes('pdf') || mime.includes('word') || mime.includes('text') || lower.endsWith('.txt'))
      return <FileText className="w-4 h-4 text-[#166534]" />;
    if (mime.includes('audio') || mime.includes('video'))
      return <Film className="w-4 h-4 text-[#15803D]" />;
    if (mime.includes('zip') || mime.includes('tar') || mime.includes('rar') || lower.endsWith('.zip'))
      return <Archive className="w-4 h-4 text-[#166534]" />;
    if (lower.endsWith('.py') || lower.endsWith('.js') || lower.endsWith('.ts') || lower.endsWith('.json'))
      return <Code2 className="w-4 h-4 text-[#15803D]" />;
    return <GenericFile className="w-4 h-4 text-slate-500" />;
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
    const d = new Date(dateString);
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  };

  if (!files || files.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 p-10 sm:p-12 text-center animate-fade-in">
        <div className="w-12 h-12 rounded-2xl bg-[#DCFCE7]/70 text-[#15803D] flex items-center justify-center mx-auto mb-3">
          <GenericFile className="w-5 h-5" />
        </div>
        <h3 className="text-sm font-semibold text-slate-900">No files here</h3>
        <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
          {isReadOnly
            ? 'There are no files matching this view.'
            : 'Upload a file to store and share it securely.'}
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
    <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/50 text-xs font-medium text-slate-500">
              <th className="py-3 pl-5 pr-4">Name</th>
              <th className="py-3 px-4">Size</th>
              <th className="py-3 px-4 hidden sm:table-cell">Uploaded</th>
              <th className="py-3 pr-5 pl-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {files.map((file) => (
              <tr
                key={file.id}
                className="hover:bg-[#F0FDF4]/50 transition-colors duration-150 group"
              >
                {/* File Name */}
                <td className="py-3 pl-5 pr-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      disabled={isReadOnly}
                      onClick={() => onToggleStar(file)}
                      title={isReadOnly ? 'Read-only access' : file.is_starred ? 'Unstar file' : 'Star file'}
                      className="text-slate-300 hover:text-amber-400 transition-transform duration-150 hover:scale-110 p-1 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100 shrink-0"
                    >
                      <Star
                        className={`w-4 h-4 ${
                          file.is_starred ? 'text-amber-400 fill-amber-400' : ''
                        }`}
                      />
                    </button>

                    <div className="w-8 h-8 rounded-xl bg-[#DCFCE7]/50 flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105">
                      {getFileIcon(file.mime_type, file.original_name)}
                    </div>

                    <button
                      type="button"
                      onClick={() => onViewDetails(file)}
                      className="truncate max-w-[150px] sm:max-w-xs text-left font-medium text-slate-800 hover:text-[#15803D] transition-colors inline-flex items-center gap-1.5"
                    >
                      <span className="truncate">{file.original_name}</span>
                      {file.is_encrypted && (
                        <Lock
                          className="w-3 h-3 text-[#15803D] shrink-0"
                          title="AES-256-GCM Encrypted"
                        />
                      )}
                    </button>
                  </div>
                </td>

                {/* Size */}
                <td className="py-3 px-4 text-slate-500 text-xs whitespace-nowrap">
                  {formatBytes(file.file_size_bytes)}
                </td>

                {/* Date */}
                <td className="py-3 px-4 text-slate-500 text-xs hidden sm:table-cell whitespace-nowrap">
                  {formatDate(file.created_at)}
                </td>

                {/* Actions */}
                <td className="py-3 pr-5 pl-4 text-right whitespace-nowrap">
                  <div className="inline-flex items-center justify-end gap-1">
                    {!isTrashView && (
                      <button
                        type="button"
                        title="Download"
                        onClick={() => onDownload(file)}
                        className="p-1.5 text-slate-400 hover:text-[#15803D] hover:bg-[#DCFCE7]/70 rounded-lg transition-all duration-150 hover:scale-105"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                    )}
                    {!isTrashView && !isReadOnly && (
                      <button
                        type="button"
                        title="Share"
                        onClick={() => onShare(file)}
                        className="p-1.5 text-slate-400 hover:text-[#15803D] hover:bg-[#DCFCE7]/70 rounded-lg transition-all duration-150 hover:scale-105"
                      >
                        <Share2 className="w-4 h-4" />
                      </button>
                    )}
                    {isTrashView && !isReadOnly && onRestore && (
                      <button
                        type="button"
                        title="Restore from Trash"
                        onClick={() => onRestore(file)}
                        className="p-1.5 text-slate-400 hover:text-[#15803D] hover:bg-[#DCFCE7]/70 rounded-lg transition-all duration-150 hover:scale-105"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      title="Details"
                      onClick={() => onViewDetails(file)}
                      className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-all duration-150 hover:scale-105"
                    >
                      <Info className="w-4 h-4" />
                    </button>
                    {!isReadOnly && (
                      <button
                        type="button"
                        title={isTrashView ? 'Delete Permanently' : 'Move to Trash'}
                        onClick={() => onDelete(file)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all duration-150 hover:scale-105"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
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
