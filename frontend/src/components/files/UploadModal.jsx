import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  AlertCircle,
  CheckCircle2,
  FileImage,
  FileVideo,
  FileText,
  File as FileIcon,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { VerifyIcon } from '../ui/MicroIcons';

function formatMB(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 MB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getFileKind(name = '', mime = '') {
  const ext = name.includes('.') ? name.split('.').pop().toUpperCase() : '';
  const m = mime.toLowerCase();
  if (m.startsWith('image/') || ['PNG', 'JPG', 'JPEG', 'WEBP', 'GIF', 'SVG'].includes(ext)) {
    return { tag: ext || 'IMG', bg: 'bg-[#B9FF66]/45', text: 'text-[#191A23]', icon: FileImage };
  }
  if (m.startsWith('video/') || ['MP4', 'MOV', 'MKV', 'WEBM'].includes(ext)) {
    return { tag: ext || 'VID', bg: 'bg-[#191A23]', text: 'text-[#B9FF66]', icon: FileVideo };
  }
  if (ext === 'PDF' || m === 'application/pdf') {
    return { tag: 'PDF', bg: 'bg-[#F3F3F3]', text: 'text-[#191A23]', icon: FileText };
  }
  return { tag: ext || 'FILE', bg: 'bg-[#F3F3F3]', text: 'text-[#191A23]', icon: FileIcon };
}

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
        prev.map((q) => `${q.name}:${q.size}:${q.file?.lastModified || 0}`)
      );
      const additions = incoming
        .filter((f) => !existingKeys.has(`${f.name}:${f.size}:${f.lastModified || 0}`))
        .map((f, idx) => ({
          id: `${f.name}-${f.size}-${Date.now()}-${idx}`,
          file: f,
          name: f.name,
          size: f.size,
          type: f.type || '',
          status: 'pending',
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
    if (!uploading) appendFiles(e.dataTransfer?.files);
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
    if (dragDepthRef.current === 0) setIsDragging(false);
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
      fileInputRef.current?.click();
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
        updateItem(item.id, { status: 'uploading', progress: 10, error: '' });
        const formData = new FormData();
        formData.append('file', item.file);
        if (folderId) formData.append('folder_id', folderId);

        try {
          await onUploadSuccess(
            formData,
            (pct) => {
              updateItem(item.id, { progress: Math.max(12, Math.min(96, pct)) });
            },
            { skipReload: true, silent: true }
          );
          updateItem(item.id, { status: 'done', progress: 100, error: '' });
          successCount += 1;
        } catch (err) {
          const msg =
            err?.response?.data?.detail || 'Upload failed. Please check file type or quota.';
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
        }, 700);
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

  const totalFiles = queue.length;
  const totalBytes = queue.reduce((sum, q) => sum + (q.size || 0), 0);
  const uploadedBytes = queue.reduce(
    (sum, q) => sum + ((q.status === 'done' ? 100 : q.progress || 0) / 100) * (q.size || 0),
    0
  );
  const overallPct =
    totalBytes > 0 ? Math.min(100, Math.round((uploadedBytes / totalBytes) * 100)) : 0;
  const pendingCount = queue.filter((q) => q.status !== 'done').length;

  // Map overallPct (0..100) to liquid wave Y position inside the cloud SVG (y=114 bottom -> y=32 top)
  const waveY = 114 - (overallPct / 100) * 82;

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Uploading files"
      hideHeader
      maxWidth="max-w-[420px]"
      cardClassName="bg-white border border-[#191A23]/12 shadow-[0_28px_70px_-16px_rgba(25,26,35,0.28),0_10px_28px_-12px_rgba(25,26,35,0.16)]"
      bodyClassName="p-5 sm:p-6 max-h-[calc(100dvh-3rem)] overflow-y-auto bg-gradient-to-b from-[#F3F3F3]/60 via-white to-white"
    >
      <div className="space-y-4 font-['Plus_Jakarta_Sans','Inter',system-ui,sans-serif]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-['Space_Grotesk','Plus_Jakarta_Sans',sans-serif] text-[20px] font-bold tracking-[-0.025em] text-[#191A23] leading-tight">
              {overallPct === 100 && totalFiles > 0 ? 'Upload complete' : 'Uploading files'}
            </h2>
            <p className="text-xs font-medium text-[#191A23]/55 mt-0.5">
              {totalFiles > 0
                ? `${totalFiles} ${totalFiles === 1 ? 'file' : 'files'} · ${formatMB(totalBytes)}`
                : 'Drag & drop or browse your device'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#191A23]/12 shadow-[0_4px_12px_-4px_rgba(25,26,35,0.14)] text-[11px] font-bold text-[#191A23]">
              <VerifyIcon size={14} state="active" accentColor="#191A23" />
              <span>Encrypted</span>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close upload dialog"
              className="p-1.5 rounded-full text-[#191A23]/50 hover:text-[#191A23] hover:bg-[#B9FF66]/45 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Status Banners */}
        {error && (
          <div
            role="alert"
            className="px-3 py-2.5 rounded-2xl bg-rose-50 border border-rose-200 text-[11.5px] font-medium text-rose-700 flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {summaryMessage && !error && (
          <div
            role="status"
            className="px-3 py-2.5 rounded-2xl bg-[#B9FF66] border border-[#191A23]/25 text-[11.5px] font-semibold text-[#191A23] flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{summaryMessage}</span>
          </div>
        )}

        {/* Neo-Lime & Soft Off-White Square Dropzone */}
        <div
          role="button"
          tabIndex={uploading ? -1 : 0}
          aria-disabled={uploading}
          onDrop={handleDrop}
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onKeyDown={(e) => {
            if (!uploading && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          onClick={() => !uploading && fileInputRef.current?.click()}
          className={`relative overflow-hidden rounded-3xl border-2 border-dashed px-4 py-6 min-h-[248px] flex flex-col items-center justify-center text-center transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#B9FF66]/60 ${
            isDragging
              ? 'border-[#191A23] bg-gradient-to-br from-[#B9FF66]/45 via-[#E8FFCC] to-[#F3F3F3] scale-[1.015]'
              : 'border-[#191A23]/28 bg-gradient-to-br from-[#F3F3F3] via-[#F9FCEB] to-[#B9FF66]/22 hover:border-[#191A23]/60'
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

          {/* Centerpiece 3D Glossy White Cloud with Neo-Lime Liquid Wave Fill */}
          <div className="relative mx-auto w-[184px] h-[120px] flex items-center justify-center">
            <svg
              viewBox="0 0 200 132"
              className="w-full h-full drop-shadow-[0_14px_22px_rgba(25,26,35,0.14)]"
              aria-hidden="true"
            >
              <defs>
                <clipPath id="ts-upload-cloud-clip">
                  <path d="M54 114 H152 C172 114 186 100 186 82 C186 66 174 52 158 50 C154 27 134 10 109 10 C86 10 66 25 60 46 C40 46 24 62 24 81 C24 99 37 114 54 114 Z" />
                </clipPath>
                <linearGradient id="ts-cloud-body" x1="100" y1="10" x2="100" y2="116" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FFFFFF" />
                  <stop offset="68%" stopColor="#F8F8F8" />
                  <stop offset="100%" stopColor="#ECECEC" />
                </linearGradient>
                <linearGradient id="ts-cloud-wave-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#B9FF66" stopOpacity="0.65" />
                  <stop offset="100%" stopColor="#9AE640" stopOpacity="0.92" />
                </linearGradient>
              </defs>

              <path
                d="M54 114 H152 C172 114 186 100 186 82 C186 66 174 52 158 50 C154 27 134 10 109 10 C86 10 66 25 60 46 C40 46 24 62 24 81 C24 99 37 114 54 114 Z"
                fill="url(#ts-cloud-body)"
                stroke="#191A23"
                strokeOpacity="0.12"
                strokeWidth="2"
              />

              <g clipPath="url(#ts-upload-cloud-clip)">
                <g
                  style={{
                    transform: `translateY(${waveY}px)`,
                    transition: 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  <path
                    className="animate-cloud-wave"
                    d="M0 10 Q25 0 50 10 T100 10 T150 10 T200 10 T250 10 T300 10 T350 10 T400 10 V140 H0 Z"
                    fill="url(#ts-cloud-wave-fill)"
                  />
                  <path
                    className="animate-cloud-wave-slow"
                    d="M0 14 Q25 22 50 14 T100 14 T150 14 T200 14 T250 14 T300 14 T350 14 T400 14 V140 H0 Z"
                    fill="#B9FF66"
                    fillOpacity="0.45"
                  />
                </g>
                <ellipse cx="102" cy="27" rx="34" ry="9" fill="#FFFFFF" fillOpacity="0.82" />
              </g>

              {/* Bold Deep Charcoal Upward Arrow */}
              <g className={uploading ? 'animate-upload-arrow' : ''}>
                <path
                  d="M104 82 V50 M90 64 L104 49 L118 64"
                  fill="none"
                  stroke="#191A23"
                  strokeWidth="6.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            </svg>
          </div>

          {/* Floating Tilted File Preview Cards below Cloud */}
          <div className="relative h-14 flex items-end justify-center gap-3.5 mt-1 pointer-events-none">
            <div
              className={`w-12 h-11 rounded-xl bg-white border border-[#191A23]/12 shadow-md p-1.5 flex flex-col justify-between ${
                uploading ? 'animate-file-absorb' : ''
              }`}
              style={{ '--card-tilt': '-10deg', transform: 'rotate(-10deg)', animationDelay: '0s' }}
            >
              <div className="h-4 rounded-md bg-gradient-to-br from-[#D9FF9E] to-[#B9FF66]" />
              <span className="text-[7.5px] font-extrabold text-[#191A23] tracking-wide">PNG</span>
            </div>

            <div
              className={`w-12 h-12 rounded-xl bg-white border border-[#191A23]/15 shadow-md p-1.5 flex flex-col justify-between ${
                uploading ? 'animate-file-absorb' : ''
              }`}
              style={{ '--card-tilt': '3deg', transform: 'rotate(3deg)', animationDelay: '0.65s' }}
            >
              <div className="flex items-end justify-center gap-0.5 h-5 px-1">
                <span className="w-1.5 h-2 rounded-sm bg-[#191A23]/30" />
                <span className="w-1.5 h-4 rounded-sm bg-[#191A23]" />
                <span className="w-1.5 h-3 rounded-sm bg-[#B9FF66]" />
              </div>
              <span className="text-[7.5px] font-extrabold text-[#B9FF66] bg-[#191A23] rounded px-1 py-px text-center leading-none">
                PDF
              </span>
            </div>

            <div
              className={`w-12 h-11 rounded-xl bg-white border border-[#191A23]/12 shadow-md p-1.5 flex flex-col justify-between ${
                uploading ? 'animate-file-absorb' : ''
              }`}
              style={{ '--card-tilt': '11deg', transform: 'rotate(11deg)', animationDelay: '1.25s' }}
            >
              <div className="h-4 rounded-md bg-[#191A23] flex items-center justify-center">
                <span className="w-0 h-0 border-l-[5px] border-l-[#B9FF66] border-y-[3.5px] border-y-transparent ml-0.5" />
              </div>
              <span className="text-[7.5px] font-extrabold text-[#191A23] tracking-wide">MP4</span>
            </div>
          </div>

          <p className="mt-3 text-xs font-medium text-[#191A23]/65">
            {isDragging ? (
              <span className="text-[#191A23] font-bold">Release to add files</span>
            ) : (
              <>
                Drop files here or{' '}
                <span className="font-bold text-[#191A23] underline decoration-[#B9FF66] decoration-2 underline-offset-4">
                  browse device
                </span>
              </>
            )}
          </p>
        </div>

        {/* File Queue List */}
        {queue.length > 0 && (
          <div className="space-y-2 max-h-48 overflow-y-auto pr-0.5" aria-label="Queued files">
            {queue.map((item) => {
              const kind = getFileKind(item.name, item.type);
              const ThumbIcon = kind.icon;
              const pct = item.status === 'done' ? 100 : item.progress || 0;
              const transferred = (pct / 100) * (item.size || 0);
              const isActive = item.status === 'uploading';
              const isDone = item.status === 'done';

              return (
                <div
                  key={item.id}
                  className={`relative overflow-hidden rounded-2xl border px-3 py-2.5 bg-white transition-all duration-200 ${
                    item.status === 'error'
                      ? 'border-rose-200 bg-rose-50/40'
                      : isActive
                        ? 'border-[#191A23]/30 shadow-[0_6px_16px_-8px_rgba(25,26,35,0.22)]'
                        : isDone
                          ? 'border-[#191A23]/20'
                          : 'border-[#191A23]/12'
                  }`}
                >
                  {isActive && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-y-0 left-0 bg-[#B9FF66]/40 transition-[width] duration-200 ease-out"
                      style={{ width: `${pct}%` }}
                    />
                  )}

                  <div className="relative z-10 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl ${kind.bg} ${kind.text} flex items-center justify-center shrink-0 border border-[#191A23]/10`}
                      >
                        <ThumbIcon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#191A23] truncate max-w-[175px]">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-[#191A23]/55 mt-0.5">
                          {isDone
                            ? `${formatMB(item.size)} · Done`
                            : isActive
                              ? `${formatMB(transferred)} of ${formatMB(item.size)}`
                              : item.status === 'error'
                                ? item.error || 'Failed'
                                : `${formatMB(item.size)} · Up next`}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0">
                      {isDone ? (
                        <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#B9FF66] text-[#191A23] text-[11px] font-bold">
                          <VerifyIcon size={15} state="success" accentColor="#191A23" />
                          <span>Done</span>
                        </div>
                      ) : isActive ? (
                        <span className="text-xs font-bold text-[#191A23] tabular-nums">
                          {pct}%
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeItem(item.id);
                          }}
                          aria-label={`Remove ${item.name}`}
                          className="p-1.5 rounded-full text-[#191A23]/45 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Destination Folder */}
        {folders && folders.length > 0 && (
          <div className="pt-0.5">
            <label
              htmlFor="upload-destination-folder"
              className="block text-[11px] font-semibold text-[#191A23]/65 mb-1"
            >
              Destination Folder
            </label>
            <select
              id="upload-destination-folder"
              value={folderId}
              onChange={(e) => setFolderId(e.target.value)}
              disabled={uploading}
              className="w-full text-xs border border-[#191A23]/15 rounded-xl px-3 py-2 bg-[#F3F3F3]/60 text-[#191A23] focus:outline-none focus:border-[#191A23] focus:ring-2 focus:ring-[#B9FF66]/60"
            >
              <option value="">All Folders (Root)</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Bottom Overall Progress Pill Bar */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between text-[11.5px] font-semibold">
            <span className="text-[#191A23]/65">
              {totalFiles > 0 ? `${formatMB(uploadedBytes)} of ${formatMB(totalBytes)}` : 'Ready to upload'}
            </span>
            <span className="text-[#191A23] font-bold tabular-nums">{overallPct}%</span>
          </div>
          <div className="w-full h-3 rounded-full bg-[#F3F3F3] border border-[#191A23]/10 overflow-hidden p-0.5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#191A23] to-[#B9FF66] transition-[width] duration-200 ease-out"
              style={{ width: `${overallPct}%` }}
            />
          </div>
        </div>

        {/* Action Footer */}
        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleClose}
            disabled={uploading}
            className="flex-1 inline-flex items-center justify-center px-4 py-2.5 rounded-2xl border border-[#191A23]/15 bg-white hover:bg-[#F3F3F3] text-xs font-semibold text-[#191A23] transition-colors disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleUpload}
            disabled={uploading}
            className="flex-1 inline-flex items-center justify-center px-4 py-2.5 rounded-2xl bg-[#B9FF66] hover:bg-[#a9f250] border-[1.5px] border-[#191A23] text-xs font-bold text-[#191A23] shadow-[0_3px_0_#191A23] active:translate-y-0.5 active:shadow-[0_1px_0_#191A23] transition-all disabled:opacity-50"
          >
            {uploading
              ? 'Uploading...'
              : pendingCount > 1
                ? `Upload ${pendingCount} Files`
                : pendingCount === 1
                  ? 'Upload File'
                  : 'Select Files'}
          </button>
        </div>
      </div>
    </Modal>
  );
};
