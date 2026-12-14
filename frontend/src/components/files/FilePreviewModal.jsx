import React, { useEffect, useState } from 'react';
import { Download, FileCheck2, Lock, AlertCircle, FileText } from 'lucide-react';
import api from '../../services/api';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Badge } from '../ui/ProgressBar';
import { SkeletonCard } from '../ui/SkeletonCard';

export const FilePreviewModal = ({ isOpen, onClose, file, onDownload }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [previewKind, setPreviewKind] = useState('none'); // 'image' | 'pdf' | 'text' | 'unsupported'
  const [objectUrl, setObjectUrl] = useState('');
  const [textBody, setTextBody] = useState('');

  useEffect(() => {
    if (!isOpen || !file) return;

    let activeUrl = '';
    let cancelled = false;

    const loadPreview = async () => {
      setLoading(true);
      setError('');
      setPreviewKind('none');
      setTextBody('');
      setObjectUrl('');

      try {
        const mime = (file.mime_type || '').toLowerCase();
        const lower = (file.original_name || '').toLowerCase();

        const isUnsafeMarkup =
          mime.includes('html') ||
          mime.includes('svg') ||
          mime.includes('javascript') ||
          lower.endsWith('.html') ||
          lower.endsWith('.svg');

        const isText =
          isUnsafeMarkup ||
          mime.startsWith('text/') ||
          mime.includes('json') ||
          mime.includes('xml') ||
          lower.endsWith('.txt') ||
          lower.endsWith('.md') ||
          lower.endsWith('.csv') ||
          lower.endsWith('.json') ||
          lower.endsWith('.py') ||
          lower.endsWith('.js') ||
          lower.endsWith('.ts') ||
          lower.endsWith('.css');

        const isImage = !isUnsafeMarkup && mime.startsWith('image/');
        const isPdf = mime === 'application/pdf' || lower.endsWith('.pdf');

        if (!isText && !isImage && !isPdf) {
          if (!cancelled) {
            setPreviewKind('unsupported');
            setLoading(false);
          }
          return;
        }

        const res = await api.get(`/files/${file.id}/preview`, { responseType: 'blob' });
        if (cancelled) return;

        if (isText) {
          const textVal = await res.data.text();
          if (cancelled) return;
          setTextBody(textVal.slice(0, 60000));
          setPreviewKind('text');
        } else {
          const blob = new Blob([res.data], { type: res.headers['content-type'] || file.mime_type });
          activeUrl = window.URL.createObjectURL(blob);
          setObjectUrl(activeUrl);
          setPreviewKind(isImage ? 'image' : 'pdf');
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.response?.data?.detail || 'Failed to decrypt file preview.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadPreview();

    return () => {
      cancelled = true;
      if (activeUrl) {
        window.URL.revokeObjectURL(activeUrl);
      }
    };
  }, [isOpen, file?.id]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={file ? `Preview: ${file.original_name}` : 'File Preview'}
      maxWidth="max-w-3xl"
    >
      {!file ? null : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E5E7EB]">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="green">
                <Lock className="w-3 h-3 mr-1" aria-hidden="true" />
                {file.encryption_algorithm || 'AES-256-GCM'}
              </Badge>
              <Badge variant="gray">{file.mime_type || 'application/octet-stream'}</Badge>
              {file.file_hash && (
                <span className="font-mono text-[11px] text-[#344256] inline-flex items-center gap-1">
                  <FileCheck2 className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
                  SHA-256: {file.file_hash.slice(0, 12)}...
                </span>
              )}
            </div>
            {onDownload && (
              <Button variant="primary" size="sm" icon={Download} onClick={() => onDownload(file)}>
                Download File
              </Button>
            )}
          </div>

          {loading ? (
            <SkeletonCard rows={5} label="Decrypting and verifying file preview..." />
          ) : error ? (
            <div role="alert" className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : previewKind === 'image' && objectUrl ? (
            <div className="rounded-2xl bg-[#F7F8FA] border border-[#E5E7EB] p-4 flex items-center justify-center max-h-[60dvh] overflow-auto">
              <img
                src={objectUrl}
                alt={file.original_name}
                className="max-w-full max-h-[54dvh] rounded-xl object-contain shadow-sm"
              />
            </div>
          ) : previewKind === 'pdf' && objectUrl ? (
            <div className="rounded-2xl overflow-hidden border border-[#E5E7EB] bg-[#F7F8FA]">
              <iframe
                title={`PDF preview of ${file.original_name}`}
                src={objectUrl}
                className="w-full h-[60dvh] bg-white"
              />
            </div>
          ) : previewKind === 'text' ? (
            <div className="rounded-2xl bg-[#0B2418] text-[#DCFCE7] border border-[#166534] p-4 max-h-[56dvh] overflow-auto">
              <pre className="font-mono text-xs whitespace-pre-wrap break-words leading-relaxed">
                {textBody || '(Empty file)'}
              </pre>
            </div>
          ) : (
            <div className="rounded-2xl bg-[#F7F8FA] border border-[#E5E7EB] p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#DCFCE7] text-[#15803D] flex items-center justify-center mx-auto">
                <FileText className="w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-serif text-lg font-semibold text-[#101722]">
                  Inline preview unavailable for this format
                </h2>
                <p className="text-xs text-[#344256] mt-1 max-w-sm mx-auto">
                  This encrypted object uses binary format ({file.mime_type}). Download to inspect it locally with SHA-256 verification.
                </p>
              </div>
              {onDownload && (
                <Button variant="primary" size="sm" icon={Download} onClick={() => onDownload(file)}>
                  Download &amp; Verify
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
};
