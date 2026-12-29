import React, { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';

const STATUS_STEPS = [
  'Verifying session integrity…',
  'Validating access policies…',
  'Synchronizing secure workspace…',
];

export const SecurityLoader = () => {
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setStepIdx((prev) => (prev + 1) % STATUS_STEPS.length);
    }, 1100);
    return () => clearInterval(timer);
  }, []);

  return (
    <div
      className="relative min-h-screen w-full flex flex-col items-center justify-center px-6 overflow-hidden select-none"
      style={{
        background:
          'radial-gradient(48rem 36rem at 50% 44%, rgba(185, 255, 102, 0.14), transparent 62%), #191A23',
      }}
      role="status"
      aria-live="polite"
      aria-label="Verifying TrustShare session"
    >
      {/* Subtle architectural dot pattern */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full opacity-20"
        viewBox="0 0 800 600"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <pattern id="ts-loader-grid" width="36" height="36" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.15" fill="#B9FF66" fillOpacity="0.45" />
          </pattern>
        </defs>
        <rect width="800" height="600" fill="url(#ts-loader-grid)" />
      </svg>

      {/* Animated Shield Reticle Centerpiece */}
      <div className="relative z-10 flex flex-col items-center text-center">
        <div className="relative w-32 h-32 flex items-center justify-center mb-7">
          {/* Expanding radar pulse waves */}
          <span
            aria-hidden="true"
            className="animate-radar-ping absolute inset-3 rounded-full border-2 border-[#B9FF66]/55"
          />
          <span
            aria-hidden="true"
            className="animate-radar-ping absolute inset-3 rounded-full border border-[#B9FF66]/35"
            style={{ animationDelay: '0.65s' }}
          />

          {/* Outer rotating orbital scan ring */}
          <svg
            aria-hidden="true"
            viewBox="0 0 120 120"
            className="animate-orbit-sync absolute inset-0 w-full h-full"
            fill="none"
          >
            <circle
              cx="60"
              cy="60"
              r="54"
              stroke="rgba(185,255,102,0.16)"
              strokeWidth="2.5"
            />
            <path
              d="M60 6 A54 54 0 0 1 114 60"
              stroke="#B9FF66"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <circle cx="60" cy="6" r="4" fill="#B9FF66" />
          </svg>

          {/* Center Charcoal & Electric Lime Shield Medallion */}
          <div className="relative w-16 h-16 rounded-2xl bg-[#B9FF66] text-[#191A23] flex items-center justify-center shadow-[0_0_36px_rgba(185,255,102,0.42),inset_0_2px_6px_rgba(255,255,255,0.65)]">
            <ShieldCheck className="w-8 h-8" strokeWidth={2.2} aria-hidden="true" />
          </div>
        </div>

        {/* Brand Wordmark */}
        <h1 className="font-sans text-2xl font-extrabold tracking-tight text-white">
          Trust<span className="text-[#B9FF66]">Share</span>
        </h1>

        {/* Rotating Security Status Copy */}
        <p className="mt-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#B9FF66]/90 min-h-[18px] transition-opacity duration-300">
          {STATUS_STEPS[stepIdx]}
        </p>

        {/* Sleek Animated Lime Progress Track */}
        <div className="mt-6 w-56 h-1.5 rounded-full bg-white/10 overflow-hidden relative">
          <div className="absolute inset-y-0 left-0 w-2/3 rounded-full bg-[#B9FF66] animate-progress-sheen" />
        </div>

        <p className="mt-4 text-[11px] font-medium text-white/45 tracking-wide">
          Protected Workspace Session Handshake
        </p>
      </div>
    </div>
  );
};
