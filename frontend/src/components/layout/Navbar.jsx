import React, { useState, useRef, useEffect } from 'react';
import {
  Search,
  UploadCloud,
  FolderPlus,
  LogOut,
  ChevronDown,
  Menu,
  X,
  Bell,
  Check,
  CheckCheck,
  Settings,
  Sun,
  Moon,
} from 'lucide-react';
import api from '../../services/api';
import { Button } from '../ui/Button';
import { Badge } from '../ui/ProgressBar';
import { isAdminRole, isExternalRole } from '../../utils/seo';

export const Navbar = ({
  user,
  onLogout,
  onOpenUpload,
  onOpenNewFolder,
  searchQuery,
  onSearchChange,
  onOpenMobileMenu,
  unreadNotifications = 0,
  onUnreadCountChange,
  onOpenNotifications,
  onOpenSettings,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [recentNotifs, setRecentNotifs] = useState([]);
  const [loadingBell, setLoadingBell] = useState(false);
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('trustshare_theme') === 'dark';
  });
  const menuRef = useRef(null);
  const bellRef = useRef(null);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      window.localStorage.setItem('trustshare_theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }, [darkMode]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
      if (bellRef.current && !bellRef.current.contains(e.target)) {
        setBellOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setBellOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const loadBellDropdown = async () => {
    setLoadingBell(true);
    try {
      const res = await api.get('/notifications', { params: { page: 1, page_size: 6 } });
      setRecentNotifs(res.data?.items || []);
      if (onUnreadCountChange) {
        onUnreadCountChange(res.data?.unread_count ?? 0);
      }
    } catch {
      // Transient errors ignored cleanly
    } finally {
      setLoadingBell(false);
    }
  };

  const handleToggleBell = () => {
    const next = !bellOpen;
    setBellOpen(next);
    if (next) {
      setMenuOpen(false);
      loadBellDropdown();
    }
  };

  const handleMarkItemRead = async (notif) => {
    if (notif.is_read) return;
    try {
      await api.patch(`/notifications/${notif.id}/read`);
      loadBellDropdown();
    } catch {}
  };

  const handleMarkAllBellRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      loadBellDropdown();
    } catch {}
  };

  const isExternal = isExternalRole(user);
  const canWriteWorkspace =
    !isExternal &&
    (user?.organization?.member_role !== 'viewer');
  const displayRoleLabel =
    isAdminRole(user)
      ? 'Administrator'
      : user?.organization && user?.role !== 'User'
        ? `Organization (${user.organization.member_role})`
        : isExternal
          ? 'External User'
          : user?.organization
            ? 'Individual + Team'
            : 'Individual User';

  return (
    <header className="glass-header h-16 px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-30">
      {/* Left: Mobile Menu + Global File Search */}
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 rounded-xl text-[#344256] hover:bg-[#B9FF66]/50 hover:text-[#191A23] transition-colors shrink-0"
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
        </button>

        <search className="relative flex-1 max-w-md">
          <Search
            className="w-4 h-4 text-[#344256]/55 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search files in workspace..."
            aria-label="Search files in workspace"
            className="w-full pl-10 pr-8 py-2 bg-white/80 border border-[#E5E7EB] rounded-xl text-sm text-[#101722] placeholder:text-[#344256]/55 focus:outline-none focus:bg-white focus:border-[#191A23] focus:ring-4 focus:ring-[#B9FF66] transition-all duration-200"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#344256]/60 hover:text-[#191A23] p-0.5 rounded"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </search>
      </div>

      {/* Right: Actions, Bell & Profile */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {canWriteWorkspace && (
          <>
            <Button
              variant="secondary"
              size="sm"
              icon={FolderPlus}
              onClick={onOpenNewFolder}
              className="hidden md:inline-flex"
            >
              New Folder
            </Button>

            <Button
              variant="primary"
              size="sm"
              icon={UploadCloud}
              onClick={onOpenUpload}
            >
              <span className="hidden sm:inline">Upload</span>
            </Button>
          </>
        )}

        {isExternal && (
          <Badge variant="gray" className="hidden sm:inline-flex">
            External Invitation Access
          </Badge>
        )}

        <div className="h-5 w-px bg-[#191A23]/15 mx-0.5 hidden sm:block" aria-hidden="true" />

        {/* Light / Dark Theme Toggle */}
        <button
          type="button"
          onClick={() => setDarkMode((prev) => !prev)}
          aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
          title={darkMode ? 'Light mode' : 'Dark mode'}
          className="p-2 rounded-xl border border-[#191A23]/15 bg-white hover:bg-[#B9FF66] text-[#191A23] transition-colors"
        >
          {darkMode ? (
            <Sun className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Moon className="w-4 h-4" aria-hidden="true" />
          )}
        </button>

        {/* Notification Bell Center */}
        <div className="relative" ref={bellRef}>
          <button
            type="button"
            onClick={handleToggleBell}
            aria-label={`Open notifications (${unreadNotifications} unread)`}
            aria-expanded={bellOpen}
            className="relative p-2 rounded-xl text-[#344256] hover:bg-[#B9FF66]/50 hover:text-[#191A23] transition-colors"
          >
            <Bell className="w-4 h-4" aria-hidden="true" />
            {unreadNotifications > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#191A23] text-white text-[10px] font-semibold flex items-center justify-center shadow-sm">
                {unreadNotifications > 99 ? '99+' : unreadNotifications}
              </span>
            )}
          </button>

          {bellOpen && (
            <div className="glass-panel absolute right-0 mt-2 w-80 max-w-[90vw] bg-white/95 rounded-2xl shadow-2xl border border-[#191A23]/20 z-50 animate-dropdown-in overflow-hidden">
              <div className="px-4 py-3 border-b border-[#E5E7EB] flex items-center justify-between bg-white/80">
                <span className="text-xs font-semibold text-[#101722]">
                  Notifications ({unreadNotifications} unread)
                </span>
                {unreadNotifications > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllBellRead}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#191A23] hover:text-[#191A23]"
                  >
                    <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" /> Mark all read
                  </button>
                )}
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-[#E5E7EB]/70">
                {loadingBell ? (
                  <div className="p-6 text-center text-xs text-[#344256]">Loading notifications...</div>
                ) : recentNotifs.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#344256]">No notifications yet.</div>
                ) : (
                  recentNotifs.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => handleMarkItemRead(n)}
                      className={`w-full text-left px-4 py-3 transition-colors block ${
                        !n.is_read ? 'bg-[#B9FF66]/45 hover:bg-[#B9FF66]/75' : 'hover:bg-[#F3F3F3]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-[#101722] leading-snug">{n.title}</p>
                        {!n.is_read && <Check className="w-3.5 h-3.5 text-[#191A23] shrink-0 mt-0.5" aria-hidden="true" />}
                      </div>
                      <p className="text-[11px] text-[#344256] mt-0.5 line-clamp-2">{n.description}</p>
                      <span className="text-[10px] font-mono text-[#344256]/70 mt-1 block">
                        {n.created_at ? new Date(n.created_at).toLocaleString() : 'Recent'}
                      </span>
                    </button>
                  ))
                )}
              </div>

              <div className="p-2 border-t border-[#E5E7EB] bg-[#F3F3F3]/80">
                <button
                  type="button"
                  onClick={() => {
                    setBellOpen(false);
                    onOpenNotifications?.();
                  }}
                  className="w-full py-1.5 text-center text-xs font-semibold text-[#191A23] hover:bg-[#B9FF66]/60 rounded-xl transition-colors"
                >
                  Open notification center
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Profile Dropdown */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => {
              setBellOpen(false);
              setMenuOpen((prev) => !prev);
            }}
            aria-expanded={menuOpen}
            aria-label="User profile menu"
            className="flex items-center gap-2.5 p-1.5 rounded-xl hover:bg-[#B9FF66]/40 transition-colors border border-transparent hover:border-[#191A23]/15"
          >
            <div className="w-8 h-8 rounded-full bg-[#191A23] text-[#B9FF66] border border-[#191A23]/30 flex items-center justify-center font-semibold text-xs">
              {user?.full_name?.charAt(0).toUpperCase() || 'U'}
            </div>
            <div className="text-left hidden md:block">
              <span className="text-xs font-semibold text-[#101722] block leading-tight max-w-[130px] truncate">
                {user?.full_name}
              </span>
              <span className="text-[11px] text-[#191A23] font-medium">
                {displayRoleLabel}
              </span>
            </div>
            <ChevronDown
              aria-hidden="true"
              className={`w-3.5 h-3.5 text-[#344256]/70 transition-transform duration-200 hidden sm:block ${
                menuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {menuOpen && (
            <div className="glass-panel absolute right-0 mt-2 w-64 bg-white/95 rounded-2xl shadow-2xl border border-[#191A23]/20 py-1.5 z-50 animate-dropdown-in">
              <div className="px-4 py-3 border-b border-[#E5E7EB]">
                <p className="text-sm font-semibold text-[#101722] truncate">{user?.full_name}</p>
                <p className="text-xs text-[#344256] truncate mt-0.5">{user?.email}</p>
                <div className="mt-2.5">
                  <Badge variant={isExternal ? 'gray' : 'green'}>{displayRoleLabel}</Badge>
                </div>
              </div>

              <div className="p-1.5 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenSettings?.();
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-[#172235] hover:bg-[#B9FF66]/50 hover:text-[#191A23] rounded-xl flex items-center gap-2 transition-colors"
                >
                  <Settings className="w-4 h-4" aria-hidden="true" />
                  <span>Workspace settings</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onLogout();
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-xl flex items-center gap-2 transition-colors"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
