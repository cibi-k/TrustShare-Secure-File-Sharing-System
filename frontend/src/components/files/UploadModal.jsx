import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  AlertCircle,
  CheckCircle2,
  Play,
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
    return { tag: ext || 'IMG', bg: 'bg-sky-50', text: 'text-sky-600', icon: FileImage };
  }
  if (m.startsWith('video/') || ['MP4', 'MOV', 'MKV', 'WEBM'].includes(ext)) {
    return { tag: ext || 'VID', bg: 'bg-indigo-50', text: 'text-indigo-600', icon: FileVideo };
  }
  if (ext === 'PDF' || m === 'application/pdf') {
    return { tag: 'PDF', bg: 'bg-rose-50', text: 'text-rose-600', icon: FileText };
  }
  return { tag: ext || 'FILE', bg: 'bg-slate-100', text: 'text-slate-600', icon: FileIcon };
}

const DEMO_SAMPLE_FILES = [
  { name: 'hero-shot.png', size: Math.round(4.2 * 1024 * 1024), type: 'image/png' },
  { name: 'campaign-brief.pdf', size: Math.round(2.8 * 1024 * 1024), type: 'application/pdf' },
  { name: 'teaser-cut.mp4', size: Math.round(11.4 * 1024 * 1024), type: 'video/mp4' },
];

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
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [error, setError] = useState('');
  const [summaryMessage, setSummaryMessage] = useState('');

  const fileInputRef = useRef(null);
  const submittingRef = useRef(false);
  const dragDepthRef = useRef(0);
  const demoTimerRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setFolderId(defaultFolderId || '');
      setError('');
      setSummaryMessage('');
      dragDepthRef.current = 0;
      setIsDragging(false);
    } else if (demoTimerRef.current) {
      clearInterval(demoTimerRef.current);
      demoTimerRef.current = null;
    }
  }, [isOpen, defaultFolderId]);

  useEffect(() => {
    return () => {
      if (demoTimerRef.current) clearInterval(demoTimerRef.current);
    };
  }, []);

  const appendFiles = (fileList) => {
    if (submittingRef.current || uploading) return;
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;

    setIsDemoMode(false);
    setQueue((prev) => {
      const cleanPrev = prev.filter((q) => !q.isDemo);
      const existingKeys = new Set(
        cleanPrev.map((q) => `${q.name}:${q.size}:${q.file?.lastModified || 0}`)
      );
      const additions = incoming
        .filter((f) => !existingKeys.has(`${f.name}:${f.size}:${f.lastModified || 0}`))
        .map((f, idx) => ({
          id: `${f.name}-${f.size}-${Date.now()}-${idx}`,
          file: f,
          name: f.name,
          size: f.size,
          type: f.type || '',
          status: 'pending', // 'pending' | 'uploading' | 'done' | 'error'
          progress: 0,
          error: '',
          isDemo: false,
        }));
      return [...cleanPrev, ...additions];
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

  // Start simulated Demo Upload with hero-shot.png, campaign-brief.pdf, teaser-cut.mp4
  const startDemoUpload = () => {
    if (uploading || submittingRef.current) return;
    if (demoTimerRef.current) clearInterval(demoTimerRef.current);

    const demoItems = DEMO_SAMPLE_FILES.map((f, idx) => ({
      id: `demo-${idx}-${Date.now()}`,
      file: null,
      name: f.name,
      size: f.size,
      type: f.type,
      status: idx === 0 ? 'uploading' : 'pending',
      progress: idx === 0 ? 12 : 0,
      error: '',
      isDemo: true,
    }));

    setIsDemoMode(true);
    setError('');
    setSummaryMessage('');
    setUploading(true);
    setQueue(demoItems);

    let currentIdx = 0;
    let currentPct = 12;

    demoTimerRef.current = setInterval(() => {
      currentPct += Math.floor(Math.random() * 9) + 6;
      if (currentPct >= 100) {
        const doneId = demoItems[currentIdx].id;
        setQueue((prev) =>
          prev.map((item) => {
            if (item.id === doneId) return { ...item, status: 'done', progress: 100 };
            if (currentIdx + 1 < demoItems.length && item.id === demoItems[currentIdx + 1].id) {
              return { ...item, status: 'uploading', progress: 8 };
            }
            return item;
          })
        );
        currentIdx += 1;
        currentPct = 8;

        if (currentIdx >= demoItems.length) {
          clearInterval(demoTimerRef.current);
          demoTimerRef.current = null;
          setUploading(false);
          setSummaryMessage('Demo complete — all 3 sample files uploaded.');
        }
      } else {
        const activeId = demoItems[currentIdx].id;
        setQueue((prev) =>
          prev.map((item) =>
            item.id === activeId ? { ...item, status: 'uploading', progress: currentPct } : item
          )
        );
      }
    }, 180);
  };

  // Real encrypted file upload to TrustShare FastAPI + AWS S3
  const handleUpload = async () => {
    if (submittingRef.current || uploading) return;
    const realPending = queue.filter(
      (q) => !q.isDemo && (q.status === 'pending' || q.status === 'error')
    );
    if (realPending.length === 0) {
      startDemoUpload();
      return;
    }

    submittingRef.current = true;
    setIsDemoMode(false);
    setUploading(true);
    setError('');
    setSummaryMessage('');

    let successCount = 0;
    let failureCount = 0;

    try {
      for (const item of realPending) {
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
    if (demoTimerRef.current) {
      clearInterval(demoTimerRef.current);
      demoTimerRef.current = null;
    }
    if (submittingRef.current) return;
    setUploading(false);
    setQueue([]);
    setIsDemoMode(false);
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
  const realPendingCount = queue.filter((q) => !q.isDemo && q.status !== 'done').length;

  // Map overallPct (0..100) to liquid wave Y position inside the cloud SVG (y=118 bottom -> y=28 top)
  const waveY = 114 - (overallPct / 100) * 82;

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Uploading files"
      hideHeader
      maxWidth="max-w-[420px]"
      cardClassName="bg-white border border-[#E2ECF9] shadow-[0_28px_70px_-16px_rgba(37,99,235,0.22),0_10px_28px_-12px_rgba(15,23,42,0.16)]"
      bodyClassName="p-5 sm:p-6 max-h-[calc(100dvh-4rem)] overflow-y-auto bg-gradient-to-b from-[#F4F8FF]/60 via-white to-white"
    >
      <div className="space-y-4 font-['Inter',system-ui,sans-serif]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[19px] font-bold tracking-tight text-[#0F172A] leading-tight">
              {uploading ? 'Uploading files' : overallPct === 100 && totalFiles > 0 ? 'Upload complete' : 'Uploading files'}
            </h2>
            <p className="text-xs font-medium text-slate-500 mt-0.5">
              {totalFiles > 0
                ? `${totalFiles} ${totalFiles === 1 ? 'file' : 'files'} · ${formatMB(totalBytes)}`
                : 'Drag files or try the live demo'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-slate-100 shadow-[0_4px_14px_-4px_rgba(37,99,235,0.20)] text-[11px] font-semibold text-[#1E3A8A]">
              <VerifyIcon size={14} state="active" accentColor="#2563EB" />
              <span>Encrypted</span>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close upload dialog"
              className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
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
            className="px-3 py-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-[11.5px] font-semibold text-emerald-700 flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{summaryMessage}</span>
          </div>
        )}

        {/* Animated Pale Blue → Lavender Dropzone */}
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
          className={`relative overflow-hidden rounded-3xl border-2 border-dashed px-4 pt-4 pb-5 text-center transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200 ${
            isDragging
              ? 'border-[#2563EB] bg-gradient-to-br from-[#DBEAFE] via-[#E0E7FF] to-[#EDE9FE] scale-[1.015]'
              : 'border-[#93C5FD] bg-gradient-to-br from-[#EFF6FF] via-[#EEF2FF] to-[#F5F3FF] hover:border-[#60A5FA]'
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

          {/* Centerpiece 3D Glossy White Cloud with Liquid Blue Wave Fill */}
          <div className="relative mx-auto w-[190px] h-[126px] flex items-center justify-center">
            <svg
              viewBox="0 0 200 132"
              className="w-full h-full drop-shadow-[0_14px_24px_rgba(37,99,235,0.20)]"
              aria-hidden="true"
            >
              <defs>
                <clipPath id="ts-upload-cloud-clip">
                  <path d="M54 114 H152 C172 114 186 100 186 82 C186 66 174 52 158 50 C154 27 134 10 109 10 C86 10 66 25 60 46 C40 46 24 62 24 81 C24 99 37 114 54 114 Z" />
                </clipPath>
                <linearGradient id="ts-cloud-body" x1="100" y1="10" x2="100" y2="116" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FFFFFF" />
                  <stop offset="65%" stopColor="#F8FBFF" />
                  <stop offset="100%" stopColor="#E4EEFF" />
                </linearGradient>
                <linearGradient id="ts-cloud-wave-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#2563EB" stopOpacity="0.72" />
                </linearGradient>
              </defs>

              {/* Soft outer cloud body */}
              <path
                d="M54 114 H152 C172 114 186 100 186 82 C186 66 174 52 158 50 C154 27 134 10 109 10 C86 10 66 25 60 46 C40 46 24 62 24 81 C24 99 37 114 54 114 Z"
                fill="url(#ts-cloud-body)"
                stroke="#DBEAFE"
                strokeWidth="2"
              />

              {/* Animated translucent blue liquid wave rising inside cloud */}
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
                    fill="#60A5FA"
                    fillOpacity="0.28"
                  />
                </g>

                {/* Glossy top highlight reflection */}
                <ellipse cx="102" cy="27" rx="34" ry="9" fill="#FFFFFF" fillOpacity="0.72" />
              </g>

              {/* Bold blue upward arrow in center */}
              <g className={uploading ? 'animate-upload-arrow' : ''}>
                <path
                  d="M104 82 V50 M90 64 L104 49 L118 64"
                  fill="none"
                  stroke="#2563EB"
                  strokeWidth="6.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            </svg>
          </div>

          {/* Floating Tilted File Preview Cards below Cloud */}
          <div className="relative h-14 flex items-end justify-center gap-3.5 mt-0.5 pointer-events-none">
            {/* PNG Photo Card */}
            <div
              className={`w-12 h-11 rounded-xl bg-white border border-sky-100 shadow-md p-1.5 flex flex-col justify-between ${
                uploading ? 'animate-file-absorb' : ''
              }`}
              style={{ '--card-tilt': '-10deg', transform: 'rotate(-10deg)', animationDelay: '0s' }}
            >
              <div className="h-4 rounded-md bg-gradient-to-br from-sky-200 to-blue-400" />
              <span className="text-[7.5px] font-extrabold text-sky-700 tracking-wide">PNG</span>
            </div>

            {/* PDF Document Card with mini bar-chart icon */}
            <div
              className={`w-12 h-12 rounded-xl bg-white border border-rose-100 shadow-md p-1.5 flex flex-col justify-between ${
                uploading ? 'animate-file-absorb' : ''
              }`}
              style={{ '--card-tilt': '3deg', transform: 'rotate(3deg)', animationDelay: '0.65s' }}
            >
              <div className="flex items-end justify-center gap-0.5 h-5 px-1">
                <span className="w-1.5 h-2 rounded-sm bg-rose-300" />
                <span className="w-1.5 h-4 rounded-sm bg-rose-500" />
                <span className="w-1.5 h-3 rounded-sm bg-rose-400" />
              </div>
              <span className="text-[7.5px] font-extrabold text-white bg-rose-500 rounded px-1 py-px text-center leading-none">
                PDF
              </span>
            </div>

            {/* MP4 Video Card */}
            <div
              className={`w-12 h-11 rounded-xl bg-white border border-indigo-100 shadow-md p-1.5 flex flex-col justify-between ${
                uploading ? 'animate-file-absorb' : ''
              }`}
              style={{ '--card-tilt': '11deg', transform: 'rotate(11deg)', animationDelay: '1.25s' }}
            >
              <div className="h-4 rounded-md bg-gradient-to-br from-indigo-200 to-violet-500 flex items-center justify-center">
                <span className="w-0 h-0 border-l-[5px] border-l-white border-y-[3.5px] border-y-transparent ml-0.5" />
              </div>
              <span className="text-[7.5px] font-extrabold text-indigo-700 tracking-wide">MP4</span>
            </div>
          </div>

          <p className="mt-2 text-xs font-medium text-slate-600">
            {isDragging ? (
              <span className="text-[#2563EB] font-semibold">Release to add files</span>
            ) : (
              <>
                Drop files here or{' '}
                <span className="font-semibold text-[#2563EB] underline underline-offset-2">
                  browse device
                </span>
              </>
            )}
          </p>
        </div>

        {/* File Queue List */}
        {queue.length > 0 && (
          <div className="space-y-2 max-h-52 overflow-y-auto pr-0.5" aria-label="Queued files">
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
                        ? 'border-blue-200 shadow-[0_6px_16px_-8px_rgba(37,99,235,0.28)]'
                        : isDone
                          ? 'border-emerald-200/80'
                          : 'border-slate-200/80'
                  }`}
                >
                  {/* Full-row pale blue progress fill sliding left-to-right */}
                  {isActive && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-y-0 left-0 bg-[#DBEAFE]/70 transition-[width] duration-200 ease-out"
                      style={{ width: `${pct}%` }}
                    />
                  )}

                  <div className="relative z-10 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl ${kind.bg} ${kind.text} flex items-center justify-center shrink-0 border border-white shadow-sm`}
                      >
                        <ThumbIcon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0F172A] truncate max-w-[175px]">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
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
                        <div className="inline-flex items-center gap-1 text-emerald-600 text-[11px] font-bold">
                          <VerifyIcon size={18} state="success" />
                          <span>Done</span>
                        </div>
                      ) : isActive ? (
                        <span className="text-xs font-bold text-[#2563EB] tabular-nums">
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
                          className="p-1.5 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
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

        {/* Destination Folder (only when real folders exist & not demoing) */}
        {!isDemoMode && folders && folders.length > 0 && (
          <div className="pt-0.5">
            <label
              htmlFor="upload-destination-folder"
              className="block text-[11px] font-semibold text-slate-500 mb-1"
            >
              Destination Folder
            </label>
            <select
              id="upload-destination-folder"
              value={folderId}
              onChange={(e) => setFolderId(e.target.value)}
              disabled={uploading}
              className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 bg-white text-slate-800 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100"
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
            <span className="text-slate-600">
              {totalFiles > 0 ? `${formatMB(uploadedBytes)} of ${formatMB(totalBytes)}` : 'Ready to upload'}
            </span>
            <span className="text-[#2563EB] font-bold tabular-nums">{overallPct}%</span>
          </div>
          <div className="w-full h-3 rounded-full bg-[#E2E8F0]/80 overflow-hidden p-0.5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#2563EB] via-[#3B82F6] to-[#6366F1] transition-[width] duration-200 ease-out"
              style={{ width: `${overallPct}%` }}
            />
          </div>
        </div>

        {/* Action Footer */}
        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={startDemoUpload}
            disabled={uploading}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-2xl border border-blue-200 bg-blue-50/70 hover:bg-blue-100/80 text-xs font-semibold text-[#1D4ED8] transition-colors disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Demo Upload</span>
          </button>

          <button
            type="button"
            onClick={handleUpload}
            disabled={uploading}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-bold text-white shadow-[0_8px_18px_-6px_rgba(37,99,235,0.55)] transition-all disabled:opacity-50"
          >
            {uploading
              ? 'Uploading...'
              : realPendingCount > 1
                ? `Upload ${realPendingCount} Files`
                : realPendingCount === 1
                  ? 'Upload File'
                  : 'Select & Demo'}
          </button>
        </div>
      </div>
    </Modal>
  );
};
