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
  ExternalLink
} from 'lucide-react';

export const RecentFilesTable = ({ 
  files, 
  onDownload, 
  onShare, 
  onDelete, 
  onToggleStar, 
  onViewDetails,
  onOpenUpload 
}) => {
  const getFileIcon = (mime = '', name = '') => {
    if (mime.includes('image')) return <ImageIcon className="w-5 h-5 text-emerald-600" />;
    if (mime.includes('pdf') || mime.includes('word') || mime.includes('text') || name.endsWith('.txt')) 
      return <FileText className="w-5 h-5 text-blue-600" />;
    if (mime.includes('audio') || mime.includes('video')) 
      return <Film className="w-5 h-5 text-purple-600" />;
    if (mime.includes('zip') || mime.includes('tar') || mime.includes('rar') || name.endsWith('.zip')) 
      return <Archive className="w-5 h-5 text-amber-600" />;
    if (name.endsWith('.py') || name.endsWith('.js') || name.endsWith('.ts') || name.endsWith('.json')) 
      return <Code2 className="w-5 h-5 text-indigo-600" />;
    return <GenericFile className="w-5 h-5 text-slate-500" />;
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
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  if (!files || files.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center shadow-2xs">
        <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
          <GenericFile className="w-6 h-6 text-slate-300" />
        </div>
        <h3 className="text-base font-semibold text-slate-800">No files uploaded yet</h3>
        <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
          Start building your secure repository. Upload documents, source code, media, or archives safely.
        </p>
        <button
          onClick={onOpenUpload}
          className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-lg text-xs font-semibold shadow-xs transition-colors"
        >
          Upload Your First File
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-3.5 pl-6 pr-4">File Name</th>
              <th className="py-3.5 px-4">Size</th>
              <th className="py-3.5 px-4">Uploaded At</th>
              <th className="py-3.5 px-4">Integrity (SHA-256)</th>
              <th className="py-3.5 pr-6 pl-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {files.map((file) => (
              <tr 
                key={file.id} 
                className="hover:bg-slate-50/60 transition-colors group"
              >
                {/* Name */}
                <td className="py-3.5 pl-6 pr-4">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => onToggleStar(file)}
                      className="text-slate-300 hover:text-amber-400 transition-colors p-1"
                    >
                      <Star 
                        className={`w-4 h-4 ${file.is_starred ? 'text-amber-400 fill-amber-400' : ''}`} 
                      />
                    </button>
                    <div className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center shrink-0">
                      {getFileIcon(file.mime_type, file.original_name)}
                    </div>
                    <div className="truncate max-w-xs font-medium text-slate-800 hover:text-[#15803D] cursor-pointer" onClick={() => onViewDetails(file)}>
                      {file.original_name}
                    </div>
                  </div>
                </td>

                {/* Size */}
                <td className="py-3.5 px-4 text-slate-500 text-xs font-medium">
                  {formatBytes(file.file_size_bytes)}
                </td>

                {/* Date */}
                <td className="py-3.5 px-4 text-slate-500 text-xs">
                  {formatDate(file.created_at)}
                </td>

                {/* SHA-256 Hash Preview */}
                <td className="py-3.5 px-4">
                  <span className="font-mono text-[11px] bg-slate-100 px-2 py-0.5 rounded text-slate-600 border border-slate-200" title={file.file_hash}>
                    {file.file_hash ? `${file.file_hash.substring(0, 10)}...` : 'Verified'}
                  </span>
                </td>

                {/* Actions */}
                <td className="py-3.5 pr-6 pl-4 text-right">
                  <div className="flex items-center justify-end gap-1">
                    <button
                      title="File Details & Hash"
                      onClick={() => onViewDetails(file)}
                      className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                    >
                      <Info className="w-4 h-4" />
                    </button>
                    <button
                      title="Share File Link"
                      onClick={() => onShare(file)}
                      className="p-1.5 text-slate-400 hover:text-[#15803D] hover:bg-emerald-50 rounded-lg transition-colors"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>
                    <button
                      title="Download Secure Binary"
                      onClick={() => onDownload(file)}
                      className="p-1.5 text-slate-400 hover:text-[#15803D] hover:bg-emerald-50 rounded-lg transition-colors"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      title="Move to Trash"
                      onClick={() => onDelete(file)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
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
