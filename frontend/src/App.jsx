import React, { Suspense, lazy, useEffect, useState } from 'react';
import { ArrowRight, CheckCircle, AlertCircle, X } from 'lucide-react';
import { useAuth } from './context/AuthContext';
import api, { getAccessToken } from './services/api';
import {
  ADMIN_ONLY_TABS,
  AUTH_TO_PATH,
  TAB_METADATA,
  TAB_TO_PATH,
  applyRouteMetadata,
  parseUrlPath,
} from './utils/seo';

// Layout & Public Entry
import { Sidebar } from './components/layout/Sidebar';
import { Navbar } from './components/layout/Navbar';
import { LandingPage } from './components/landing/LandingPage';
import { LoginForm } from './components/auth/LoginForm';
import { RegisterForm } from './components/auth/RegisterForm';
import { EmailActionView } from './components/auth/EmailActionView';

// Dashboard & Core Workspace
import { StorageStatsWidget } from './components/dashboard/StorageStatsWidget';
import { CategoryGrid } from './components/dashboard/CategoryGrid';
import { RecentFilesTable } from './components/dashboard/RecentFilesTable';
import { RecentActivityList } from './components/dashboard/RecentActivityList';
import { FileManagementView } from './components/files/FileManagementView';
import { FoldersView } from './components/files/FoldersView';
import { SharedWithMeView } from './components/files/SharedWithMeView';
import { SharedByMeView } from './components/files/SharedByMeView';
import { SharedLinkLanding } from './components/files/SharedLinkLanding';
import { UploadModal } from './components/files/UploadModal';
import { FolderManagerModal } from './components/files/FolderManagerModal';
import { FileShareModal } from './components/files/FileShareModal';
import { FileDetailsDrawer } from './components/files/FileDetailsDrawer';
import { SkeletonCard } from './components/ui/SkeletonCard';
import { AccessDeniedView, NotFoundView } from './components/ui/StatusErrorView';

// Lazy-loaded Governance, Security, Analytics, Settings & Preview Modules
const FilePreviewModal = lazy(() =>
  import('./components/files/FilePreviewModal').then((m) => ({ default: m.FilePreviewModal }))
);
const ActivityMonitoringView = lazy(() =>
  import('./components/activity/ActivityMonitoringView').then((m) => ({ default: m.ActivityMonitoringView }))
);
const AuditLogsView = lazy(() =>
  import('./components/admin/AuditLogsView').then((m) => ({ default: m.AuditLogsView }))
);
const NotificationsView = lazy(() =>
  import('./components/notifications/NotificationsView').then((m) => ({ default: m.NotificationsView }))
);
const ReportsView = lazy(() =>
  import('./components/reports/ReportsView').then((m) => ({ default: m.ReportsView }))
);
const StorageAnalyticsView = lazy(() =>
  import('./components/analytics/StorageAnalyticsView').then((m) => ({ default: m.StorageAnalyticsView }))
);
const SecurityMonitoringView = lazy(() =>
  import('./components/security/SecurityMonitoringView').then((m) => ({ default: m.SecurityMonitoringView }))
);
const AdminGovernanceView = lazy(() =>
  import('./components/admin/AdminGovernanceView').then((m) => ({ default: m.AdminGovernanceView }))
);
const SettingsView = lazy(() =>
  import('./components/settings/SettingsView').then((m) => ({ default: m.SettingsView }))
);

