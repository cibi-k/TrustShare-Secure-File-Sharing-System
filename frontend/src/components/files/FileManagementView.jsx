import React from 'react';
import {
  Folder as FolderIcon,
  FolderPlus,
  Pencil,
  Trash2,
  ChevronRight,
  Plus,
} from 'lucide-react';
import { RecentFilesTable } from '../dashboard/RecentFilesTable';
import { Button } from '../ui/Button';
import { EditorialHeading } from '../ui/EditorialHeading';
import { SplitConfirmButton } from '../ui/SplitConfirmButton';

export const FileManagementView = ({
  currentTab,
  files,
  folders,
  activeFolderId,
  onSelectFolder,
  onOpenNewFolder,
  onEditFolder,
  onDeleteFolder,
  onDownload,
  onPreview,
  onShare,
  onDelete,
  onRestore,
  onToggleStar,
  onViewDetails,
  onOpenUpload,
  isReadOnly = false,
  headingId,
}) => {
  const activeFolder = folders?.find((f) => f.id === activeFolderId);

  const getViewTitle = () => {
    if (currentTab === 'starred') return 'Starred Files';
    if (currentTab === 'trash') return 'Vault Trash';
    return activeFolder ? activeFolder.name : 'My Files';
  };

  return (
    <div className="space-y-6">
      {currentTab === 'files' && activeFolder && (
        <nav aria-label="Folder breadcrumb" className="flex items-center gap-1.5 text-xs text-[#344256]">
          <button
            type="button"
            onClick={() => onSelectFolder(null)}
            className="hover:text-[#15803D] font-medium transition-colors"
          >
            My Files
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-[#344256]/60" aria-hidden="true" />
          <span className="font-semibold text-[#101722]">{activeFolder.name}</span>
        </nav>
      )}

      <EditorialHeading
        headingId={headingId}
        kicker={
          currentTab === 'trash'
            ? 'Soft-Deleted Items'
            : currentTab === 'starred'
            ? 'Pinned Custody'
            : 'Encrypted File Custody'
        }
        title={getViewTitle()}
        subtitle={
          currentTab === 'trash'
            ? 'Restore items back to your workspace or confirm permanent removal to free vault storage.'
            : 'Browse folders, preview decrypted contents, inspect SHA-256 checksums, and issue scoped shares.'
        }
        actions={
          !isReadOnly && currentTab !== 'trash' ? (
            <>
              {activeFolder && currentTab === 'files' && (
                <>
                  {onEditFolder && (
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={Pencil}
                      onClick={() => onEditFolder(activeFolder)}
                    >
                      Rename Folder
                    </Button>
                  )}
                  <SplitConfirmButton
                    icon={Trash2}
                    label="Delete Folder"
                    confirmLabel="Delete Folder"
                    cancelLabel="Keep"
                    onConfirm={() => onDeleteFolder(activeFolder.id)}
                  />
                </>
              )}
              {currentTab === 'files' && (
                <Button variant="secondary" size="sm" icon={FolderPlus} onClick={onOpenNewFolder}>
                  New Folder
                </Button>
              )}
              <Button variant="primary" size="sm" icon={Plus} onClick={onOpenUpload}>
                Upload File
              </Button>
            </>
          ) : null
        }
      />

      {/* Folders Strip (Shown in My Files view) */}
      {currentTab === 'files' && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#344256]">
              Folders ({folders?.length || 0})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={activeFolderId === null}
              onClick={() => onSelectFolder(null)}
              className={`group px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2 border transition-all duration-150 ${
                activeFolderId === null
                  ? 'bg-[#0B2418] text-[#DCFCE7] border-[#0B2418] shadow-sm'
                  : 'glass-panel text-[#344256] hover:text-[#166534] hover:border-[#15803D]/35'
              }`}
            >
              <FolderIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>All Folders</span>
            </button>

            {folders &&
              folders.map((folder) => {
                const isSelected = activeFolderId === folder.id;
                return (
                  <button
                    key={folder.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelectFolder(folder.id)}
                    className={`group px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2 border transition-all duration-150 ${
                      isSelected
                        ? 'bg-[#DCFCE7] text-[#166534] border-[#15803D]/45 font-semibold shadow-sm'
                        : 'glass-panel text-[#344256] hover:text-[#166534] hover:border-[#15803D]/35'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: folder.color_code || '#15803D' }}
                      aria-hidden="true"
                    />
                    <span className="truncate max-w-[140px]">{folder.name}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono font-semibold ${
                        isSelected ? 'bg-white text-[#166534]' : 'bg-[#F7F8FA] text-[#344256]'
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

      <RecentFilesTable
        files={files}
        onDownload={onDownload}
        onPreview={onPreview}
        onShare={onShare}
        onDelete={onDelete}
        onRestore={onRestore}
        onToggleStar={onToggleStar}
        onViewDetails={onViewDetails}
        onOpenUpload={currentTab !== 'trash' ? onOpenUpload : undefined}
        isReadOnly={isReadOnly}
        isTrashView={currentTab === 'trash'}
      />
    </div>
  );
};
