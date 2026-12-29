import React, { Suspense, lazy, useEffect, useState } from 'react';
import { ArrowRight, CheckCircle, AlertCircle, X } from 'lucide-react';
import { useAuth } from './context/AuthContext';
import api, { getAccessToken } from './services/api';
import {
  ADMIN_ONLY_TABS,
  AUTH_TO_PATH,
  ORG_ONLY_TABS,
  TAB_METADATA,
  TAB_TO_PATH,
  applyRouteMetadata,
  getAccountCategory,
  isAdminRole,
  isExternalRole,
  parseUrlPath,
} from './utils/seo';

// Layout & Public Entry
import { Sidebar } from './components/layout/Sidebar';
import { Navbar } from './components/layout/Navbar';
import { LandingPage } from './components/landing/LandingPage';
import { LoginPage } from './components/auth/LoginPage';
import { RegisterSelectorView } from './components/auth/RegisterSelectorView';
import { GoogleOnboardingView } from './components/auth/GoogleOnboardingView';
import { LoginForm } from './components/auth/LoginForm';
import { RegisterForm } from './components/auth/RegisterForm';
import { EmailActionView } from './components/auth/EmailActionView';
import { OrgInviteLanding } from './components/files/OrgInviteLanding';
import { Building2 } from 'lucide-react';

