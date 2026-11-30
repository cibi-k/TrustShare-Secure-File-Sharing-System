import React, { useState, useRef } from 'react';
import { UploadCloud, File as FileIcon, X, CheckCircle, AlertCircle } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { ProgressBar } from '../ui/ProgressBar';

export const UploadModal = ({ isOpen, onClose, onUploadSuccess, folders }) => {
  const [selectedFile, setSelectedFile] = useState(null);
  const [folderId, setFolderId] = useState('');
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const fileInputRef = useRef(null);

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
      setError('');
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setSelectedFile(e.dataTransfer.files[0]);
      setError('');
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      setError('Please select a file to upload.');
      return;
    }

    setUploading(true);
    setProgress(20);
    setError('');

    const formData = new FormData();
    formData.append('file', selectedFile);
    if (folderId) {
      formData.append('folder_id', folderId);
    }

    try {
      // Simulating progress step for smooth UI feedback
      const timer = setInterval(() => {
        setProgress((prev) => (prev < 80 ? prev + 15 : prev));
      }, 150);

      const res = await onUploadSuccess(formData);
      clearInterval(timer);
      setProgress(100);

      setTimeout(() => {
        setUploading(false);
        setSelectedFile(null);
        setProgress(0);
        onClose();
      }, 500);
    } catch (err) {
      setUploading(false);
      setProgress(0);
      setError(err.response?.data?.detail || 'Failed to upload file. Please check size limits.');
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Upload File to Vault">
      <div className="space-y-4">
        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Drag & Drop Zone */}
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-colors ${
            selectedFile
              ? 'border-[#15803D] bg-emerald-50/30'
              : 'border-slate-300 hover:border-[#15803D] bg-slate-50/50'
          }`}
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            className="hidden"
          />
          {selectedFile ? (
            <div className="space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-[#DCFCE7] text-[#166534] flex items-center justify-center mx-auto">
                <CheckCircle className="w-6 h-6 text-[#15803D]" />
              </div>
              <p className="text-sm font-semibold text-slate-800">{selectedFile.name}</p>
              <p className="text-xs text-slate-500">
                {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
              </p>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedFile(null);
                }}
                className="text-xs text-rose-600 hover:underline font-medium inline-block pt-1"
              >
                Choose a different file
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                <UploadCloud className="w-6 h-6 text-slate-400" />
              </div>
              <p className="text-sm font-semibold text-slate-700">
                Drag and drop your file here, or <span className="text-[#15803D]">browse</span>
              </p>
              <p className="text-xs text-slate-400">
                Supports all document, code, archive, and media formats up to 50 MB
              </p>
            </div>
          )}
        </div>

        {/* Target Folder Selector */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
            Destination Folder
          </label>
          <select
            value={folderId}
            onChange={(e) => setFolderId(e.target.value)}
            className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:border-[#15803D] focus:ring-2 focus:ring-[#DCFCE7]"
          >
            <option value="">Root / Vault Directory</option>
            {folders && folders.map((f) => (
              <option key={f.id} value={f.id}>
                📁 {f.name}
              </option>
            ))}
          </select>
        </div>

        {/* Progress feedback */}
        {uploading && (
          <div className="space-y-1.5 pt-2">
            <div className="flex justify-between text-xs font-medium text-slate-600">
              <span>Streaming & computing SHA-256 hash...</span>
              <span>{progress}%</span>
            </div>
            <ProgressBar progress={progress} />
          </div>
        )}

        {/* Modal Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100">
          <Button variant="secondary" onClick={onClose} disabled={uploading}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={handleUpload}
            isLoading={uploading}
            disabled={!selectedFile}
          >
            Upload to Vault
          </Button>
        </div>
      </div>
    </Modal>
  );
};
