import React from 'react';
import { SecurityBackground } from './SecurityBackground';
import { LoginIllustration } from './LoginIllustration';

export const BrandPanel = () => {
  return (
    <aside
      aria-label="TrustShare workspace branding"
      className="relative w-full md:w-[39%] lg:w-[48%] md:min-h-screen flex flex-col justify-between px-5 py-4 sm:px-6 sm:py-6 lg:px-12 lg:py-10 text-[#0F2419] overflow-hidden select-none border-b md:border-b-0 md:border-r border-white/60"
    >
      <SecurityBackground />

      {/* Top Clay Brand Badge & Wordmark */}
      <div className="relative z-10 flex items-center justify-between md:justify-start gap-3 animate-fade-in">
        <div className="flex items-center gap-3">
          <div className="clay-button w-10 h-10 lg:w-11 lg:h-11 rounded-2xl text-white flex items-center justify-center">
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
            <span className="font-sans text-lg sm:text-xl lg:text-2xl font-bold tracking-tight text-[#114E2A] block leading-none">
              TrustShare
            </span>
            <span className="md:hidden text-[11px] font-medium text-[#15803D] block mt-0.5">
              Secure. Share. Collaborate.
            </span>
          </div>
        </div>
      </div>

      {/* Center Clay Illustration & Tagline (Tablet & Desktop) */}
      <div className="relative z-10 hidden md:flex flex-col items-center text-center my-auto py-4 animate-shield-enter">
        <LoginIllustration className="max-w-[230px] lg:max-w-[390px] mb-4 lg:mb-7" />

        <h2 className="font-sans text-xl lg:text-[32px] font-bold tracking-tight text-[#0F3D22] leading-tight">
          Secure. Share. Collaborate.
        </h2>
        <p className="mt-2.5 text-sm lg:text-[15px] text-[#285038] max-w-sm leading-relaxed">
          Your trusted workspace for secure file sharing and collaboration.
        </p>
      </div>

      {/* Clay Pill Footer Tag */}
      <div className="relative z-10 hidden md:flex items-center justify-center">
        <span className="clay-soft-card px-4 py-1.5 rounded-full text-xs font-semibold text-[#166534] tracking-wide">
          Trusted File Collaboration Platform
        </span>
      </div>
    </aside>
  );
};
