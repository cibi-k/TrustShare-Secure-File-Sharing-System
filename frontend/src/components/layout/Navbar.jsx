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
  CheckCheck
} from 'lucide-react';
import api from '../../services/api';
import { Button } from '../ui/Button';
import { Badge } from '../ui/ProgressBar';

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
  onOpenNotifications
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [recentNotifs, setRecentNotifs] = useState([]);
  const [loadingBell, setLoadingBell] = useState(false);
  const menuRef = useRef(null);
  const bellRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
      if (bellRef.current && !bellRef.current.contains(e.target)) {
        setBellOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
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
      // Ignore transient errors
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

  const isGuest = user?.role === 'Guest';

  return (
    <header className="h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-30">
      {/* Left: Mobile Menu + Global Search */}
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100 transition-colors shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search files..."
            aria-label="Search files"
            className="w-full pl-10 pr-8 py-2 bg-slate-50/80 border border-slate-200/80 rounded-xl text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#15803D] focus:ring-4 focus:ring-[#DCFCE7] transition-all duration-200"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Right: Actions & Profile */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {!isGuest && (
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

        {isGuest && (
          <Badge variant="gray" className="hidden sm:inline-flex">
            Read-only
          </Badge>
        )}

        <div className="h-5 w-px bg-slate-200 mx-0.5 hidden sm:block" />

        {/* Notification Bell Dropdown */}
        <div className="relative" ref={bellRef}>
          <button
            type="button"
            onClick={handleToggleBell}
            aria-label="Open notifications"
            aria-expanded={bellOpen}
            className="relative p-2 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <Bell className="w-4 h-4" />
            {unreadNotifications > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#15803D] text-white text-[10px] font-semibold flex items-center justify-center">
                {unreadNotifications > 99 ? '99+' : unreadNotifications}
              </span>
            )}
          </button>

          {bellOpen && (
            <div className="absolute right-0 mt-2 w-80 max-w-[90vw] bg-white rounded-2xl shadow-xl border border-slate-200/80 z-50 animate-dropdown-in overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900">
                  Notifications ({unreadNotifications} unread)
                </span>
                {unreadNotifications > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllBellRead}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#15803D] hover:text-[#166534]"
                  >
                    <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                  </button>
                )}
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {loadingBell ? (
                  <div className="p-6 text-center text-xs text-slate-400">Loading...</div>
                ) : recentNotifs.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">No notifications yet.</div>
                ) : (
                  recentNotifs.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => handleMarkItemRead(n)}
                      className={`px-4 py-3 cursor-pointer transition-colors ${
                        !n.is_read ? 'bg-[#F0FDF4]/70 hover:bg-[#DCFCE7]/50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-800 leading-snug">{n.title}</p>
                        {!n.is_read && <Check className="w-3.5 h-3.5 text-[#15803D] shrink-0 mt-0.5" />}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{n.description}</p>
                      <span className="text-[10px] text-slate-400 mt-1 block">
                        {n.created_at ? new Date(n.created_at).toLocaleString() : 'Recent'}
                      </span>
                    </div>
                  ))
                )}
              </div>

              <div className="p-2 border-t border-slate-100 bg-slate-50/50">
                <button
                  type="button"
                  onClick={() => {
                    setBellOpen(false);
                    if (onOpenNotifications) onOpenNotifications();
                  }}
                  className="w-full py-1.5 text-center text-xs font-medium text-[#15803D] hover:bg-[#DCFCE7]/50 rounded-xl transition-colors"
                >
                  View notification history
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Profile Dropdown */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-expanded={menuOpen}
            aria-label="User profile menu"
            className="flex items-center gap-2.5 p-1.5 rounded-xl hover:bg-slate-50 transition-colors border border-transparent hover:border-slate-200/80"
          >
            <div className="w-8 h-8 rounded-full bg-[#DCFCE7] text-[#166534] border border-[#15803D]/20 flex items-center justify-center font-semibold text-xs">
              {user?.full_name?.charAt(0).toUpperCase() || 'U'}
            </div>
            <div className="text-left hidden md:block">
              <span className="text-xs font-semibold text-slate-800 block leading-tight max-w-[120px] truncate">
                {user?.full_name}
              </span>
              <span className="text-[11px] text-slate-400 font-medium">
                {user?.role || 'User'}
              </span>
            </div>
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 hidden sm:block ${
                menuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-2 w-60 bg-white rounded-2xl shadow-xl border border-slate-200/80 py-1.5 z-50 animate-dropdown-in">
              <div className="px-4 py-3 border-b border-slate-100">
                <p className="text-sm font-semibold text-slate-900 truncate">
                  {user?.full_name}
                </p>
                <p className="text-xs text-slate-500 truncate mt-0.5">{user?.email}</p>
                <div className="mt-2.5">
                  <Badge variant={isGuest ? 'gray' : 'green'}>
                    {user?.role || 'User'} Account
                  </Badge>
                </div>
              </div>

              <div className="p-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onLogout();
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-rose-600 hover:bg-rose-50 rounded-xl flex items-center gap-2 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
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
