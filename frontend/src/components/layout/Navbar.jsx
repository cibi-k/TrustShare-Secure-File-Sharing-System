import React, { useState, useRef, useEffect } from 'react';
import {
  Search,
  UploadCloud,
  FolderPlus,
  LogOut,
  ChevronDown,
  Menu,
  X
} from 'lucide-react';
import { Button } from '../ui/Button';
import { Badge } from '../ui/ProgressBar';

export const Navbar = ({
  user,
  onLogout,
  onOpenUpload,
  onOpenNewFolder,
  searchQuery,
  onSearchChange,
  onOpenMobileMenu
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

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
