import React, { useState, useRef, useEffect } from 'react';
import { UploadCloud, CheckCircle, AlertCircle, File as FileIcon } from 'lucide-react';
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
  const [selectedFile, setSelectedFile] = useState(null);
  const [folderId, setFolderId] = useState(defaultFolderId || '');
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setFolderId(defaultFolderId || '');
      setError('');
    }
  }, [isOpen, defaultFolderId]);

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
      setError('');
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setSelectedFile(e.dataTransfer.files[0]);
      setError('');
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const formatSize = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      setError('Please select a file to upload.');
      return;
    }

    setUploading(true);
    setProgress(12);
    setError('');

    const formData = new FormData();
    formData.append('file', selectedFile);
    if (folderId) {
      formData.append('folder_id', folderId);
    }

    try {
      await onUploadSuccess(formData, (pct) => {
        setProgress(Math.max(15, Math.min(95, pct)));
      });
      setProgress(100);

      setTimeout(() => {
        setUploading(false);
        setSelectedFile(null);
        setProgress(0);
        onClose();
      }, 450);
    } catch (err) {
      setUploading(false);
      setProgress(0);
      setError(err.response?.data?.detail || 'Failed to upload file. Please verify file type and size.');
    }
  };

  const handleClose = () => {
    if (uploading) return;
    setSelectedFile(null);
    setError('');
    setProgress(0);
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Upload File">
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
          className={`border-2 border-dashed rounded-2xl p-8 text-center transition-all duration-200 ${
            uploading ? 'cursor-default opacity-80' : 'cursor-pointer'
          } ${
            isDragging
              ? 'border-[#15803D] bg-[#DCFCE7]/50 scale-[1.01]'
              : selectedFile
              ? 'border-[#15803D]/60 bg-[#F0FDF4]'
              : 'border-slate-200 hover:border-[#15803D]/60 bg-slate-50/50 hover:bg-[#F0FDF4]/50'
          }`}
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            className="hidden"
            disabled={uploading}
          />
          {selectedFile ? (
            <div className="space-y-2 animate-fade-in">
              <div className="w-11 h-11 rounded-xl bg-[#DCFCE7] text-[#166534] flex items-center justify-center mx-auto">
                {progress === 100 ? (
                  <CheckCircle className="w-5 h-5 text-[#15803D]" />
                ) : (
                  <FileIcon className="w-5 h-5 text-[#15803D]" />
                )}
              </div>
              <p className="text-sm font-semibold text-slate-900 truncate max-w-xs mx-auto">
                {selectedFile.name}
              </p>
              <p className="text-xs text-slate-500">{formatSize(selectedFile.size)}</p>
              {!uploading && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedFile(null);
                  }}
                  className="text-xs text-[#15803D] hover:underline font-medium inline-block pt-1"
                >
                  Change file
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="w-11 h-11 rounded-xl bg-[#DCFCE7]/70 text-[#15803D] flex items-center justify-center mx-auto transition-transform duration-200">
                <UploadCloud className="w-5 h-5" />
              </div>
              <p className="text-sm font-medium text-slate-700">
                Drop a file here or <span className="text-[#15803D] font-semibold">browse</span>
              </p>
              <p className="text-xs text-slate-400">
                Documents, images, media, archives, or code up to 50 MB
              </p>
            </div>
          )}
        </div>

        {/* Folder Selector */}
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Folder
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

        {/* Animated Upload Progress */}
        {uploading && (
          <div className="space-y-2 pt-1 animate-fade-in">
            <div className="flex justify-between text-xs font-medium text-slate-600">
              <span>{progress === 100 ? 'Upload complete' : 'Uploading securely...'}</span>
              <span className="text-[#166534] font-semibold">{progress}%</span>
            </div>
            <ProgressBar progress={progress} animated={progress < 100} />
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
          <Button variant="secondary" onClick={handleClose} disabled={uploading}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={handleUpload}
            isLoading={uploading}
            disabled={!selectedFile}
          >
            Upload
          </Button>
        </div>
      </div>
    </Modal>
  );
};
