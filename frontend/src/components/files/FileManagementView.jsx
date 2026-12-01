import React from 'react';
import {
  Folder as FolderIcon,
  FolderPlus,
  Trash2,
  ChevronRight,
  Plus
} from 'lucide-react';
import { RecentFilesTable } from '../dashboard/RecentFilesTable';
import { Button } from '../ui/Button';

export const FileManagementView = ({
  currentTab,
  files,
  folders,
  activeFolderId,
  onSelectFolder,
  onOpenNewFolder,
  onDeleteFolder,
  onDownload,
  onShare,
  onDelete,
  onRestore,
  onToggleStar,
  onViewDetails,
  onOpenUpload,
  isReadOnly = false
}) => {
  const activeFolder = folders?.find((f) => f.id === activeFolderId);

  const getViewTitle = () => {
    if (currentTab === 'starred') return 'Starred Files';
    if (currentTab === 'trash') return 'Trash';
    return activeFolder ? activeFolder.name : 'My Files';
  };

  return (
    <div className="space-y-6">
      {/* Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          {currentTab === 'files' && (
            <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
              <button
                type="button"
                onClick={() => onSelectFolder(null)}
                className="hover:text-[#15803D] font-medium transition-colors"
              >
                My Files
              </button>
              {activeFolder && (
                <>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  <span className="font-semibold text-slate-800">{activeFolder.name}</span>
                </>
              )}
            </div>
          )}
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {getViewTitle()}
          </h1>
        </div>

        {!isReadOnly && currentTab !== 'trash' && (
          <div className="flex flex-wrap items-center gap-2">
            {activeFolder && currentTab === 'files' && (
              <Button
                variant="danger"
                size="sm"
                icon={Trash2}
                onClick={() => onDeleteFolder(activeFolder.id)}
              >
                Delete Folder
              </Button>
            )}
            {currentTab === 'files' && (
              <Button
                variant="secondary"
                size="sm"
                icon={FolderPlus}
                onClick={onOpenNewFolder}
              >
                New Folder
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              icon={Plus}
              onClick={onOpenUpload}
            >
              Upload File
            </Button>
          </div>
        )}
      </div>

      {/* Folders Strip (Shown in My Files view) */}
      {currentTab === 'files' && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">
              Folders ({folders?.length || 0})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onSelectFolder(null)}
              className={`group px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2 border transition-all duration-150 ${
                activeFolderId === null
                  ? 'bg-[#15803D] text-white border-[#15803D] shadow-sm'
                  : 'bg-white text-slate-700 hover:bg-[#F0FDF4] hover:text-[#166534] border-slate-200/80 hover:border-[#15803D]/35'
              }`}
            >
              <FolderIcon className="w-3.5 h-3.5 transition-transform duration-150 group-hover:scale-110" />
              <span>All Folders</span>
            </button>

            {folders &&
              folders.map((folder) => {
                const isSelected = activeFolderId === folder.id;
                return (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={() => onSelectFolder(folder.id)}
                    className={`group px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2 border transition-all duration-150 ${
                      isSelected
                        ? 'bg-[#DCFCE7] text-[#166534] border-[#15803D]/40 font-semibold'
                        : 'bg-white text-slate-700 hover:bg-[#F0FDF4] hover:text-[#166534] border-slate-200/80 hover:border-[#15803D]/35'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: folder.color_code || '#15803D' }}
                    />
                    <span className="truncate max-w-[140px]">{folder.name}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-semibold ${
                        isSelected
                          ? 'bg-white text-[#166534]'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {folder.file_count || 0}
                    </span>
                  </button>
                );
              })}
          </div>
        </div>
      )}

      {/* Files Table */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-medium text-slate-500">
            Files ({files?.length || 0})
          </h2>
        </div>

        <RecentFilesTable
          files={files}
          onDownload={onDownload}
          onShare={onShare}
          onDelete={onDelete}
          onRestore={onRestore}
          onToggleStar={onToggleStar}
          onViewDetails={onViewDetails}
          onOpenUpload={onOpenUpload}
          isReadOnly={isReadOnly}
          isTrashView={currentTab === 'trash'}
        />
      </div>
    </div>
  );
};
