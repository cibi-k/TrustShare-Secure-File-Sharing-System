import React from 'react';

export const SecurityLoader = () => {
  return (
    <div
      className="min-h-screen w-full bg-white flex flex-col items-center justify-center px-6 select-none"
      role="status"
      aria-live="polite"
      aria-label="Loading TrustShare"
    >
      <div className="flex flex-col items-center text-center">
        {/* Minimal Animated Claymorphic Security Shield */}
        <div className="relative w-24 h-28 flex items-center justify-center mb-4">
          <span
            aria-hidden="true"
            className="absolute bottom-1 w-14 h-3 rounded-full bg-[#191A23]/12 blur-md animate-shield-shadow"
          />

          <svg
            viewBox="0 0 160 176"
            className="relative w-20 h-24 animate-shield-clay-float drop-shadow-[0_14px_20px_rgba(25,26,35,0.16)]"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="ts-light-shield-outer" x1="24" y1="12" x2="136" y2="162" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#E2FFA8" />
                <stop offset="50%" stopColor="#B9FF66" />
                <stop offset="100%" stopColor="#94DE3E" />
              </linearGradient>
              <linearGradient id="ts-light-shield-inner" x1="40" y1="30" x2="122" y2="146" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#262836" />
                <stop offset="100%" stopColor="#191A23" />
              </linearGradient>
            </defs>

            <path
              d="M80 12 C96 24 120 31 138 35 C142 36 145 40 145 44 V82 C145 122 117 151 85.5 164.5 C82 166 78 166 74.5 164.5 C43 151 15 122 15 82 V44 C15 40 18 36 22 35 C40 31 64 24 80 12 Z"
              fill="url(#ts-light-shield-outer)"
              stroke="#191A23"
              strokeWidth="4.5"
              strokeLinejoin="round"
            />
            <path
              d="M80 30 C93 39 111 45 125 48.5 C127.5 49 129 51 129 53.5 V81 C129 111 107 134 83 145.5 C81.1 146.3 78.9 146.3 77 145.5 C53 134 31 111 31 81 V53.5 C31 51 32.5 49 35 48.5 C49 45 67 39 80 30 Z"
              fill="url(#ts-light-shield-inner)"
            />
            <g className="animate-lock-pulse" style={{ transformOrigin: '80px 92px' }}>
              <path
                d="M66 82 V72 C66 64.3 72.3 58 80 58 C87.7 58 94 64.3 94 72 V82"
                stroke="#B9FF66"
                strokeWidth="8"
                strokeLinecap="round"
              />
              <rect x="58" y="80" width="44" height="36" rx="11" fill="#B9FF66" />
              <circle cx="80" cy="95.5" r="4.2" fill="#191A23" />
              <path
                d="M78.4 98 L77.4 105.5 C77.3 106.3 77.9 107 78.8 107 H81.2 C82.1 107 82.7 106.3 82.6 105.5 L81.6 98 Z"
                fill="#191A23"
              />
            </g>
          </svg>
        </div>

        {/* Clean Wordmark */}
        <h1 className="font-['Space_Grotesk','Plus_Jakarta_Sans',sans-serif] text-xl font-bold tracking-[-0.03em] text-[#191A23]">
          TrustShare
        </h1>

        <p className="mt-1.5 font-['Plus_Jakarta_Sans','Inter',sans-serif] text-xs font-medium text-[#191A23]/55">
          Loading your workspace…
        </p>

        {/* Simple Sleek Progress Bar */}
        <div className="mt-5 w-44 h-1.5 rounded-full bg-[#F3F3F3] overflow-hidden">
          <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-[#191A23] to-[#B9FF66] animate-progress-sheen" />
        </div>
      </div>
    </div>
  );
};
