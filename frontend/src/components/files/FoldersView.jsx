import React from 'react';
import { Folder as FolderIcon, FolderPlus, Pencil, Trash2, ArrowRight, Share2 } from 'lucide-react';
import { EditorialHeading } from '../ui/EditorialHeading';
import { Button } from '../ui/Button';
import { SplitConfirmButton } from '../ui/SplitConfirmButton';

export const FoldersView = ({
  folders = [],
  isReadOnly = false,
  onOpenNewFolder,
  onEditFolder,
  onShareFolder,
  onDeleteFolder,
  onOpenFolderInFiles,
  headingId,
}) => {
  return (
    <div className="space-y-6">
      <EditorialHeading
        headingId={headingId}
        kicker="Hierarchical Organization"
        title="Folders"
        subtitle="Create, rename, color-tag, and manage vault directories without disturbing existing encrypted files."
        actions={
          !isReadOnly ? (
            <Button variant="primary" size="sm" icon={FolderPlus} onClick={onOpenNewFolder}>
              New Folder
            </Button>
          ) : null
        }
      />

      {!folders || folders.length === 0 ? (
        <div className="glass-panel rounded-2xl p-12 text-center animate-fade-in">
          <div className="w-12 h-12 rounded-2xl bg-[#B9FF66] text-[#191A23] flex items-center justify-center mx-auto mb-3">
            <FolderIcon className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2 className="font-serif text-lg font-semibold text-[#101722]">No folders created yet</h2>
          <p className="text-xs text-[#344256] mt-1 max-w-sm mx-auto">
            Organize encrypted files into dedicated folders for cleaner access control and workflow clarity.
          </p>
          {!isReadOnly && (
            <Button variant="primary" size="sm" icon={FolderPlus} onClick={onOpenNewFolder} className="mt-4">
              Create First Folder
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {folders.map((folder) => (
            <div
              key={folder.id}
              className="glass-panel rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-[#191A23]/35 transition-colors"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 shadow-sm"
                    style={{ backgroundColor: folder.color_code || '#191A23' }}
                  >
                    <FolderIcon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-[#101722] truncate">{folder.name}</h3>
                    <p className="text-xs text-[#344256] font-mono">
                      {folder.file_count || 0} active file{folder.file_count === 1 ? '' : 's'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#191A23]/10">
                <button
                  type="button"
                  onClick={() => onOpenFolderInFiles(folder.id)}
                  className="text-xs font-semibold text-[#191A23] hover:text-[#191A23] inline-flex items-center gap-1"
                >
                  Open Files <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>

                {!isReadOnly && (
                  <div className="flex items-center gap-1.5">
                    {folder.organization_id && onShareFolder && (
                      <button
                        type="button"
                        onClick={() => onShareFolder(folder)}
                        aria-label={`Share folder ${folder.name}`}
                        className="p-1.5 rounded-lg text-[#191A23] hover:text-[#191A23] hover:bg-[#B9FF66]/70 transition-colors"
                        title="Share folder with team or member"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onEditFolder(folder)}
                      aria-label={`Rename folder ${folder.name}`}
                      className="p-1.5 rounded-lg text-[#344256] hover:text-[#191A23] hover:bg-[#B9FF66]/70 transition-colors"
                      title="Rename / edit color"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <SplitConfirmButton
                      icon={Trash2}
                      label="Delete"
                      confirmLabel="Delete"
                      cancelLabel="Keep"
                      onConfirm={() => onDeleteFolder(folder.id)}
                    />
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
