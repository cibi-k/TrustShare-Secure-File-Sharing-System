import React, { useState, useEffect } from 'react';
import { useAuth } from './context/AuthContext';
import api from './services/api';

// Layout
import { Sidebar } from './components/layout/Sidebar';
import { Navbar } from './components/layout/Navbar';

// Auth
import { LoginForm } from './components/auth/LoginForm';
import { RegisterForm } from './components/auth/RegisterForm';

// Dashboard
import { StorageStatsWidget } from './components/dashboard/StorageStatsWidget';
import { CategoryGrid } from './components/dashboard/CategoryGrid';
import { RecentFilesTable } from './components/dashboard/RecentFilesTable';
import { RecentActivityList } from './components/dashboard/RecentActivityList';

// Files
import { FileManagementView } from './components/files/FileManagementView';
import { SharedWithMeView } from './components/files/SharedWithMeView';
import { SharedLinkLanding } from './components/files/SharedLinkLanding';
import { AdminGovernanceView } from './components/admin/AdminGovernanceView';
import { ActivityMonitoringView } from './components/activity/ActivityMonitoringView';
import { AuditLogsView } from './components/admin/AuditLogsView';
import { NotificationsView } from './components/notifications/NotificationsView';
import { ReportsView } from './components/reports/ReportsView';
import { StorageAnalyticsView } from './components/analytics/StorageAnalyticsView';
import { SecurityMonitoringView } from './components/security/SecurityMonitoringView';
import { UploadModal } from './components/files/UploadModal';
import { FolderManagerModal } from './components/files/FolderManagerModal';
import { FileShareModal } from './components/files/FileShareModal';
import { FileDetailsDrawer } from './components/files/FileDetailsDrawer';

// Icons
import { ArrowRight, CheckCircle, AlertCircle, X } from 'lucide-react';

