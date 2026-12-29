import React, { useState, useRef, useEffect } from 'react';
import {
  UploadCloud,
  CheckCircle2,
  AlertCircle,
  File as FileIcon,
  X,
  Loader2,
  ShieldCheck,
  Plus,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { ProgressBar } from '../ui/ProgressBar';

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatFileType(file) {
  const name = file?.name || '';
  const ext = name.includes('.') ? name.split('.').pop().trim().toUpperCase() : '';
  const mime = (file?.type || '').toLowerCase();
  if (mime === 'application/pdf' || ext === 'PDF') return 'PDF Document';
  if (mime.startsWith('image/') || ['PNG', 'JPG', 'JPEG', 'WEBP', 'GIF', 'SVG'].includes(ext)) {
    return `${ext || 'Image'} Image`;
  }
  if (mime.startsWith('video/') || ['MP4', 'MOV', 'MKV'].includes(ext)) {
    return `${ext || 'Video'} Video`;
  }
  if (mime.startsWith('audio/') || ['MP3', 'WAV'].includes(ext)) {
    return `${ext || 'Audio'} Audio`;
  }
  if (['ZIP', 'TAR', 'GZ', '7Z', 'RAR'].includes(ext)) return `${ext} Archive`;
  if (['DOC', 'DOCX', 'TXT', 'MD'].includes(ext)) return `${ext} Document`;
  if (['XLS', 'XLSX', 'CSV'].includes(ext)) return `${ext} Spreadsheet`;
  if (['PPT', 'PPTX'].includes(ext)) return `${ext} Presentation`;
  if (ext) return `${ext} File`;
  return mime || 'Binary File';
}

const STATUS_META = {
  pending: {
    label: 'Ready',
    badgeClass: 'bg-[#DCFCE7] text-[#166534] border-[#15803D]/25',
  },
  uploading: {
    label: 'Uploading',
    badgeClass: 'bg-[#DCFCE7] text-[#15803D] border-[#15803D]/35',
  },
  done: {
    label: 'Successful',
    badgeClass: 'bg-[#166534] text-white border-[#166534]',
  },
  error: {
    label: 'Failed',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

export const UploadModal = ({
  isOpen,
  onClose,
  onUploadSuccess,
  folders,
  defaultFolderId = '',
}) => {
  const [queue, setQueue] = useState([]);
  const [folderId, setFolderId] = useState(defaultFolderId || '');
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [summaryMessage, setSummaryMessage] = useState('');
  const fileInputRef = useRef(null);
  const submittingRef = useRef(false);
  const dragDepthRef = useRef(0);

  useEffect(() => {
    if (isOpen) {
      setFolderId(defaultFolderId || '');
      setError('');
      setSummaryMessage('');
      dragDepthRef.current = 0;
      setIsDragging(false);
    }
  }, [isOpen, defaultFolderId]);

  const appendFiles = (fileList) => {
    if (submittingRef.current || uploading) return;
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;

    setQueue((prev) => {
      const existingKeys = new Set(
        prev.map((q) => `${q.file.name}:${q.file.size}:${q.file.lastModified}`)
      );
      const additions = incoming
        .filter((f) => !existingKeys.has(`${f.name}:${f.size}:${f.lastModified}`))
        .map((f, idx) => ({
          id: `${f.name}-${f.size}-${Date.now()}-${idx}`,
          file: f,
          status: 'pending', // 'pending' | 'uploading' | 'done' | 'error'
          progress: 0,
          error: '',
        }));
      return [...prev, ...additions];
    });
    setError('');
    setSummaryMessage('');
  };

  const handleFileChange = (e) => {
    appendFiles(e.target.files);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);
    if (!uploading) {
      appendFiles(e.dataTransfer?.files);
    }
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (uploading) return;
    dragDepthRef.current += 1;
    setIsDragging(true);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!uploading && !isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDropZoneKeyDown = (e) => {
    if (uploading) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInputRef.current?.click();
    }
  };

  const removeItem = (id) => {
    if (uploading || submittingRef.current) return;
    setQueue((prev) => prev.filter((item) => item.id !== id));
    setError('');
  };

  const updateItem = (id, patch) => {
    setQueue((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const handleUpload = async () => {
    if (submittingRef.current || uploading) return;

    const pendingItems = queue.filter((q) => q.status === 'pending' || q.status === 'error');
    if (pendingItems.length === 0) {
      setError('Please select at least one file to encrypt and upload.');
      return;
    }

    submittingRef.current = true;
    setUploading(true);
    setError('');
    setSummaryMessage('');

    let successCount = 0;
    let failureCount = 0;

    try {
      for (const item of pendingItems) {
        updateItem(item.id, { status: 'uploading', progress: 12, error: '' });
        const formData = new FormData();
        formData.append('file', item.file);
        if (folderId) {
          formData.append('folder_id', folderId);
        }

        try {
          await onUploadSuccess(
            formData,
            (pct) => {
              updateItem(item.id, { progress: Math.max(15, Math.min(95, pct)) });
            },
            { skipReload: true, silent: true }
          );
          updateItem(item.id, { status: 'done', progress: 100, error: '' });
          successCount += 1;
        } catch (err) {
          const msg = err?.response?.data?.detail || 'Upload failed. Please check file type or quota.';
          updateItem(item.id, { status: 'error', progress: 0, error: msg });
          failureCount += 1;
        }
      }

      await onUploadSuccess(null, null, { finalizeBatch: true, successCount, failureCount });

      if (failureCount === 0) {
        setSummaryMessage(
          successCount === 1
            ? 'Encrypted and uploaded 1 file cleanly.'
            : `Encrypted and uploaded ${successCount} files cleanly.`
        );
        setTimeout(() => {
          submittingRef.current = false;
          setUploading(false);
          setQueue([]);
          setSummaryMessage('');
          onClose();
        }, 650);
        return;
      }

      setError(
        `${successCount} succeeded, ${failureCount} failed. Fix or remove failed files before retrying.`
      );
    } finally {
      submittingRef.current = false;
      setUploading(false);
    }
  };

  const handleClose = () => {
    if (uploading || submittingRef.current) return;
    setQueue([]);
    setError('');
    setSummaryMessage('');
    onClose();
  };

  const pendingCount = queue.filter((q) => q.status !== 'done').length;
  const hasQueuedFiles = queue.length > 0;

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Upload Encrypted Files" maxWidth="max-w-lg">
      <div className="space-y-4">
        {error && (
          <div
            role="alert"
            className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-medium flex items-center gap-2 animate-fade-in"
          >
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {summaryMessage && !error && (
          <div
            role="status"
            className="p-3 bg-[#DCFCE7] border border-[#15803D]/25 rounded-xl text-xs text-[#166534] font-semibold flex items-center gap-2 animate-fade-in"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#15803D]" aria-hidden="true" />
            <span>{summaryMessage}</span>
          </div>
        )}

        {/* Centered Square / Near-Square Drop Zone */}
        <div className="flex justify-center">
          <div
            role="button"
            tabIndex={uploading ? -1 : 0}
            aria-disabled={uploading}
            aria-label="Upload drop zone. Press Enter or Space to select files, or drag and drop files here."
            onDrop={handleDrop}
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onKeyDown={handleDropZoneKeyDown}
            onClick={() => !uploading && fileInputRef.current?.click()}
            className={`group relative flex flex-col items-center justify-center text-center rounded-2xl border-2 border-dashed transition-all duration-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#DCFCE7] ${
              hasQueuedFiles
                ? 'w-full max-w-[244px] aspect-[5/4] p-4'
                : 'w-full max-w-[264px] sm:max-w-[276px] aspect-square p-5'
            } ${uploading ? 'cursor-default opacity-80' : 'cursor-pointer'} ${
              isDragging
                ? 'border-[#15803D] bg-[#DCFCE7]/75 scale-[1.02] shadow-[0_12px_30px_-10px_rgba(21,128,61,0.32)]'
                : hasQueuedFiles
                  ? 'border-[#15803D]/45 bg-[#DCFCE7]/25 hover:border-[#15803D] hover:bg-[#DCFCE7]/45'
                  : 'border-[#166534]/25 bg-gradient-to-b from-[#DCFCE7]/35 via-white to-[#DCFCE7]/20 hover:border-[#15803D] hover:bg-[#DCFCE7]/40 hover:shadow-[0_10px_28px_-14px_rgba(22,101,52,0.24)]'
            }`}
          >
            <input
              type="file"
              multiple
              ref={fileInputRef}
              onChange={handleFileChange}
              className="hidden"
              disabled={uploading}
            />

            <div
              className={`relative rounded-2xl flex items-center justify-center border transition-all duration-200 ${
                hasQueuedFiles ? 'w-12 h-12 mb-2.5' : 'w-16 h-16 mb-3.5'
              } ${
                uploading
                  ? 'bg-[#191A23] text-[#B9FF66] border-[#B9FF66]/40 shadow-lg'
                  : isDragging
                    ? 'bg-[#B9FF66] text-[#191A23] border-[#191A23] scale-110 shadow-md'
                    : 'bg-[#E9FFCC] text-[#191A23] border-[#191A23]/15 group-hover:scale-105 group-hover:bg-[#B9FF66]'
              }`}
            >
              {uploading ? (
                <>
                  <span className="animate-radar-ping absolute inset-0 rounded-2xl bg-[#B9FF66]/45" />
                  <span className="animate-orbit-sync absolute -inset-1.5 rounded-full border-2 border-[#191A23]/15 border-t-[#B9FF66] border-r-[#15803D]" />
                  <Loader2 className="w-6 h-6 animate-spin relative z-10" aria-hidden="true" />
                </>
              ) : hasQueuedFiles && !isDragging ? (
                <Plus className="w-5 h-5" aria-hidden="true" />
              ) : (
                <UploadCloud
                  className={`${hasQueuedFiles ? 'w-5 h-5' : 'w-7 h-7'} ${
                    isDragging ? 'animate-bounce' : ''
                  }`}
                  aria-hidden="true"
                />
              )}
            </div>

            <p className="text-sm font-bold text-[#191A23] leading-snug">
              {uploading
                ? 'Syncing files to vault...'
                : isDragging
                  ? 'Release to stage files'
                  : hasQueuedFiles
                    ? 'Add more files'
                    : 'Drop files here'}
            </p>
            <p className="text-xs text-[#344256] mt-1">
              or{' '}
              <span className="font-semibold text-[#15803D] group-hover:text-[#166534] underline underline-offset-2">
                browse device
              </span>
            </p>
            <div className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/90 border border-[#166534]/15 text-[10px] font-medium text-[#166534]">
              <ShieldCheck className="w-3 h-3 text-[#15803D] shrink-0" aria-hidden="true" />
              <span>SHA-256 · AES-256-GCM · Max 50 MB</span>
            </div>
          </div>
        </div>

        {/* Selected Files Queue */}
        {queue.length > 0 && (
          <div
            className="max-h-56 overflow-y-auto space-y-2.5 pr-1"
            aria-label="Queued files for upload"
          >
            {queue.map((item) => {
              const meta = STATUS_META[item.status] || STATUS_META.pending;
              const fileType = formatFileType(item.file);
              const pct = item.status === 'done' ? 100 : item.progress;
              return (
                <div
                  key={item.id}
                  className={`p-3 rounded-xl border transition-colors space-y-2 ${
                    item.status === 'error'
                      ? 'border-rose-200 bg-rose-50/40'
                      : item.status === 'done'
                        ? 'border-[#15803D]/30 bg-[#DCFCE7]/30'
                        : item.status === 'uploading'
                          ? 'border-[#15803D]/40 bg-white shadow-sm'
                          : 'border-[#E5E7EB] bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          item.status === 'error'
                            ? 'bg-rose-100 text-rose-700'
                            : item.status === 'done'
                              ? 'bg-[#166534] text-white'
                              : 'bg-[#DCFCE7] text-[#166534]'
                        }`}
                      >
                        {item.status === 'done' ? (
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        ) : item.status === 'uploading' ? (
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        ) : item.status === 'error' ? (
                          <AlertCircle className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <FileIcon className="w-4 h-4" aria-hidden="true" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-xs font-semibold text-[#101722] truncate max-w-[230px] sm:max-w-[260px]">
                            {item.file.name}
                          </p>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${meta.badgeClass}`}
                          >
                            {item.status === 'uploading' ? `${meta.label} · ${pct}%` : meta.label}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#344256] mt-0.5">
                          {fileType} · {formatFileSize(item.file.size)}
                        </p>
                      </div>
                    </div>

                    {!uploading && item.status !== 'done' && (
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        aria-label={`Remove ${item.file.name}`}
                        className="p-1 text-[#344256]/60 hover:text-rose-600 rounded-lg transition-colors shrink-0"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  {(item.status === 'uploading' || item.status === 'done') && (
                    <ProgressBar
                      variant="upload"
                      progress={pct}
                      animated={item.status === 'uploading'}
                    />
                  )}

                  {item.status === 'error' && item.error && (
                    <p className="text-[11px] text-rose-700 font-medium">{item.error}</p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Folder Selector */}
        <div>
          <label
            htmlFor="upload-destination-folder"
            className="block text-xs font-semibold text-[#172235] mb-1.5"
          >
            Destination Folder
          </label>
          <select
            id="upload-destination-folder"
            value={folderId}
            onChange={(e) => setFolderId(e.target.value)}
            disabled={uploading}
            className="w-full text-sm border border-[#E5E7EB] rounded-xl px-3.5 py-2.5 bg-white text-[#101722] focus:outline-none focus:border-[#15803D] focus:ring-4 focus:ring-[#DCFCE7] transition-all"
          >
            <option value="">All Folders (Root)</option>
            {folders &&
              folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
          </select>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E5E7EB]">
          <Button variant="secondary" onClick={handleClose} disabled={uploading}>
            Cancel
          </Button>
          <Button
            variant="lime"
            onClick={handleUpload}
            isLoading={uploading}
            disabled={uploading || pendingCount === 0}
          >
            {uploading
              ? 'Encrypting & Uploading...'
              : pendingCount > 1
                ? `Upload ${pendingCount} Files`
                : 'Encrypt & Upload'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
