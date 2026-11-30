import React, { useState, useRef, useEffect } from 'react';
import { 
  Search, 
  UploadCloud, 
  FolderPlus, 
  LogOut, 
  User as UserIcon, 
  ShieldCheck,
  ChevronDown
} from 'lucide-react';
import { Button } from '../ui/Button';
import { Badge } from '../ui/ProgressBar';

export const Navbar = ({ 
  user, 
  onLogout, 
  onOpenUpload, 
  onOpenNewFolder, 
  searchQuery, 
  onSearchChange 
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

  return (
    <header className="h-16 bg-white border-b border-slate-200/80 px-6 flex items-center justify-between sticky top-0 z-30">
      {/* Global Search Bar */}
      <div className="relative w-96 max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search encrypted files, tags, or hashes..."
          className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#15803D] focus:ring-2 focus:ring-[#DCFCE7] transition-all"
        />
      </div>

      {/* Action Buttons & User Menu */}
      <div className="flex items-center gap-3">
        <Button 
          variant="secondary" 
          size="sm" 
          icon={FolderPlus} 
          onClick={onOpenNewFolder}
          className="hidden sm:inline-flex"
        >
          New Folder
        </Button>

        <Button 
          variant="primary" 
          size="sm" 
          icon={UploadCloud} 
          onClick={onOpenUpload}
        >
          Upload File
        </Button>

        <div className="h-6 w-px bg-slate-200 mx-1" />

        {/* Profile Dropdown */}
        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            className="flex items-center gap-2 p-1.5 rounded-xl hover:bg-slate-50 transition-colors border border-transparent hover:border-slate-200"
          >
            <div className="w-8 h-8 rounded-full bg-[#166534] text-white flex items-center justify-center font-semibold text-xs shadow-xs">
              {user?.full_name?.charAt(0).toUpperCase() || 'U'}
            </div>
            <div className="text-left hidden md:block">
              <span className="text-xs font-semibold text-slate-800 block leading-tight">{user?.full_name}</span>
              <span className="text-[10px] text-slate-400 font-medium">{user?.role || 'User'}</span>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-slate-100 py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
              <div className="px-4 py-3 border-b border-slate-100">
                <p className="text-sm font-semibold text-slate-900">{user?.full_name}</p>
                <p className="text-xs text-slate-500 truncate">{user?.email}</p>
                <div className="mt-2 flex items-center gap-1.5">
                  <Badge variant="green">{user?.role} Tier</Badge>
                  <span className="text-[10px] text-slate-400 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3 text-[#15803D]" /> Verified
                  </span>
                </div>
              </div>

              <div className="py-1">
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    onLogout();
                  }}
                  className="w-full px-4 py-2 text-left text-sm text-rose-600 hover:bg-rose-50 flex items-center gap-2 transition-colors font-medium"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Log out of TrustShare</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