export default function App() {
  const { user, loading: authLoading, login, register, logout, refreshUser } = useAuth();

  // Auth page switch state
  const [authView, setAuthView] = useState('login'); // 'login' | 'register'

  // Navigation & filters
  const [sharedTokenParam, setSharedTokenParam] = useState(() =>
    new URLSearchParams(window.location.search).get('share')
  );
  const [currentTab, setCurrentTab] = useState('dashboard'); // 'dashboard' | 'files' | 'shared-with-me' | 'starred' | 'trash' | 'admin'
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [stats, setStats] = useState(null);
  const [files, setFiles] = useState([]);
  const [sharedWithMe, setSharedWithMe] = useState([]);
  const [folders, setFolders] = useState([]);
  const [activeFolderId, setActiveFolderId] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingData, setLoadingData] = useState(false);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);

  // Modals & Drawer state
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isNewFolderOpen, setIsNewFolderOpen] = useState(false);
  const [shareFileTarget, setShareFileTarget] = useState(null);
  const [detailFileTarget, setDetailFileTarget] = useState(null);

  // Toast feedback state
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
  };

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const isReadOnly = user?.role === 'Guest';

  // Fetch Dashboard Stats
  const fetchStats = async () => {
    if (!localStorage.getItem('trustshare_token')) return;
    try {
      const res = await api.get('/dashboard/stats');
      setStats(res.data);
    } catch (err) {
      if (err.response?.status !== 401) {
        console.error('Failed to load dashboard statistics:', err);
      }
    }
  };

  // Fetch Unread Notification Count
  const fetchUnreadNotifCount = async () => {
    if (!localStorage.getItem('trustshare_token')) return;
    try {
      const res = await api.get('/notifications/unread-count');
      setUnreadNotifCount(res.data?.unread_count ?? 0);
    } catch {}
  };

  // Fetch Folders
  const fetchFolders = async () => {
    try {
      const res = await api.get('/folders');
      setFolders(res.data);
    } catch (err) {
      console.error('Failed to load folders:', err);
    }
  };

  // Fetch Files
  const fetchFiles = async () => {
    setLoadingData(true);
    try {
      const params = {};
      if (currentTab === 'starred') {
        params.is_starred = true;
      } else if (currentTab === 'trash') {
        params.is_trashed = true;
      } else {
        params.is_trashed = false;
        if (activeFolderId) {
          params.folder_id = activeFolderId;
        }
      }

      if (selectedCategory) {
        params.category = selectedCategory;
      }
      if (searchQuery.trim()) {
        params.search = searchQuery.trim();
      }

      const res = await api.get('/files', { params });
      setFiles(res.data);
    } catch (err) {
      console.error('Failed to load files:', err);
    } finally {
      setLoadingData(false);
    }
  };

  const reloadAll = () => {
    fetchStats();
    fetchFolders();
    fetchFiles();
    fetchUnreadNotifCount();
    if (currentTab === 'shared-with-me') {
      fetchSharedWithMe();
    }
    refreshUser();
  };

  const fetchSharedWithMe = async () => {
    setLoadingData(true);
    try {
      const res = await api.get('/files/shared-with-me');
      setSharedWithMe(res.data);
    } catch (err) {
      console.error('Failed to load shared files:', err);
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    if (!user) {
      setCurrentTab('dashboard');
      setActiveFolderId(null);
      setSelectedCategory(null);
      setSearchQuery('');
      setStats(null);
      setFiles([]);
      setSharedWithMe([]);
      setFolders([]);
      setUnreadNotifCount(0);
      return;
    }
    fetchStats();
    fetchFolders();
    fetchUnreadNotifCount();
    const timer = setInterval(fetchUnreadNotifCount, 30000);
    return () => clearInterval(timer);
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    if (currentTab === 'shared-with-me') {
      fetchSharedWithMe();
    } else if (
      ![
        'admin',
        'activities',
        'audit-logs',
        'notifications',
        'reports',
        'storage-analytics',
        'security-monitoring',
      ].includes(currentTab)
    ) {
      fetchFiles();
    }
  }, [user?.id, currentTab, activeFolderId, selectedCategory, searchQuery]);

  // Handler: File Upload
  const handleUploadSuccess = async (formData, onProgress) => {
    const res = await api.post('/files/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (progressEvent) => {
        if (onProgress && progressEvent.total) {
          const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          onProgress(percent);
        }
      },
    });
    reloadAll();
    showToast(`Uploaded "${res.data.original_name}"`);
    return res.data;
  };

  // Handler: Create Folder
  const handleCreateFolder = async (name, color_code) => {
    await api.post('/folders', {
      name,
      color_code,
      parent_id: activeFolderId,
    });
    fetchFolders();
    showToast(`Folder "${name}" created`);
  };

  // Handler: Delete Folder
  const handleDeleteFolder = async (folderId) => {
    if (window.confirm('Delete this folder? Files inside will remain in root.')) {
      try {
        await api.delete(`/folders/${folderId}`);
        setActiveFolderId(null);
        fetchFolders();
        fetchFiles();
        showToast('Folder deleted');
      } catch (err) {
        showToast(err.response?.data?.detail || 'Failed to delete folder.', 'error');
      }
    }
  };

  // Handler: Download File
  const handleDownload = async (file) => {
    try {
      const response = await api.get(`/files/${file.id}/download`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', file.original_name);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      fetchStats();
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to download file.', 'error');
    }
  };

  // Handler: Toggle Star
  const handleToggleStar = async (file) => {
    try {
      await api.patch(`/files/${file.id}`, {
        is_starred: !file.is_starred,
      });
      fetchFiles();
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to update file.', 'error');
    }
  };

  // Handler: Delete File
  const handleDelete = async (file) => {
    const isTrashTab = currentTab === 'trash';
    const message = isTrashTab
      ? `Permanently delete '${file.original_name}'? This cannot be undone.`
      : `Move '${file.original_name}' to trash?`;

    if (window.confirm(message)) {
      try {
        await api.delete(`/files/${file.id}`, {
          params: { permanent: isTrashTab },
        });
        if (detailFileTarget?.id === file.id) {
          setDetailFileTarget(null);
        }
        reloadAll();
        showToast(isTrashTab ? 'File permanently deleted' : 'Moved to trash');
      } catch (err) {
        showToast(err.response?.data?.detail || 'Failed to delete file.', 'error');
      }
    }
  };

  // Handler: Restore File from Trash
  const handleRestoreFile = async (file) => {
    try {
      await api.patch(`/files/${file.id}`, { is_trashed: false });
      reloadAll();
      showToast(`Restored "${file.original_name}"`);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to restore file.', 'error');
    }
  };

  // Handler: Rename File
  const handleRenameFile = async (file, newName) => {
    try {
      const res = await api.patch(`/files/${file.id}`, { original_name: newName });
      setDetailFileTarget(res.data);
      reloadAll();
      showToast(`Renamed to "${res.data.original_name}"`);
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to rename file.', 'error');
    }
  };

  // Handler: Move File to Folder
  const handleMoveFile = async (file, folderId) => {
    try {
      const res = await api.patch(`/files/${file.id}`, { folder_id: folderId || '' });
      setDetailFileTarget(res.data);
      reloadAll();
      showToast('Updated folder location');
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to move file.', 'error');
    }
  };

  // Public shared link view (?share=<token>)
  if (sharedTokenParam) {
    return (
      <SharedLinkLanding
        shareToken={sharedTokenParam}
        onBackToApp={() => {
          window.history.replaceState({}, '', window.location.pathname);
          setSharedTokenParam(null);
        }}
      />
    );
  }

  // Loading state
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="text-center space-y-3 animate-fade-in">
          <div className="w-8 h-8 border-2 border-[#15803D] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-medium text-slate-500">Loading TrustShare...</p>
        </div>
      </div>
    );
  }

  // Unauthenticated: Minimal Login / Register
  if (!user) {
    return (
      <div className="min-h-screen bg-white relative flex items-center justify-center p-4 sm:p-6 overflow-hidden">
        {/* Subtle soft green ambient glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(220,252,231,0.55),_transparent_60%)]"
        />

        <main key={authView} className="relative z-10 w-full flex justify-center">
          {authView === 'login' ? (
            <LoginForm
              onLogin={login}
              onSwitchToRegister={() => setAuthView('register')}
            />
          ) : (
            <RegisterForm
              onRegister={register}
              onSwitchToLogin={() => setAuthView('login')}
            />
          )}
        </main>
      </div>
    );
  }

  // Authenticated Application
  return (
    <div className="min-h-screen bg-slate-50/40 flex">
      {/* Sidebar */}
      <Sidebar
        currentTab={currentTab}
        onSelectTab={(tab) => {
          setCurrentTab(tab);
          setSelectedCategory(null);
          setActiveFolderId(null);
        }}
        storageStats={stats?.storage}
        unreadNotifications={unreadNotifCount}
        userRole={user.role}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <Navbar
          user={user}
          onLogout={logout}
          onOpenUpload={() => setIsUploadOpen(true)}
          onOpenNewFolder={() => setIsNewFolderOpen(true)}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          unreadNotifications={unreadNotifCount}
          onUnreadCountChange={setUnreadNotifCount}
          onOpenNotifications={() => setCurrentTab('notifications')}
        />

        <main
          key={`${currentTab}-${activeFolderId || 'root'}`}
          className="p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6 flex-1 animate-slide-up"
        >
          {currentTab === 'dashboard' ? (
            <>
              <StorageStatsWidget
                stats={stats}
                userName={user.full_name}
                userRole={user.role}
                onOpenUpload={() => setIsUploadOpen(true)}
              />

              {/* Category Filter Strip */}
              <CategoryGrid
                categories={stats?.categories}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
              />

              {/* Recent Files & Activity */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                <div className="lg:col-span-2 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900">
                      {selectedCategory
                        ? `${selectedCategory.charAt(0).toUpperCase() + selectedCategory.slice(1)} Files`
                        : 'Recent Files'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setCurrentTab('files')}
                      className="text-xs text-[#15803D] hover:text-[#166534] font-medium inline-flex items-center gap-1 transition-colors"
                    >
                      View all <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {loadingData && files.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center text-xs text-slate-400">
                      Loading files...
                    </div>
                  ) : (
                    <RecentFilesTable
                      files={files}
                      onDownload={handleDownload}
                      onShare={(f) => setShareFileTarget(f)}
                      onDelete={handleDelete}
                      onToggleStar={handleToggleStar}
                      onViewDetails={(f) => setDetailFileTarget(f)}
                      onOpenUpload={() => setIsUploadOpen(true)}
                      isReadOnly={isReadOnly}
                    />
                  )}
                </div>

                <div className="lg:col-span-1">
                  <RecentActivityList activities={stats?.recent_activities} />
                </div>
              </div>
            </>
          ) : currentTab === 'shared-with-me' ? (
            <SharedWithMeView
              items={sharedWithMe}
              loading={loadingData}
              onDownload={handleDownload}
              onViewDetails={(f) => setDetailFileTarget(f)}
            />
          ) : currentTab === 'activities' ? (
            <ActivityMonitoringView currentUser={user} />
          ) : currentTab === 'notifications' ? (
            <NotificationsView
              currentUser={user}
              onUnreadCountChange={setUnreadNotifCount}
              onToast={showToast}
            />
          ) : currentTab === 'audit-logs' && user.role === 'Admin' ? (
            <AuditLogsView />
          ) : currentTab === 'reports' && user.role === 'Admin' ? (
            <ReportsView onToast={showToast} />
          ) : currentTab === 'storage-analytics' && user.role === 'Admin' ? (
            <StorageAnalyticsView />
          ) : currentTab === 'security-monitoring' && user.role === 'Admin' ? (
            <SecurityMonitoringView onToast={showToast} />
          ) : currentTab === 'admin' && user.role === 'Admin' ? (
            <AdminGovernanceView currentUser={user} onToast={showToast} />
          ) : (
            <FileManagementView
              currentTab={currentTab}
              files={files}
              folders={folders}
              activeFolderId={activeFolderId}
              onSelectFolder={setActiveFolderId}
              onOpenNewFolder={() => setIsNewFolderOpen(true)}
              onDeleteFolder={handleDeleteFolder}
              onDownload={handleDownload}
              onShare={(f) => setShareFileTarget(f)}
              onDelete={handleDelete}
              onRestore={handleRestoreFile}
              onToggleStar={handleToggleStar}
              onViewDetails={(f) => setDetailFileTarget(f)}
              onOpenUpload={() => setIsUploadOpen(true)}
              isReadOnly={isReadOnly}
            />
          )}
        </main>
      </div>

      {/* Upload File Modal */}
      <UploadModal
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        onUploadSuccess={handleUploadSuccess}
        folders={folders}
        defaultFolderId={currentTab === 'files' ? activeFolderId || '' : ''}
      />

      {/* New Folder Modal */}
      <FolderManagerModal
        isOpen={isNewFolderOpen}
        onClose={() => setIsNewFolderOpen(false)}
        onCreateFolder={handleCreateFolder}
      />

      {/* Share File Modal */}
      <FileShareModal
        isOpen={!!shareFileTarget}
        onClose={() => setShareFileTarget(null)}
        file={shareFileTarget}
      />

      {/* File Details Drawer */}
      <FileDetailsDrawer
        isOpen={!!detailFileTarget}
        onClose={() => setDetailFileTarget(null)}
        file={detailFileTarget}
        folders={folders}
        currentUserId={user.id}
        onDownload={handleDownload}
        onShare={(f) => {
          setDetailFileTarget(null);
          setShareFileTarget(f);
        }}
        onDelete={handleDelete}
        onRestore={handleRestoreFile}
        onRename={handleRenameFile}
        onMoveFolder={handleMoveFile}
        isReadOnly={isReadOnly}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-xs font-medium animate-slide-up ${
            toast.type === 'error'
              ? 'bg-white border-rose-200 text-rose-700'
              : 'bg-white border-[#DCFCE7] text-[#166534]'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
          ) : (
            <CheckCircle className="w-4 h-4 text-[#15803D] shrink-0" />
          )}
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-slate-600 ml-1"
            aria-label="Dismiss"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
