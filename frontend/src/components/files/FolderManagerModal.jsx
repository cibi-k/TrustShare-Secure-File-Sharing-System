import React, { useState, useEffect } from 'react';
import { AlertCircle } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';

export const FolderManagerModal = ({
  isOpen,
  onClose,
  onCreateFolder,
  onSaveFolder,
  initialFolder = null,
}) => {
  const isEdit = Boolean(initialFolder?.id);
  const [folderName, setFolderName] = useState('');
  const [colorCode, setColorCode] = useState('#15803D');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setFolderName(initialFolder?.name || '');
      setColorCode(initialFolder?.color_code || '#15803D');
      setError('');
    }
  }, [isOpen, initialFolder]);

  const colors = [
    { label: 'Primary Green', value: '#15803D' },
    { label: 'Dark Green', value: '#166534' },
    { label: 'Emerald', value: '#10B981' },
    { label: 'Slate', value: '#475569' },
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!folderName.trim()) {
      setError('Please enter a folder name.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      if (isEdit && onSaveFolder) {
        await onSaveFolder(initialFolder.id, folderName.trim(), colorCode);
      } else if (onCreateFolder) {
        await onCreateFolder(folderName.trim(), colorCode);
      }
      setFolderName('');
      onClose();
    } catch (err) {
      setError(err.response?.data?.detail || `Failed to ${isEdit ? 'update' : 'create'} folder.`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={isEdit ? 'Rename Folder' : 'New Folder'}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-medium flex items-center gap-2 animate-fade-in">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <Input
          label="Folder name"
          placeholder="e.g. Project Docs"
          value={folderName}
          onChange={(e) => setFolderName(e.target.value)}
          autoFocus
          required
        />

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-2">
            Tag color
          </label>
          <div className="flex items-center gap-3">
            {colors.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setColorCode(c.value)}
                style={{ backgroundColor: c.value }}
                className={`w-6 h-6 rounded-full transition-transform duration-150 ${
                  colorCode === c.value
                    ? 'ring-2 ring-offset-2 ring-[#166534] scale-110'
                    : 'opacity-80 hover:opacity-100 hover:scale-105'
                }`}
                title={c.label}
                aria-label={c.label}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
          <Button variant="secondary" onClick={onClose} type="button">
            Cancel
          </Button>
          <Button variant="primary" type="submit" isLoading={loading}>
            {isEdit ? 'Save Changes' : 'Create Folder'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