export default function App() {
  const { user, loading: authLoading, login, loginWithGoogle, register, logout, refreshUser } = useAuth();

  // Public auth flow state ('landing' | 'login' | 'register') initialized from URL path
  const [authView, setAuthView] = useState(() => parseUrlPath(window.location.pathname).authView);

  // Navigation & filters
  const [sharedTokenParam, setSharedTokenParam] = useState(() =>
    new URLSearchParams(window.location.search).get('share')
  );
  const [currentTab, setCurrentTab] = useState(() => parseUrlPath(window.location.pathname).tab);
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
  const [recentNotifs, setRecentNotifs] = useState([]);

  // Modals & Drawer state
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isNewFolderOpen, setIsNewFolderOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState(null);
  const [shareFileTarget, setShareFileTarget] = useState(null);
  const [detailFileTarget, setDetailFileTarget] = useState(null);
  const [previewFileTarget, setPreviewFileTarget] = useState(null);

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

  // Dynamic route SEO & private workspace noindex governance
  useEffect(() => {
    if (sharedTokenParam) {
      applyRouteMetadata(TAB_METADATA.shared);
      return;
    }
    if (!user) {
      applyRouteMetadata(TAB_METADATA[authView] || TAB_METADATA.landing);
      return;
    }
    applyRouteMetadata(TAB_METADATA[currentTab] || TAB_METADATA.dashboard);
  }, [user, authView, currentTab, sharedTokenParam]);

  const syncBrowserUrl = (targetPath, replace = false) => {
    if (typeof window === 'undefined') return;
    if (new URLSearchParams(window.location.search).get('share')) return;
    if (window.location.pathname === targetPath) return;
    const method = replace ? 'replaceState' : 'pushState';
    window.history[method]({}, '', targetPath);
  };

  useEffect(() => {
    const handlePopState = () => {
      const nextShare = new URLSearchParams(window.location.search).get('share');
      setSharedTokenParam(nextShare);
      if (nextShare) return;
      const parsed = parseUrlPath(window.location.pathname);
      setAuthView(parsed.authView);
      const safeTab =
        user && ADMIN_ONLY_TABS.has(parsed.tab) && user.role !== 'Admin'
          ? 'access-denied'
          : parsed.tab;
      setCurrentTab(safeTab);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [user?.role]);

  const navigateAuth = (nextAuth) => {
    setAuthView(nextAuth);
    syncBrowserUrl(AUTH_TO_PATH[nextAuth] || '/', false);
  };

  const handleLogout = async () => {
    await logout();
    setAuthView('landing');
    setCurrentTab('dashboard');
    syncBrowserUrl('/', false);
  };

  const navigateWithTransition = (nextTab) => {
    if (ADMIN_ONLY_TABS.has(nextTab) && user?.role !== 'Admin') return;

    const update = () => {
      setCurrentTab(nextTab);
      setSelectedCategory(null);
      setActiveFolderId(null);
      syncBrowserUrl(TAB_TO_PATH[nextTab] || '/', false);
    };

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduceMotion || typeof document.startViewTransition !== 'function') {
      update();
      setTimeout(() => document.getElementById('workspace-view-heading')?.focus(), 40);
      return;
    }
    const transition = document.startViewTransition(update);
    transition.finished.finally(() => {
      document.getElementById('workspace-view-heading')?.focus();
    });
  };

  const isReadOnly = user?.role === 'Guest';

  // Fetch Dashboard Stats
  const fetchStats = async () => {
    if (!getAccessToken()) return;
    try {
      const res = await api.get('/dashboard/stats');
      setStats(res.data);
    } catch (err) {
      if (err.response?.status !== 401) {
        console.error('Failed to load dashboard statistics:', err);
      }
    }
  };

  // Fetch Notification count & recent snapshot
  const fetchNotificationsSummary = async () => {
    if (!getAccessToken()) return;
    try {
      const res = await api.get('/notifications', { params: { page: 1, page_size: 4 } });
      setUnreadNotifCount(res.data?.unread_count ?? 0);
      setRecentNotifs(res.data?.items || []);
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
    fetchNotificationsSummary();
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
    if (authLoading) return;
    if (!user) {
      setActiveFolderId(null);
      setSelectedCategory(null);
      setSearchQuery('');
      setStats(null);
      setFiles([]);
      setSharedWithMe([]);
      setFolders([]);
      setUnreadNotifCount(0);
      setRecentNotifs([]);
      return;
    }

    if (ADMIN_ONLY_TABS.has(currentTab) && user.role !== 'Admin') {
      setCurrentTab('access-denied');
    } else if (window.location.pathname === '/login' || window.location.pathname === '/register') {
      syncBrowserUrl(TAB_TO_PATH[currentTab] || '/', true);
    }

    fetchStats();
    fetchFolders();
    fetchNotificationsSummary();
    const timer = setInterval(fetchNotificationsSummary, 30000);
    return () => clearInterval(timer);
  }, [user?.id, authLoading]);

  useEffect(() => {
    if (!user) return;
    if (currentTab === 'shared-with-me') {
      fetchSharedWithMe();
    } else if (
      ![
        'admin',
        'folders',
        'shared-by-me',
        'activities',
        'audit-logs',
        'notifications',
        'reports',
        'storage-analytics',
        'security-monitoring',
        'settings',
        'access-denied',
        'not-found',
      ].includes(currentTab)
    ) {
      fetchFiles();
    }
  }, [user?.id, currentTab, activeFolderId, selectedCategory, searchQuery]);

  // Handler: File Upload (Single & Multi-File Batch)
  const handleUploadSuccess = async (formData, onProgress, options = {}) => {
    if (options.finalizeBatch) {
      reloadAll();
      if (options.successCount > 0) {
        showToast(
          options.successCount === 1
            ? 'Uploaded 1 encrypted file'
            : `Uploaded ${options.successCount} encrypted files`
        );
      }
      return null;
    }

    const res = await api.post('/files/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (progressEvent) => {
        if (onProgress && progressEvent.total) {
          const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          onProgress(percent);
        }
      },
    });
    if (!options.skipReload) {
      reloadAll();
    }
    if (!options.silent) {
      showToast(`Uploaded encrypted "${res.data.original_name}"`);
    }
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

  // Handler: Rename / Update Folder
  const handleSaveFolder = async (folderId, name, color_code) => {
    await api.patch(`/folders/${folderId}`, { name, color_code });
    fetchFolders();
    showToast(`Folder updated to "${name}"`);
  };

  // Handler: Delete Folder (confirmed inline via SplitConfirmButton)
  const handleDeleteFolder = async (folderId) => {
    try {
      await api.delete(`/folders/${folderId}`);
      setActiveFolderId(null);
      fetchFolders();
      fetchFiles();
      showToast('Folder deleted');
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to delete folder.', 'error');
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
      showToast(`Downloaded & verified "${file.original_name}"`);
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

  // Handler: Delete File (confirmed inline via SplitConfirmButton)
  const handleDelete = async (file) => {
    const isTrashTab = currentTab === 'trash' || file.is_trashed;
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
          window.history.replaceState({}, '', '/login');
          setSharedTokenParam(null);
          setAuthView('login');
        }}
      />
    );
  }

  // Initial session validation state
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center editorial-backdrop">
        <div className="text-center space-y-3 animate-fade-in">
          <div className="w-8 h-8 border-2 border-[#15803D] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-medium text-[#344256]">Verifying TrustShare session...</p>
        </div>
      </div>
    );
  }

  // Verification view works seamlessly whether signed in or signed out
  if (authView === 'verify-email') {
    const emailToken = new URLSearchParams(window.location.search).get('token');
    return (
      <div className="min-h-screen editorial-backdrop relative flex items-center justify-center p-4 sm:p-6 overflow-hidden">
        <main className="relative z-10 w-full flex justify-center">
          <EmailActionView
            mode="verify-email"
            token={emailToken}
            onSuccessRefresh={refreshUser}
            onBackToLogin={() => {
              if (user) {
                setAuthView('landing');
                navigateWithTransition('dashboard');
              } else {
                navigateAuth('login');
              }
            }}
            onBackToLanding={() => {
              setAuthView('landing');
              syncBrowserUrl('/', false);
            }}
          />
        </main>
      </div>
    );
  }

  // Unauthenticated Routes: Editorial Landing Page, Login, Register, Password Reset, or 404 Not Found
  if (!user) {
    if (authView === 'not-found') {
      return (
        <div className="min-h-screen editorial-backdrop flex items-center justify-center p-4 sm:p-6">
          <NotFoundView
            path={window.location.pathname}
            authenticated={false}
            onReturn={() => navigateAuth('landing')}
          />
        </div>
      );
    }
    if (authView === 'landing') {
      return (
        <LandingPage
          onGoLogin={() => navigateAuth('login')}
          onGoRegister={() => navigateAuth('register')}
        />
      );
    }
    if (authView === 'forgot-password' || authView === 'reset-password') {
      const emailToken = new URLSearchParams(window.location.search).get('token');
      return (
        <div className="min-h-screen editorial-backdrop relative flex items-center justify-center p-4 sm:p-6 overflow-hidden">
          <main key={authView} className="relative z-10 w-full flex justify-center">
            <EmailActionView
              mode={authView}
              token={emailToken}
              onBackToLogin={() => navigateAuth('login')}
              onBackToLanding={() => navigateAuth('landing')}
            />
          </main>
        </div>
      );
    }

    return (
      <div className="min-h-screen editorial-backdrop relative flex items-center justify-center p-4 sm:p-6 overflow-hidden">
        <main key={authView} className="relative z-10 w-full flex justify-center">
          {authView === 'login' ? (
            <LoginForm
              onLogin={login}
              onGoogleLogin={loginWithGoogle}
              onForgotPassword={() => navigateAuth('forgot-password')}
              onSwitchToRegister={() => navigateAuth('register')}
              onBackToLanding={() => navigateAuth('landing')}
            />
          ) : (
            <RegisterForm
              onRegister={register}
              onSwitchToLogin={() => navigateAuth('login')}
              onBackToLanding={() => navigateAuth('landing')}
            />
          )}
        </main>
      </div>
    );
  }

  // Authenticated Workspace Shell
  return (
    <div className="min-h-screen editorial-backdrop flex overflow-x-hidden">
      <a href="#workspace-main" className="skip-link visually-hidden">
        Skip to workspace content
      </a>

      <Sidebar
        currentTab={currentTab}
        onSelectTab={navigateWithTransition}
        storageStats={stats?.storage}
        unreadNotifications={unreadNotifCount}
        userRole={user.role}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Navbar
          user={user}
          onLogout={handleLogout}
          onOpenUpload={() => setIsUploadOpen(true)}
          onOpenNewFolder={() => setIsNewFolderOpen(true)}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          unreadNotifications={unreadNotifCount}
          onUnreadCountChange={setUnreadNotifCount}
          onOpenNotifications={() => navigateWithTransition('notifications')}
          onOpenSettings={() => navigateWithTransition('settings')}
        />

        <main
          id="workspace-main"
          key={`${currentTab}-${activeFolderId || 'root'}`}
          className="p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6 flex-1 animate-slide-up"
        >
          {currentTab === 'dashboard' ? (
            <>
              <StorageStatsWidget
                stats={stats}
                userName={user.full_name}
                userRole={user.role}
                unreadNotifications={unreadNotifCount}
                onOpenUpload={() => setIsUploadOpen(true)}
                onOpenNewFolder={() => setIsNewFolderOpen(true)}
                onNavigate={navigateWithTransition}
                headingId="workspace-view-heading"
              />

              <CategoryGrid
                categories={stats?.categories}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
              />

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                <div className="lg:col-span-2 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-serif text-lg font-semibold text-[#101722]">
                      {selectedCategory
                        ? `${selectedCategory.charAt(0).toUpperCase() + selectedCategory.slice(1)} Files`
                        : 'Recent Vault Files'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => navigateWithTransition('files')}
                      className="text-xs text-[#15803D] hover:text-[#166534] font-semibold inline-flex items-center gap-1 transition-colors"
                    >
                      Open My Files <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {loadingData && files.length === 0 ? (
                    <SkeletonCard rows={4} label="Loading recent files..." />
                  ) : (
                    <RecentFilesTable
                      files={files}
                      onDownload={handleDownload}
                      onPreview={(f) => setPreviewFileTarget(f)}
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
                  <RecentActivityList
                    activities={stats?.recent_activities}
                    notifications={recentNotifs}
                    userRole={user.role}
                    onOpenNotifications={() => navigateWithTransition('notifications')}
                    onOpenActivities={() => navigateWithTransition('activities')}
                    onOpenSecurityCenter={() => navigateWithTransition('security-monitoring')}
                  />
                </div>
              </div>
            </>
          ) : currentTab === 'folders' ? (
            <FoldersView
              folders={folders}
              isReadOnly={isReadOnly}
              onOpenNewFolder={() => {
                setEditingFolder(null);
                setIsNewFolderOpen(true);
              }}
              onEditFolder={(folder) => {
                setEditingFolder(folder);
                setIsNewFolderOpen(true);
              }}
              onDeleteFolder={handleDeleteFolder}
              onOpenFolderInFiles={(folderId) => {
                setCurrentTab('files');
                setActiveFolderId(folderId);
                syncBrowserUrl('/files', false);
              }}
              headingId="workspace-view-heading"
            />
          ) : currentTab === 'shared-with-me' ? (
            <SharedWithMeView
              items={sharedWithMe}
              loading={loadingData}
              onDownload={handleDownload}
              onPreview={(f) => setPreviewFileTarget(f)}
              onViewDetails={(f) => setDetailFileTarget(f)}
              headingId="workspace-view-heading"
            />
          ) : currentTab === 'shared-by-me' ? (
            <SharedByMeView
              onToast={showToast}
              onOpenDetails={(f) => setDetailFileTarget(f)}
              isReadOnly={isReadOnly}
              headingId="workspace-view-heading"
            />
          ) : currentTab === 'activities' ? (
            <Suspense fallback={<SkeletonCard rows={5} label="Loading activity monitor..." />}>
              <ActivityMonitoringView currentUser={user} />
            </Suspense>
          ) : currentTab === 'notifications' ? (
            <Suspense fallback={<SkeletonCard rows={5} label="Loading notification center..." />}>
              <NotificationsView
                currentUser={user}
                onUnreadCountChange={setUnreadNotifCount}
                onToast={showToast}
              />
            </Suspense>
          ) : currentTab === 'settings' ? (
            <Suspense fallback={<SkeletonCard rows={5} label="Loading settings..." />}>
              <SettingsView
                user={user}
                onUserUpdated={refreshUser}
                onToast={showToast}
                headingId="workspace-view-heading"
              />
            </Suspense>
          ) : currentTab === 'audit-logs' && user.role === 'Admin' ? (
            <Suspense fallback={<SkeletonCard rows={5} label="Loading audit logs..." />}>
              <AuditLogsView />
            </Suspense>
          ) : currentTab === 'reports' && user.role === 'Admin' ? (
            <Suspense fallback={<SkeletonCard rows={5} label="Loading reports..." />}>
              <ReportsView onToast={showToast} />
            </Suspense>
          ) : currentTab === 'storage-analytics' && user.role === 'Admin' ? (
            <Suspense fallback={<SkeletonCard rows={5} label="Loading analytics..." />}>
              <StorageAnalyticsView />
            </Suspense>
          ) : currentTab === 'security-monitoring' && user.role === 'Admin' ? (
            <Suspense fallback={<SkeletonCard rows={5} label="Loading security center..." />}>
              <SecurityMonitoringView onToast={showToast} />
            </Suspense>
          ) : currentTab === 'admin' && user.role === 'Admin' ? (
            <Suspense fallback={<SkeletonCard rows={5} label="Loading user governance..." />}>
              <AdminGovernanceView currentUser={user} onToast={showToast} />
            </Suspense>
          ) : currentTab === 'access-denied' || ADMIN_ONLY_TABS.has(currentTab) ? (
            <AccessDeniedView
              requiredRole="Administrator"
              onReturn={() => navigateWithTransition('dashboard')}
            />
          ) : currentTab === 'not-found' ? (
            <NotFoundView
              path={window.location.pathname}
              authenticated={true}
              onReturn={() => navigateWithTransition('dashboard')}
            />
          ) : (
            <FileManagementView
              currentTab={currentTab}
              files={files}
              folders={folders}
              activeFolderId={activeFolderId}
              onSelectFolder={setActiveFolderId}
              onOpenNewFolder={() => {
                setEditingFolder(null);
                setIsNewFolderOpen(true);
              }}
              onEditFolder={(folder) => {
                setEditingFolder(folder);
                setIsNewFolderOpen(true);
              }}
              onDeleteFolder={handleDeleteFolder}
              onDownload={handleDownload}
              onPreview={(f) => setPreviewFileTarget(f)}
              onShare={(f) => setShareFileTarget(f)}
              onDelete={handleDelete}
              onRestore={handleRestoreFile}
              onToggleStar={handleToggleStar}
              onViewDetails={(f) => setDetailFileTarget(f)}
              onOpenUpload={() => setIsUploadOpen(true)}
              isReadOnly={isReadOnly}
              headingId="workspace-view-heading"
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

      {/* New / Rename Folder Modal */}
      <FolderManagerModal
        isOpen={isNewFolderOpen}
        onClose={() => {
          setIsNewFolderOpen(false);
          setEditingFolder(null);
        }}
        initialFolder={editingFolder}
        onCreateFolder={handleCreateFolder}
        onSaveFolder={handleSaveFolder}
      />

      {/* Share File Modal */}
      <FileShareModal
        isOpen={!!shareFileTarget}
        onClose={() => setShareFileTarget(null)}
        file={shareFileTarget}
      />

      {/* Safe Decrypted File Preview Modal */}
      <Suspense fallback={null}>
        {previewFileTarget && (
          <FilePreviewModal
            isOpen={!!previewFileTarget}
            onClose={() => setPreviewFileTarget(null)}
            file={previewFileTarget}
            onDownload={handleDownload}
          />
        )}
      </Suspense>

      {/* File Details Drawer */}
      <FileDetailsDrawer
        isOpen={!!detailFileTarget}
        onClose={() => setDetailFileTarget(null)}
        file={detailFileTarget}
        folders={folders}
        currentUserId={user.id}
        onDownload={handleDownload}
        onPreview={(f) => setPreviewFileTarget(f)}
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

      {/* Accessible Toast Live Region */}
      <div role="region" aria-label="Notifications" className="fixed bottom-5 right-5 z-50 pointer-events-none">
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className={`pointer-events-auto glass-panel flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-xl border text-xs font-medium animate-slide-up ${
              toast.type === 'error'
                ? 'border-rose-300 text-rose-800 bg-rose-50/95'
                : 'border-[#15803D]/30 text-[#0B2418] bg-white/95'
            }`}
          >
            {toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle className="w-4 h-4 text-[#15803D] shrink-0" aria-hidden="true" />
            )}
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-[#344256]/70 hover:text-[#101722] ml-1 p-0.5 rounded"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
