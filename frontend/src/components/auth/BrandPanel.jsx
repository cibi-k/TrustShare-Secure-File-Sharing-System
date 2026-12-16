import React from 'react';
import { SecurityBackground } from './SecurityBackground';

export const BrandPanel = () => {
  return (
    <aside
      aria-label="TrustShare security branding"
      className="relative w-full lg:w-[45%] lg:min-h-screen flex flex-col justify-between px-5 py-5 sm:px-10 sm:py-8 lg:px-12 lg:py-12 text-white overflow-hidden select-none"
    >
      <SecurityBackground />

      {/* Minimal Top Brand Header */}
      <div className="relative z-10 flex items-center gap-3 animate-fade-in">
        <div className="w-9 h-9 lg:w-10 lg:h-10 rounded-xl bg-white/10 backdrop-blur-md border border-[#DCFCE7]/25 flex items-center justify-center shadow-[0_8px_20px_-6px_rgba(0,0,0,0.45)]">
          <svg
            className="w-5 h-5 text-[#DCFCE7]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            <rect x="9" y="10" width="6" height="5" rx="1" />
            <path d="M10.5 10V8.8a1.5 1.5 0 0 1 3 0V10" />
          </svg>
        </div>
        <span className="font-serif text-xl lg:text-2xl font-semibold tracking-tight text-white">
          TrustShare
        </span>
      </div>

      {/* Centerpiece Shield / Lock Focus */}
      <div className="relative z-10 flex flex-col items-center text-center my-3 sm:my-5 lg:my-auto animate-shield-enter">
        <div className="relative flex items-center justify-center w-24 h-24 sm:w-36 sm:h-36 lg:w-52 lg:h-52">
          {/* Outer slow orbital security ring */}
          <svg
            aria-hidden="true"
            viewBox="0 0 200 200"
            className="animate-orbit-slow absolute inset-0 w-full h-full text-[#DCFCE7]/30"
            fill="none"
          >
            <circle
              cx="100"
              cy="100"
              r="94"
              stroke="currentColor"
              strokeWidth="1.25"
              strokeDasharray="6 9"
            />
            <circle cx="100" cy="6" r="3" fill="#DCFCE7" fillOpacity="0.8" />
          </svg>

          {/* Ambient inner glow */}
          <div
            aria-hidden="true"
            className="animate-security-aura absolute inset-3 sm:inset-5 rounded-full blur-xl bg-[#15803D]/55"
          />

          {/* Shield & Lock Glass Medallion */}
          <div className="relative w-16 h-16 sm:w-24 sm:h-24 lg:w-32 lg:h-32 rounded-2xl lg:rounded-3xl bg-gradient-to-br from-[#15803D]/85 via-[#166534]/90 to-[#0B2418]/95 border border-[#DCFCE7]/35 shadow-[0_24px_50px_-12px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(220,252,231,0.35)] flex items-center justify-center backdrop-blur-md">
            <svg
              aria-hidden="true"
              viewBox="0 0 64 64"
              className="w-9 h-9 sm:w-12 sm:h-12 lg:w-16 lg:h-16"
              fill="none"
            >
              <path
                d="M32 7L12 15v15c0 13.6 8.5 25.1 20 29 11.5-3.9 20-15.4 20-29V15L32 7z"
                fill="#0B2418"
                fillOpacity="0.5"
                stroke="#DCFCE7"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <rect
                x="23"
                y="29"
                width="18"
                height="14"
                rx="3"
                fill="#15803D"
                fillOpacity="0.55"
                stroke="#DCFCE7"
                strokeWidth="2.2"
              />
              <path
                d="M26.5 29v-3.5a5.5 5.5 0 0 1 11 0V29"
                stroke="#DCFCE7"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              <circle cx="32" cy="36" r="2" fill="#DCFCE7" />
            </svg>
          </div>
        </div>

        <p className="mt-3 sm:mt-4 lg:mt-6 font-serif text-xl sm:text-2xl lg:text-3xl font-semibold tracking-tight text-[#DCFCE7]">
          Secure. Share. Trust.
        </p>
        <p className="hidden sm:block mt-2 text-xs sm:text-sm text-white/75 max-w-xs leading-relaxed">
          Private encrypted file exchange protected by AES-256-GCM and verified access policies.
        </p>
      </div>

      {/* Subtle Footer Alignment Spacer on Desktop */}
      <div className="relative z-10 hidden lg:flex items-center justify-between text-[11px] text-[#DCFCE7]/60 tracking-wide">
        <span>END-TO-END VAULT</span>
        <span>ZERO-TRUST ACCESS</span>
      </div>
    </aside>
  );
};
