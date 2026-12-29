import React from 'react';
import { SecurityBackground } from './SecurityBackground';
import { LoginIllustration } from './LoginIllustration';

export const BrandPanel = () => {
  return (
    <aside
      aria-label="TrustShare workspace branding"
      className="relative w-full md:w-[44%] lg:w-[48%] md:min-h-screen flex flex-col justify-between px-5 py-4 sm:px-8 sm:py-6 lg:px-12 lg:py-10 text-[#101722] overflow-hidden select-none border-b md:border-b-0 md:border-r border-[#166534]/10"
    >
      <SecurityBackground />

      {/* Top Brand Logo & Wordmark */}
      <div className="relative z-10 flex items-center justify-between md:justify-start gap-3 animate-fade-in">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <div className="w-9 h-9 lg:w-10 lg:h-10 rounded-xl bg-[#166534] text-white flex items-center justify-center shadow-[0_8px_18px_-6px_rgba(22,101,52,0.45)]">
            <svg
              className="w-5 h-5 text-[#DCFCE7]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <rect x="9" y="10" width="6" height="5" rx="1" />
              <path d="M10.5 10V8.8a1.5 1.5 0 0 1 3 0V10" />
            </svg>
          </div>
          <div>
            <span className="font-sans text-lg sm:text-xl lg:text-2xl font-bold tracking-tight text-[#166534] block leading-none">
              TrustShare
            </span>
            <span className="md:hidden text-[11px] font-medium text-[#15803D] block mt-0.5">
              Secure. Share. Collaborate.
            </span>
          </div>
        </div>
      </div>

      {/* Center Illustration & Tagline (Tablet & Desktop) */}
      <div className="relative z-10 hidden md:flex flex-col items-center text-center my-auto py-4 animate-shield-enter">
        <LoginIllustration className="max-w-[260px] lg:max-w-[380px] mb-5 lg:mb-7" />

        <h2 className="font-sans text-2xl lg:text-[32px] font-bold tracking-tight text-[#166534] leading-tight">
          Secure. Share. Collaborate.
        </h2>
        <p className="mt-2.5 text-sm lg:text-[15px] text-[#344256] max-w-sm leading-relaxed">
          Your trusted workspace for secure file sharing and collaboration.
        </p>
      </div>

      {/* Minimal Footer Spacing Balance on Desktop/Tablet */}
      <div className="relative z-10 hidden md:flex items-center justify-center text-xs font-medium text-[#166534]/75 tracking-wide">
        <span>Trusted File Collaboration Platform</span>
      </div>
    </aside>
  );
};
