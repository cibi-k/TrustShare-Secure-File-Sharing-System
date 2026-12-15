import React, { useState, useRef, useEffect } from 'react';
import { UploadCloud, CheckCircle, AlertCircle, File as FileIcon, X } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { ProgressBar } from '../ui/ProgressBar';

export const UploadModal = ({
  isOpen,
  onClose,
  onUploadSuccess,
  folders,
  defaultFolderId = ''
}) => {
  const [queue, setQueue] = useState([]);
  const [folderId, setFolderId] = useState(defaultFolderId || '');
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setFolderId(defaultFolderId || '');
      setError('');
    }
  }, [isOpen, defaultFolderId]);

  const appendFiles = (fileList) => {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;
    setQueue((prev) => {
      const existingKeys = new Set(prev.map((q) => `${q.file.name}:${q.file.size}:${q.file.lastModified}`));
      const additions = incoming
        .filter((f) => !existingKeys.has(`${f.name}:${f.size}:${f.lastModified}`))
        .map((f, idx) => ({
          id: `${f.name}-${f.size}-${Date.now()}-${idx}`,
          file: f,
          status: 'pending',
          progress: 0,
          error: '',
        }));
      return [...prev, ...additions];
    });
    setError('');
  };

  const handleFileChange = (e) => {
    appendFiles(e.target.files);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    appendFiles(e.dataTransfer.files);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const removeItem = (id) => {
    if (uploading) return;
    setQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const formatSize = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const updateItem = (id, patch) => {
    setQueue((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const handleUpload = async () => {
    const pendingItems = queue.filter((q) => q.status === 'pending' || q.status === 'error');
    if (pendingItems.length === 0) {
      setError('Please select at least one file to upload.');
      return;
    }

    setUploading(true);
    setError('');

    let successCount = 0;
    let failureCount = 0;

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
        updateItem(item.id, { status: 'done', progress: 100 });
        successCount += 1;
      } catch (err) {
        const msg = err.response?.data?.detail || 'Upload failed.';
        updateItem(item.id, { status: 'error', progress: 0, error: msg });
        failureCount += 1;
      }
    }

    await onUploadSuccess(null, null, { finalizeBatch: true, successCount, failureCount });

    setUploading(false);
    if (failureCount === 0) {
      setTimeout(() => {
        setQueue([]);
        onClose();
      }, 450);
    } else {
      setError(`${successCount} uploaded, ${failureCount} failed. Fix or remove failed items before retrying.`);
    }
  };

  const handleClose = () => {
    if (uploading) return;
    setQueue([]);
    setError('');
    onClose();
  };

  const pendingCount = queue.filter((q) => q.status !== 'done').length;

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Upload Files">
      <div className="space-y-4">
        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-medium flex items-center gap-2 animate-fade-in">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Drag & Drop Zone */}
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={() => !uploading && fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-2xl p-6 text-center transition-all duration-200 ${
            uploading ? 'cursor-default opacity-80' : 'cursor-pointer'
          } ${
            isDragging
              ? 'border-[#15803D] bg-[#DCFCE7]/50 scale-[1.01]'
              : queue.length > 0
              ? 'border-[#15803D]/50 bg-[#F0FDF4]/60'
              : 'border-slate-200 hover:border-[#15803D]/60 bg-slate-50/50 hover:bg-[#F0FDF4]/50'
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
          <div className="space-y-1.5">
            <div className="w-10 h-10 rounded-xl bg-[#DCFCE7]/80 text-[#15803D] flex items-center justify-center mx-auto">
              <UploadCloud className="w-5 h-5" />
            </div>
            <p className="text-sm font-medium text-slate-700">
              Drop one or multiple files here or <span className="text-[#15803D] font-semibold">browse</span>
            </p>
            <p className="text-xs text-slate-400">
              Each file is hashed (SHA-256) and AES-256-GCM encrypted up to 50 MB
            </p>
          </div>
        </div>

        {/* Selected Files Queue */}
        {queue.length > 0 && (
          <div className="max-h-52 overflow-y-auto space-y-2 pr-1">
            {queue.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-xl border border-slate-200/80 bg-white/90 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#DCFCE7]/70 text-[#166534] flex items-center justify-center shrink-0">
                      {item.status === 'done' ? (
                        <CheckCircle className="w-4 h-4 text-[#15803D]" />
                      ) : item.status === 'error' ? (
                        <AlertCircle className="w-4 h-4 text-rose-600" />
                      ) : (
                        <FileIcon className="w-4 h-4 text-[#15803D]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">{item.file.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {formatSize(item.file.size)}
                        {item.status === 'done' && ' · Encrypted & Stored'}
                      </p>
                    </div>
                  </div>
                  {!uploading && item.status !== 'done' && (
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      aria-label={`Remove ${item.file.name}`}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded-lg"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {item.status === 'uploading' && (
                  <ProgressBar progress={item.progress} animated={item.progress < 100} />
                )}
                {item.status === 'error' && item.error && (
                  <p className="text-[11px] text-rose-700 font-medium">{item.error}</p>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Folder Selector */}
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Destination Folder
          </label>
          <select
            value={folderId}
            onChange={(e) => setFolderId(e.target.value)}
            disabled={uploading}
            className="w-full text-sm border border-slate-200 rounded-xl px-3.5 py-2.5 bg-white text-slate-800 focus:outline-none focus:border-[#15803D] focus:ring-4 focus:ring-[#DCFCE7] transition-all"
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
        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
          <Button variant="secondary" onClick={handleClose} disabled={uploading}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={handleUpload}
            isLoading={uploading}
            disabled={pendingCount === 0}
          >
            {pendingCount > 1 ? `Upload ${pendingCount} Files` : 'Upload'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
