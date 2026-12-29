import React from 'react';
import { SecurityBackground } from './SecurityBackground';

export const BrandPanel = () => {
  return (
    <aside
      aria-label="TrustShare workspace branding"
      className="relative w-full md:w-[46%] lg:w-[48%] flex flex-col justify-between px-6 py-5 sm:px-8 sm:py-8 lg:px-11 lg:py-11 text-white overflow-hidden select-none"
    >
      <SecurityBackground />

      {/* Top Brand Mark */}
      <div className="relative z-10 flex items-center justify-between md:justify-start gap-3 animate-fade-in">
        <div className="flex items-center gap-3">
          <div
            className="w-10 h-10 lg:w-11 lg:h-11 rounded-2xl flex items-center justify-center shrink-0"
            style={{
              background: 'linear-gradient(145deg, #CEFF8E 0%, #B9FF66 65%, #9AE640 100%)',
              boxShadow:
                '0 10px 22px -6px rgba(185,255,102,0.45), inset 0 2px 4px rgba(255,255,255,0.75)',
            }}
          >
            <svg
              className="w-5 h-5 text-[#191A23]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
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
            <span className="font-sans text-lg sm:text-xl lg:text-2xl font-bold tracking-tight text-white block leading-none">
              TrustShare
            </span>
            <span className="md:hidden text-[11px] font-medium text-[#B9FF66] block mt-0.5">
              Secure. Share. Collaborate.
            </span>
          </div>
        </div>
      </div>

      {/* Emerging Headline Block (Tablet & Desktop) */}
      <div className="relative z-10 hidden md:flex flex-col justify-center my-auto py-8 animate-shield-enter">
        <span className="inline-flex w-fit items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-[#B9FF66]/30 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#B9FF66] mb-5 backdrop-blur-sm">
          <span className="w-1.5 h-1.5 rounded-full bg-[#B9FF66] animate-pulse" />
          Welcome
        </span>

        <h2 className="font-sans text-3xl lg:text-[42px] font-extrabold tracking-tight text-white leading-[1.08]">
          Secure. Share.{' '}
          <span className="text-[#B9FF66]">Collaborate.</span>
        </h2>
        <p className="mt-4 text-sm lg:text-[15px] text-white/80 max-w-xs leading-relaxed">
          Your trusted workspace for secure file sharing and collaboration.
        </p>

        {/* Minimal visual feature pills (no encryption algorithm labels) */}
        <div className="mt-7 flex flex-wrap gap-2">
          {['Role-Based Access', 'Team Workspaces', 'Live Activity'].map((label) => (
            <span
              key={label}
              className="px-3 py-1.5 rounded-full bg-white/10 border border-white/15 text-[11px] font-medium text-white/90 backdrop-blur-sm"
            >
              {label}
            </span>
          ))}
        </div>
      </div>

      {/* Footer Tag */}
      <div className="relative z-10 hidden md:flex items-center justify-between gap-2 text-[11px] font-semibold tracking-wide">
        <span className="px-2.5 py-1 rounded-full bg-[#111218]/75 text-[#F3F3F3]/85 backdrop-blur-sm">
          TRUSTED FILE PLATFORM
        </span>
        <span className="px-2.5 py-1 rounded-full bg-[#111218]/85 text-[#B9FF66] border border-[#B9FF66]/25 backdrop-blur-sm">
          ENTERPRISE READY
        </span>
      </div>
    </aside>
  );
};
