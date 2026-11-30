import React, { useState } from 'react';
import { 
  Folder as FolderIcon, 
  FolderPlus, 
  Trash2, 
  ChevronRight, 
  Plus, 
  Search, 
  Filter,
  Grid,
  List
} from 'lucide-react';
import { RecentFilesTable } from '../dashboard/RecentFilesTable';
import { Button } from '../ui/Button';

export const FileManagementView = ({
  files,
  folders,
  activeFolderId,
  onSelectFolder,
  onOpenNewFolder,
  onDeleteFolder,
  onDownload,
  onShare,
  onDelete,
  onToggleStar,
  onViewDetails,
  onOpenUpload,
}) => {
  const [filterCategory, setFilterCategory] = useState(null);

  const activeFolder = folders?.find((f) => f.id === activeFolderId);

  return (
    <div className="space-y-6">
      {/* Top Header & Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
            <span 
              onClick={() => onSelectFolder(null)}
              className="hover:text-[#15803D] cursor-pointer font-medium"
            >
              Vault Root
            </span>
            {activeFolder && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                <span className="font-semibold text-slate-800">{activeFolder.name}</span>
              </>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            {activeFolder ? activeFolder.name : 'All Vault Files'}
          </h1>
        </div>

        <div className="flex items-center gap-2.5">
          {activeFolder && (
            <Button
              variant="danger"
              size="sm"
              icon={Trash2}
              onClick={() => onDeleteFolder(activeFolder.id)}
            >
              Delete Folder
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            icon={FolderPlus}
            onClick={onOpenNewFolder}
          >
            New Folder
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={Plus}
            onClick={onOpenUpload}
          >
            Upload File
          </Button>
        </div>
      </div>

      {/* Folders Bar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            Folders ({folders?.length || 0})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => onSelectFolder(null)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all ${
              activeFolderId === null
                ? 'bg-[#15803D] text-white shadow-xs'
                : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <FolderIcon className="w-3.5 h-3.5" />
            <span>Root Directory</span>
          </button>

          {folders && folders.map((folder) => {
            const isSelected = activeFolderId === folder.id;
            return (
              <button
                key={folder.id}
                onClick={() => onSelectFolder(folder.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all ${
                  isSelected
                    ? 'bg-[#15803D] text-white shadow-xs'
                    : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200'
                }`}
              >
                <div 
                  className="w-2.5 h-2.5 rounded-full" 
                  style={{ backgroundColor: folder.color_code || '#15803D' }} 
                />
                <span>{folder.name}</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${isSelected ? 'bg-emerald-800 text-white' : 'bg-slate-100 text-slate-500'}`}>
                  {folder.file_count || 0}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Files Table Component */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            Files ({files?.length || 0})
          </h2>
        </div>

        <RecentFilesTable
          files={files}
          onDownload={onDownload}
          onShare={onShare}
          onDelete={onDelete}
          onToggleStar={onToggleStar}
          onViewDetails={onViewDetails}
          onOpenUpload={onOpenUpload}
        />
      </div>
    </div>
  );
};
