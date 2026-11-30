import React, { useState } from 'react';
import { FolderPlus, AlertCircle } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';

export const FolderManagerModal = ({ isOpen, onClose, onCreateFolder }) => {
  const [folderName, setFolderName] = useState('');
  const [colorCode, setColorCode] = useState('#15803D');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const colors = [
    { label: 'Forest Green', value: '#15803D' },
    { label: 'Dark Emerald', value: '#166534' },
    { label: 'Ocean Blue', value: '#2563EB' },
    { label: 'Amber', value: '#D97706' },
    { label: 'Indigo', value: '#4F46E5' },
    { label: 'Slate', value: '#475569' },
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!folderName.trim()) {
      setError('Please provide a folder name.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      await onCreateFolder(folderName.trim(), colorCode);
      setFolderName('');
      onClose();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to create folder.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Create New Folder">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <Input
          label="Folder Name"
          placeholder="e.g. Financial Reports, Research Data..."
          value={folderName}
          onChange={(e) => setFolderName(e.target.value)}
          autoFocus
          required
        />

        <div>
          <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
            Color Accent Tag
          </label>
          <div className="flex items-center gap-3">
            {colors.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => setColorCode(c.value)}
                style={{ backgroundColor: c.value }}
                className={`w-7 h-7 rounded-full transition-transform ${
                  colorCode === c.value ? 'ring-2 ring-offset-2 ring-slate-800 scale-110' : 'opacity-80 hover:opacity-100'
                }`}
                title={c.label}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100">
          <Button variant="secondary" onClick={onClose} type="button">
            Cancel
          </Button>
          <Button variant="primary" type="submit" isLoading={loading}>
            Create Folder
          </Button>
        </div>
      </form>
    </Modal>
  );
};
