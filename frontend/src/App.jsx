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
import { UploadModal } from './components/files/UploadModal';
import { FolderManagerModal } from './components/files/FolderManagerModal';
import { FileShareModal } from './components/files/FileShareModal';
import { FileDetailsDrawer } from './components/files/FileDetailsDrawer';

// Icons & UI
import { ShieldCheck, Lock, HardDrive, KeyRound, ArrowRight } from 'lucide-react';
import { Button } from './components/ui/Button';

export default function App() {
  const { user, loading: authLoading, login, register, logout, refreshUser } = useAuth();
  
  // Auth page switch state
  const [authView, setAuthView] = useState('login'); // 'login' | 'register'

  // Dashboard & files data
  const [currentTab, setCurrentTab] = useState('dashboard'); // 'dashboard' | 'files' | 'starred' | 'trash'
  const [stats, setStats] = useState(null);
  const [files, setFiles] = useState([]);
  const [folders, setFolders] = useState([]);
  const [activeFolderId, setActiveFolderId] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingData, setLoadingData] = useState(false);

  // Modals & Drawer state
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isNewFolderOpen, setIsNewFolderOpen] = useState(false);
  const [shareFileTarget, setShareFileTarget] = useState(null);
  const [detailFileTarget, setDetailFileTarget] = useState(null);

  // Fetch Dashboard Stats
  const fetchStats = async () => {
    try {
      const res = await api.get('/dashboard/stats');
      setStats(res.data);
    } catch (err) {
      console.error('Failed to load dashboard statistics:', err);
    }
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

  // Refresh all state
  const reloadAll = () => {
    fetchStats();
    fetchFolders();
    fetchFiles();
    refreshUser();
  };

  useEffect(() => {
    if (user) {
      fetchStats();
      fetchFolders();
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      fetchFiles();
    }
  }, [user, currentTab, activeFolderId, selectedCategory, searchQuery]);

  // Handler: File Upload
  const handleUploadSuccess = async (formData) => {
    const res = await api.post('/files/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    reloadAll();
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
  };

  // Handler: Delete Folder
  const handleDeleteFolder = async (folderId) => {
    if (window.confirm('Are you sure you want to delete this folder? Files inside will be moved to root.')) {
      await api.delete(`/folders/${folderId}`);
      setActiveFolderId(null);
      fetchFolders();
      fetchFiles();
    }
  };

  // Handler: Download File (Real browser binary stream)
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
      fetchStats(); // Update audit trail
    } catch (err) {
      alert('Failed to download file. Please try again.');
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
      console.error('Failed to star file:', err);
    }
  };

  // Handler: Delete File
  const handleDelete = async (file) => {
    const isTrashTab = currentTab === 'trash';
    const message = isTrashTab
      ? `Permanently delete '${file.original_name}'? This cannot be undone and will restore your storage quota.`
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
      } catch (err) {
        alert('Failed to delete file.');
      }
    }
  };

  // Loading screen during session restoration
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-3 border-[#15803D] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-semibold text-slate-700">Initializing TrustShare Vault...</p>
        </div>
      </div>
    );
  }

  // Unauthenticated: Render Login / Register with Internship Project Hero
  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-between selection:bg-emerald-100 selection:text-emerald-900">
        {/* Top Navbar */}
        <header className="bg-white border-b border-slate-200/80 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#15803D] flex items-center justify-center text-white shadow-sm">
              <Lock className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="font-bold text-lg tracking-tight text-slate-900 block leading-tight">TrustShare</span>
              <span className="text-[10px] uppercase tracking-wider text-[#15803D] font-semibold">Secure File-Sharing System</span>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 font-medium">
            <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-[#166534] border border-emerald-200">
              Infosys Springboard Internship
            </span>
          </div>
        </header>

        {/* Center Auth Card with Value Props */}
        <main className="flex-1 flex items-center justify-center p-6 my-8">
          <div className="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
            {/* Left Value Props (Visible on large screens) */}
            <div className="hidden lg:block space-y-6 pr-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-100 text-[#166534] text-xs font-semibold">
                <ShieldCheck className="w-4 h-4" />
                <span>Milestone 1 Verified Prototype</span>
              </div>
              <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 leading-tight">
                Secure digital collaboration built on trust and role governance.
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                TrustShare ensures enterprise assets remain tamper-proof with streaming SHA-256 integrity verification, Bcrypt password hashing, and modular cloud storage abstraction.
              </p>

              <div className="space-y-3 pt-2">
                {[
                  { title: 'Role-Based Access Control', desc: 'Granular Admin, User, and Guest permission boundaries.' },
                  { title: 'Modular Storage Layer', desc: 'Seamless migration between local disk, AWS S3, or Azure Blob.' },
                  { title: 'Cryptographic Integrity', desc: 'SHA-256 hash calculated automatically during upload streaming.' },
                ].map((feat, idx) => (
                  <div key={idx} className="flex items-start gap-3 p-3 bg-white rounded-xl border border-slate-200/80 shadow-2xs">
                    <div className="w-7 h-7 rounded-lg bg-[#DCFCE7] text-[#166534] flex items-center justify-center shrink-0 mt-0.5">
                      <ShieldCheck className="w-4 h-4 text-[#15803D]" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-800">{feat.title}</h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">{feat.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Card: Login or Register */}
            <div className="flex justify-center">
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
            </div>
          </div>
        </main>

        {/* Footer */}
        <footer className="bg-white border-t border-slate-200/80 py-4 px-6 text-center text-xs text-slate-500">
          <span>TrustShare • Designed for Infosys Springboard Internship Program</span>
        </footer>
      </div>
    );
  }

  // Authenticated Application
  return (
    <div className="min-h-screen bg-slate-50/60 flex">
      {/* Sidebar */}
      <Sidebar
        currentTab={currentTab}
        onSelectTab={(tab) => {
          setCurrentTab(tab);
          setSelectedCategory(null);
          setActiveFolderId(null);
        }}
        storageStats={stats?.storage}
      />

      {/* Main Workspace Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        {/* Navbar */}
        <Navbar
          user={user}
          onLogout={logout}
          onOpenUpload={() => setIsUploadOpen(true)}
          onOpenNewFolder={() => setIsNewFolderOpen(true)}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
        />

        {/* Dynamic Page Views */}
        <main className="p-6 sm:p-8 max-w-7xl w-full mx-auto space-y-8 flex-1">
          {currentTab === 'dashboard' ? (
            <>
              {/* Welcome & Storage Metrics */}
              <StorageStatsWidget stats={stats} userName={user.full_name} />

              {/* Categories Grid */}
              <CategoryGrid
                categories={stats?.categories}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
              />

              {/* Main Section: Recent Files & Audit Feed */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
                {/* Recent Files Table (2 Columns) */}
                <div className="lg:col-span-2 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-800 uppercase tracking-wider">
                      {selectedCategory ? `${selectedCategory.toUpperCase()} Files` : 'Recent Files in Vault'}
                    </h2>
                    <button
                      onClick={() => setCurrentTab('files')}
                      className="text-xs text-[#15803D] hover:underline font-semibold flex items-center gap-1"
                    >
                      View All Files <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <RecentFilesTable
                    files={files}
                    onDownload={handleDownload}
                    onShare={(f) => setShareFileTarget(f)}
                    onDelete={handleDelete}
                    onToggleStar={handleToggleStar}
                    onViewDetails={(f) => setDetailFileTarget(f)}
                    onOpenUpload={() => setIsUploadOpen(true)}
                  />
                </div>

                {/* Audit Trail (1 Column) */}
                <div className="lg:col-span-1 space-y-3">
                  <RecentActivityList activities={stats?.recent_activities} />
                </div>
              </div>
            </>
          ) : (
            <FileManagementView
              files={files}
              folders={folders}
              activeFolderId={activeFolderId}
              onSelectFolder={setActiveFolderId}
              onOpenNewFolder={() => setIsNewFolderOpen(true)}
              onDeleteFolder={handleDeleteFolder}
              onDownload={handleDownload}
              onShare={(f) => setShareFileTarget(f)}
              onDelete={handleDelete}
              onToggleStar={handleToggleStar}
              onViewDetails={(f) => setDetailFileTarget(f)}
              onOpenUpload={() => setIsUploadOpen(true)}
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
        onDownload={handleDownload}
        onShare={(f) => {
          setDetailFileTarget(null);
          setShareFileTarget(f);
        }}
        onDelete={handleDelete}
      />
    </div>
  );
}