// Dashboard & Core Workspace
import { StorageStatsWidget } from './components/dashboard/StorageStatsWidget';
import { DashboardAnalyticsRow } from './components/dashboard/DashboardAnalyticsRow';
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
import { FolderShareModal } from './components/files/FolderShareModal';
import { FileShareModal } from './components/files/FileShareModal';
import { FileDetailsDrawer } from './components/files/FileDetailsDrawer';
import { SkeletonCard } from './components/ui/SkeletonCard';
import { SecurityLoader } from './components/ui/SecurityLoader';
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
const MicroIconsShowcase = lazy(() =>
  import('./components/ui/MicroIconsShowcase').then((m) => ({ default: m.MicroIconsShowcase }))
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
const OrganizationMembersView = lazy(() =>
  import('./components/organization/OrganizationMembersView').then((m) => ({ default: m.OrganizationMembersView }))
);
const TeamsPanel = lazy(() =>
  import('./components/organization/TeamsPanel').then((m) => ({ default: m.TeamsPanel }))
);
const OrganizationActivityView = lazy(() =>
  import('./components/organization/OrganizationActivityView').then((m) => ({ default: m.OrganizationActivityView }))
);
const OrganizationSettingsView = lazy(() =>
  import('./components/organization/OrganizationSettingsView').then((m) => ({ default: m.OrganizationSettingsView }))
);

export default function App() {
  const {
    user,
    loading: authLoading,
    login,
    loginWithGoogle,
    completeGoogleOnboarding,
    register,
    registerExternalFromInvite,
    acceptOrgInviteByToken,
    logout,
    refreshUser,
  } = useAuth();

  // Public auth flow state initialized from URL path
  const [authView, setAuthView] = useState(() => parseUrlPath(window.location.pathname).authView);
  const [prefillEmail, setPrefillEmail] = useState('');
  const [googleOnboarding, setGoogleOnboarding] = useState(null);

  // Navigation & filters
  const [sharedTokenParam, setSharedTokenParam] = useState(() =>
    new URLSearchParams(window.location.search).get('share')
  );
  const [orgInviteTokenParam, setOrgInviteTokenParam] = useState(() =>
    new URLSearchParams(window.location.search).get('org_invite')
  );
  const [currentTab, setCurrentTab] = useState(() => parseUrlPath(window.location.pathname).tab);
  const [workspaceMode, setWorkspaceMode] = useState('personal');
  const [pendingOrgInvites, setPendingOrgInvites] = useState([]);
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
  const [shareFolderTarget, setShareFolderTarget] = useState(null);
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
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('share') || sp.get('org_invite')) return;
    if (window.location.pathname === targetPath) return;
    const method = replace ? 'replaceState' : 'pushState';
    window.history[method]({}, '', targetPath);
  };

  useEffect(() => {
    const handlePopState = () => {
      const sp = new URLSearchParams(window.location.search);
      const nextShare = sp.get('share');
      const nextOrgInv = sp.get('org_invite');
      setSharedTokenParam(nextShare);
      setOrgInviteTokenParam(nextOrgInv);
      if (nextShare || nextOrgInv) return;
      const parsed = parseUrlPath(window.location.pathname);
      setAuthView(parsed.authView);
      const safeTab =
        user && ADMIN_ONLY_TABS.has(parsed.tab) && !isAdminRole(user)
          ? 'access-denied'
          : user && ORG_ONLY_TABS.has(parsed.tab) && !user.organization
            ? 'access-denied'
            : parsed.tab;
      setCurrentTab(safeTab);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [user?.role, user?.account_type, user?.organization?.id]);

  const navigateAuth = (nextAuth, emailHint = '') => {
    if (emailHint !== undefined) setPrefillEmail(emailHint || '');
    setAuthView(nextAuth);
    syncBrowserUrl(AUTH_TO_PATH[nextAuth] || '/', false);
  };

  const handleLogout = async () => {
    await logout();
    setWorkspaceMode('personal');
    setPendingOrgInvites([]);
    setGoogleOnboarding(null);
    setAuthView('login');
    setCurrentTab('dashboard');
    syncBrowserUrl('/', false);
  };

  // Idle prefetch of lazy workspace chunks right after login so tab clicks are instant
  useEffect(() => {
    if (!user) return undefined;
    const prefetchAll = () => {
      import('./components/activity/ActivityMonitoringView').catch(() => {});
      import('./components/notifications/NotificationsView').catch(() => {});
      import('./components/settings/SettingsView').catch(() => {});
      if (isAdminRole(user)) {
        import('./components/admin/AuditLogsView').catch(() => {});
        import('./components/reports/ReportsView').catch(() => {});
        import('./components/analytics/StorageAnalyticsView').catch(() => {});
        import('./components/security/SecurityMonitoringView').catch(() => {});
        import('./components/admin/AdminGovernanceView').catch(() => {});
      }
      if (user.organization) {
        import('./components/organization/OrganizationMembersView').catch(() => {});
        import('./components/organization/TeamsPanel').catch(() => {});
        import('./components/organization/OrganizationActivityView').catch(() => {});
        import('./components/organization/OrganizationSettingsView').catch(() => {});
      }
    };
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(prefetchAll, { timeout: 1200 });
      return () => window.cancelIdleCallback?.(id);
    }
    const timer = setTimeout(prefetchAll, 300);
    return () => clearTimeout(timer);
  }, [user?.id, user?.role, user?.organization?.id]);

  const navigateWithTransition = (nextTab) => {
    if (ADMIN_ONLY_TABS.has(nextTab) && !isAdminRole(user)) return;
    if (ORG_ONLY_TABS.has(nextTab) && !user?.organization) return;

    // Instant synchronous state switch (eliminates ViewTransition snapshot delay)
    setCurrentTab(nextTab);
    setSelectedCategory(null);
    setActiveFolderId(null);
    syncBrowserUrl(TAB_TO_PATH[nextTab] || '/', false);
  };

  const isExternal = isExternalRole(user);
  const isReadOnly =
    isExternal ||
    (workspaceMode === 'organization' && user?.organization?.member_role === 'viewer');

  const getWorkspaceParams = () =>
    workspaceMode === 'organization' && user?.organization?.id
      ? { workspace: 'organization', organization_id: user.organization.id }
      : { workspace: 'personal' };

  // Fetch Dashboard Stats
  const fetchStats = async (modeOverride = null) => {
    if (!getAccessToken()) return;
    const mode = modeOverride || workspaceMode;
    try {
      const res = await api.get('/dashboard/stats', {
        params:
          mode === 'organization' && user?.organization?.id
            ? { workspace: 'organization', organization_id: user.organization.id }
            : { workspace: 'personal' },
      });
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

  const fetchPendingOrgInvites = async () => {
    if (!getAccessToken() || isAdminRole(user)) return;
    try {
      const res = await api.get('/organizations/invitations/mine');
      setPendingOrgInvites((res.data || []).filter((i) => i.status === 'pending'));
    } catch {
      setPendingOrgInvites([]);
    }
  };

  // Fetch Folders
  const fetchFolders = async (modeOverride = null) => {
    const mode = modeOverride || workspaceMode;
    try {
      const res = await api.get('/folders', {
        params:
          mode === 'organization' && user?.organization?.id
            ? { workspace: 'organization', organization_id: user.organization.id }
            : { workspace: 'personal' },
      });
      setFolders(res.data);
    } catch (err) {
      console.error('Failed to load folders:', err);
    }
  };

  // Fetch Files
  const fetchFiles = async (modeOverride = null) => {
    const mode = modeOverride || workspaceMode;
    setLoadingData(true);
    try {
      const params =
        mode === 'organization' && user?.organization?.id
          ? { workspace: 'organization', organization_id: user.organization.id }
          : { workspace: 'personal' };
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
    fetchPendingOrgInvites();
    if (currentTab === 'shared-with-me' || isExternal) {
      fetchSharedWithMe();
    }
    refreshUser();
  };

  const fetchSharedWithMe = async () => {
    setLoadingData(true);
    try {
      const res = await api.get('/files/shared-with-me', {
        params: { include_unavailable: true },
      });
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
      setPendingOrgInvites([]);
      setUnreadNotifCount(0);
      setRecentNotifs([]);
      setWorkspaceMode('personal');
      return;
    }

    const category = getAccountCategory(user);
    const preferredMode =
      category === 'organization'
        ? 'organization'
        : workspaceMode === 'organization' && user.organization
          ? 'organization'
          : 'personal';
    if (preferredMode !== workspaceMode) {
      setWorkspaceMode(preferredMode);
    }

    const onAuthPath =
      window.location.pathname === '/' ||
      window.location.pathname.startsWith('/login') ||
      window.location.pathname.startsWith('/register') ||
      window.location.pathname === '/google-onboarding' ||
      window.location.pathname === '/forgot-password' ||
      window.location.pathname === '/reset-password';

    if (ADMIN_ONLY_TABS.has(currentTab) && !isAdminRole(user)) {
      setCurrentTab('access-denied');
    } else if (ORG_ONLY_TABS.has(currentTab) && !user.organization) {
      setCurrentTab('access-denied');
    } else if (onAuthPath) {
      const landingTab =
        category === 'admin'
          ? 'admin'
          : category === 'external'
            ? 'shared-with-me'
            : currentTab;
      if (landingTab !== currentTab) setCurrentTab(landingTab);
      syncBrowserUrl(TAB_TO_PATH[landingTab] || '/', true);
    }

    fetchStats(preferredMode);
    fetchFolders(preferredMode);
    fetchNotificationsSummary();
    fetchPendingOrgInvites();
    if (isExternal) {
      fetchSharedWithMe();
    }
    const timer = setInterval(fetchNotificationsSummary, 30000);
    return () => clearInterval(timer);
  }, [user?.id, user?.organization?.id, authLoading]);

  useEffect(() => {
    if (!user) return;
    if (currentTab === 'shared-with-me' || isExternal) {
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
        'org-members',
        'org-activity',
        'org-settings',
        'access-denied',
        'not-found',
      ].includes(currentTab)
    ) {
      fetchFiles();
    }
  }, [user?.id, workspaceMode, currentTab, activeFolderId, selectedCategory, searchQuery]);

  const handleSwitchWorkspace = (nextMode) => {
    if (nextMode === 'organization' && !user?.organization) return;
    setWorkspaceMode(nextMode);
    setActiveFolderId(null);
    setSelectedCategory(null);
    setSearchQuery('');
    if (ORG_ONLY_TABS.has(currentTab) && nextMode === 'personal') {
      setCurrentTab('dashboard');
      syncBrowserUrl('/', false);
    }
    fetchStats(nextMode);
    fetchFolders(nextMode);
    fetchFiles(nextMode);
  };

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

    if (workspaceMode === 'organization' && user?.organization?.id && !formData.get('organization_id')) {
      formData.append('organization_id', user.organization.id);
    }

    const res = await api.post('/files/upload', formData, {
      params: getWorkspaceParams(),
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
    await api.post(
      '/folders',
      {
        name,
        color_code,
        parent_id: activeFolderId,
        organization_id: workspaceMode === 'organization' ? user?.organization?.id : null,
      },
      { params: getWorkspaceParams() }
    );
    fetchFolders();
    showToast(`Folder "${name}" created`);
  };

  const handleAcceptShareInvitation = async (shareToken) => {
    try {
      await api.post(`/files/invitations/${shareToken}/accept`);
      showToast('Invitation accepted cleanly');
      fetchSharedWithMe();
      fetchStats();
      refreshUser();
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to accept invitation.', 'error');
    }
  };

  const handleDeclineShareInvitation = async (shareToken) => {
    try {
      await api.post(`/files/invitations/${shareToken}/decline`);
      showToast('Invitation declined cleanly');
      fetchSharedWithMe();
      fetchStats();
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to decline invitation.', 'error');
    }
  };

  const handleAcceptPendingOrgInvite = async (memberId) => {
    try {
      await api.post(`/organizations/invitations/${memberId}/accept-authenticated`);
      await refreshUser();
      setWorkspaceMode('organization');
      fetchPendingOrgInvites();
      fetchStats('organization');
      fetchFolders('organization');
      fetchFiles('organization');
      showToast('Joined organization workspace cleanly');
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to accept organization invitation.', 'error');
    }
  };

  const handleDeclinePendingOrgInvite = async (memberId) => {
    try {
      await api.post(`/organizations/invitations/${memberId}/decline`);
      fetchPendingOrgInvites();
      showToast('Organization invitation declined');
    } catch (err) {
      showToast(err.response?.data?.detail || 'Failed to decline organization invitation.', 'error');
    }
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
        currentUser={user}
        onRegisterExternalInvite={async (payload) => {
          await registerExternalFromInvite(payload);
          window.history.replaceState({}, '', '/shared');
          setSharedTokenParam(null);
          setCurrentTab('shared-with-me');
          showToast('External account created and invitation accepted!');
        }}
        onAcceptedAuthenticated={() => {
          window.history.replaceState({}, '', '/shared');
          setSharedTokenParam(null);
          setCurrentTab('shared-with-me');
          fetchSharedWithMe();
          showToast('Invitation accepted into Shared With Me');
        }}
        onGoExternalSignIn={(emailHint) => {
          window.history.replaceState({}, '', '/');
          setSharedTokenParam(null);
          navigateAuth('login', emailHint || '');
        }}
        onBackToApp={() => {
          window.history.replaceState({}, '', '/');
          setSharedTokenParam(null);
          setAuthView('login');
        }}
      />
    );
  }

  // Public organization invitation view (?org_invite=<token>)
  if (orgInviteTokenParam) {
    return (
      <OrgInviteLanding
        inviteToken={orgInviteTokenParam}
        currentUser={user}
        onAcceptTokenNewUser={async (payload) => {
          await acceptOrgInviteByToken(payload);
          window.history.replaceState({}, '', '/');
          setOrgInviteTokenParam(null);
          setWorkspaceMode('organization');
          setCurrentTab('dashboard');
          showToast('Joined Organization workspace cleanly');
        }}
        onAuthenticatedAccepted={async () => {
          await refreshUser();
          window.history.replaceState({}, '', '/');
          setOrgInviteTokenParam(null);
          setWorkspaceMode('organization');
          setCurrentTab('dashboard');
          showToast('Joined Organization workspace cleanly');
        }}
        onGoSignIn={(emailHint) => {
          window.history.replaceState({}, '', '/');
          setOrgInviteTokenParam(null);
          navigateAuth('login', emailHint || '');
        }}
        onBackToApp={() => {
          window.history.replaceState({}, '', '/');
          setOrgInviteTokenParam(null);
          setAuthView('login');
        }}
      />
    );
  }

  // Initial session validation state (animated SecurityLoader)
  if (authLoading) {
    return <SecurityLoader />;
  }

  // Verification view works seamlessly whether signed in or signed out
  if (authView === 'verify-email') {
    const emailToken = new URLSearchParams(window.location.search).get('token');
    return (
      <LoginPage key="verify-email">
        <EmailActionView
          mode="verify-email"
          token={emailToken}
          onSuccessRefresh={refreshUser}
          onBackToLogin={() => {
            if (user) {
              setAuthView('login');
              navigateWithTransition('dashboard');
            } else {
              navigateAuth('login');
            }
          }}
        />
      </LoginPage>
    );
  }

  const routeAuthenticatedUser = (loggedInUser) => {
    const cat = getAccountCategory(loggedInUser);
    if (cat === 'admin') {
      setCurrentTab('admin');
      syncBrowserUrl(TAB_TO_PATH.admin, true);
    } else if (cat === 'external') {
      setCurrentTab('shared-with-me');
      syncBrowserUrl(TAB_TO_PATH['shared-with-me'], true);
    } else if (cat === 'organization') {
      setWorkspaceMode('organization');
      setCurrentTab('dashboard');
      syncBrowserUrl('/', true);
    } else {
      setWorkspaceMode('personal');
      setCurrentTab('dashboard');
      syncBrowserUrl('/', true);
    }
  };

  // Unauthenticated Routes: Unified Login Landing (/), Restricted Admin Login, Sign-Up Chooser, Google Onboarding, Reset, or 404
  if (!user) {
    const handleOpenShareToken = (tokenVal) => {
      window.history.replaceState({}, '', `/?share=${encodeURIComponent(tokenVal)}`);
      setSharedTokenParam(tokenVal);
    };

    if (authView === 'not-found') {
      return (
        <div className="min-h-screen editorial-backdrop flex items-center justify-center p-4 sm:p-6">
          <NotFoundView
            path={window.location.pathname}
            authenticated={false}
            onReturn={() => navigateAuth('login')}
          />
        </div>
      );
    }
    if (authView === 'landing') {
      return (
        <LandingPage
          onGoLogin={() => navigateAuth('login')}
          onGoRegister={() => navigateAuth('register-select')}
        />
      );
    }
    if (authView === 'forgot-password' || authView === 'reset-password') {
      const emailToken = new URLSearchParams(window.location.search).get('token');
      return (
        <LoginPage key={authView}>
          <EmailActionView
            mode={authView}
            token={emailToken}
            onBackToLogin={() => navigateAuth('login')}
          />
        </LoginPage>
      );
    }

    if (authView === 'google-onboarding' && googleOnboarding) {
      return (
        <LoginPage key="google-onboarding">
          <GoogleOnboardingView
            onboarding={googleOnboarding}
            onComplete={async (payload) => {
              const completedUser = await completeGoogleOnboarding(payload);
              setGoogleOnboarding(null);
              routeAuthenticatedUser(completedUser);
              return completedUser;
            }}
            onOpenShareToken={handleOpenShareToken}
            onCancel={() => {
              setGoogleOnboarding(null);
              navigateAuth('login');
            }}
          />
        </LoginPage>
      );
    }

    if (authView === 'register-select') {
      return (
        <LoginPage key="register-select">
          <RegisterSelectorView
            onSelectIndividual={() => navigateAuth('register')}
            onSelectOrganization={() => navigateAuth('register-organization')}
            onOpenShareToken={handleOpenShareToken}
            onBackToLogin={() => navigateAuth('login')}
          />
        </LoginPage>
      );
    }

    if (authView === 'register' || authView === 'register-organization') {
      const regMode = authView === 'register-organization' ? 'organization' : 'individual';
      return (
        <LoginPage key={authView}>
          <RegisterForm
            mode={regMode}
            onRegister={async (payload) => {
              const registered = await register(payload);
              routeAuthenticatedUser(registered);
              return registered;
            }}
            onSwitchMode={(nextMode) =>
              navigateAuth(nextMode === 'organization' ? 'register-organization' : 'register')
            }
            onSwitchToLogin={() => navigateAuth('login')}
            onBackToPortalSelect={() => navigateAuth('register-select')}
          />
        </LoginPage>
      );
    }

    return (
      <LoginPage key="login">
        <LoginForm
          initialEmail={prefillEmail}
          onLogin={async (emailVal, pwVal, portalName) => {
            const loggedIn = await login(emailVal, pwVal, portalName);
            routeAuthenticatedUser(loggedIn);
            return loggedIn;
          }}
          onGoogleLogin={async (payload) => {
            const targetPortal = payload?.loginPortal || 'individual';
            const res = await loginWithGoogle({
              ...payload,
              loginPortal: targetPortal,
              requireOnboarding: targetPortal === 'individual' || targetPortal === 'organization',
            });
            if (res?.onboarding_required) {
              setGoogleOnboarding(res);
              navigateAuth('google-onboarding');
              return res;
            }
            routeAuthenticatedUser(res);
            return res;
          }}
          onForgotPassword={() => navigateAuth('forgot-password')}
          onSwitchToRegister={() => navigateAuth('register-select')}
          onOpenShareToken={handleOpenShareToken}
        />
      </LoginPage>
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
        user={user}
        workspaceMode={workspaceMode}
        onSwitchWorkspace={handleSwitchWorkspace}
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
          key={`${workspaceMode}-${currentTab}-${activeFolderId || 'root'}`}
          className="p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6 flex-1 animate-slide-up"
        >
          {pendingOrgInvites.length > 0 && (
            <div className="glass-panel rounded-2xl p-4 border border-[#15803D]/30 bg-[#DCFCE7]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-xs text-[#101722]">
                <Building2 className="w-4 h-4 text-[#15803D] shrink-0" aria-hidden="true" />
                <span>
                  You have a pending organization invitation for <strong>{pendingOrgInvites[0].organization_name}</strong> ({pendingOrgInvites[0].member_role} access).
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleAcceptPendingOrgInvite(pendingOrgInvites[0].member_id)}
                  className="px-3 py-1.5 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold shrink-0 transition-colors"
                >
                  Accept &amp; Join Organization
                </button>
                <button
                  type="button"
                  onClick={() => handleDeclinePendingOrgInvite(pendingOrgInvites[0].member_id)}
                  className="px-3 py-1.5 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-semibold shrink-0 transition-colors"
                >
                  Decline
                </button>
              </div>
            </div>
          )}

          {currentTab === 'dashboard' ? (
            <>
              <StorageStatsWidget
                stats={stats}
                user={user}
                userName={user.full_name}
                userRole={user.role}
                workspaceMode={workspaceMode}
                unreadNotifications={unreadNotifCount}
                onOpenUpload={() => setIsUploadOpen(true)}
                onOpenNewFolder={() => setIsNewFolderOpen(true)}
                onNavigate={navigateWithTransition}
                headingId="workspace-view-heading"
              />

              {isExternal ? (
                <SharedWithMeView
                  items={sharedWithMe}
                  loading={loadingData}
                  isExternal={true}
                  onDownload={handleDownload}
                  onPreview={(f) => setPreviewFileTarget(f)}
                  onViewDetails={(f) => setDetailFileTarget(f)}
                  onAcceptInvitation={handleAcceptShareInvitation}
                  onDeclineInvitation={handleDeclineShareInvitation}
                />
              ) : (
                <>
                  <DashboardAnalyticsRow stats={stats} />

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
                            : workspaceMode === 'organization'
                              ? 'Recent Organization Files'
                              : 'Recent Vault Files'}
                        </h2>
                        <button
                          type="button"
                          onClick={() => navigateWithTransition('files')}
                          className="text-xs text-[#15803D] hover:text-[#166534] font-semibold inline-flex items-center gap-1 transition-colors"
                        >
                          Open Files <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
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
              )}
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
              onShareFolder={(folder) => setShareFolderTarget(folder)}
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
              isExternal={isExternal}
              onDownload={handleDownload}
              onPreview={(f) => setPreviewFileTarget(f)}
              onViewDetails={(f) => setDetailFileTarget(f)}
              onAcceptInvitation={handleAcceptShareInvitation}
              onDeclineInvitation={handleDeclineShareInvitation}
              headingId="workspace-view-heading"
            />
          ) : currentTab === 'shared-by-me' ? (
            <SharedByMeView
              onToast={showToast}
              onOpenDetails={(f) => setDetailFileTarget(f)}
              isReadOnly={isReadOnly}
              workspaceMode={workspaceMode}
              organizationId={user?.organization?.id}
              headingId="workspace-view-heading"
            />
          ) : currentTab === 'org-members' && user?.organization ? (
            <div className="space-y-8">
              <Suspense fallback={<SkeletonCard rows={5} label="Loading organization members..." />}>
                <OrganizationMembersView user={user} onToast={showToast} headingId="workspace-view-heading" />
              </Suspense>
              <Suspense fallback={<SkeletonCard rows={4} label="Loading organization teams..." />}>
                <TeamsPanel user={user} onToast={showToast} />
              </Suspense>
            </div>
          ) : currentTab === 'org-activity' && user?.organization && ['owner', 'manager'].includes(user.organization.member_role) ? (
            <Suspense fallback={<SkeletonCard rows={5} label="Loading organization activity..." />}>
              <OrganizationActivityView user={user} headingId="workspace-view-heading" />
            </Suspense>
          ) : currentTab === 'org-settings' && user?.organization ? (
            <Suspense fallback={<SkeletonCard rows={5} label="Loading organization settings..." />}>
              <OrganizationSettingsView user={user} onUserUpdated={refreshUser} onToast={showToast} headingId="workspace-view-heading" />
            </Suspense>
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
          ) : currentTab === 'audit-logs' && isAdminRole(user) ? (
            <Suspense fallback={<SkeletonCard rows={5} label="Loading audit logs..." />}>
              <AuditLogsView />
            </Suspense>
          ) : currentTab === 'reports' && isAdminRole(user) ? (
            <Suspense fallback={<SkeletonCard rows={5} label="Loading reports..." />}>
              <ReportsView onToast={showToast} />
            </Suspense>
          ) : currentTab === 'storage-analytics' && isAdminRole(user) ? (
            <Suspense fallback={<SkeletonCard rows={5} label="Loading analytics..." />}>
              <StorageAnalyticsView />
            </Suspense>
          ) : currentTab === 'micro-icons' ? (
            <Suspense fallback={<SkeletonCard rows={4} label="Loading icons..." />}>
              <MicroIconsShowcase />
            </Suspense>
          ) : currentTab === 'security-monitoring' && isAdminRole(user) ? (
            <Suspense fallback={<SkeletonCard rows={5} label="Loading security center..." />}>
              <SecurityMonitoringView onToast={showToast} />
            </Suspense>
          ) : currentTab === 'admin' && isAdminRole(user) ? (
            <Suspense fallback={<SkeletonCard rows={5} label="Loading user governance..." />}>
              <AdminGovernanceView currentUser={user} onToast={showToast} />
            </Suspense>
          ) : currentTab === 'access-denied' || ADMIN_ONLY_TABS.has(currentTab) || ORG_ONLY_TABS.has(currentTab) ? (
            <AccessDeniedView
              requiredRole={ORG_ONLY_TABS.has(currentTab) ? 'Organization Owner/Manager' : 'Administrator'}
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
        isOrganization={workspaceMode === 'organization'}
      />

      {/* Share Organization Folder Modal */}
      <FolderShareModal
        isOpen={!!shareFolderTarget}
        onClose={() => setShareFolderTarget(null)}
        folder={shareFolderTarget}
        onToast={showToast}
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

      {/* Global Animated Fetching / Syncing Pill */}
      {loadingData && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-20 right-5 z-40 glass-smoked px-3.5 py-2 rounded-full flex items-center gap-2.5 text-xs font-semibold text-[#B9FF66] animate-fade-in pointer-events-none"
        >
          <span className="relative w-3.5 h-3.5 flex items-center justify-center">
            <span className="animate-radar-ping absolute inset-0 rounded-full bg-[#B9FF66]/65" />
            <span className="animate-orbit-sync w-3.5 h-3.5 rounded-full border-2 border-white/25 border-t-[#B9FF66] block" />
          </span>
          <span>Syncing workspace…</span>
        </div>
      )}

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
