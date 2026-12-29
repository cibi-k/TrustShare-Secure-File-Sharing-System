import React, { useEffect, useState } from 'react';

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
          'radial-gradient(46rem 34rem at 50% 42%, rgba(185, 255, 102, 0.14), transparent 60%), #191A23',
      }}
      role="status"
      aria-live="polite"
      aria-label="Verifying TrustShare session"
    >
      {/* Subtle architectural dot pattern */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.14]"
        viewBox="0 0 800 600"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <pattern id="ts-loader-grid" width="36" height="36" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.2" fill="#B9FF66" fillOpacity="0.65" />
          </pattern>
        </defs>
        <rect width="800" height="600" fill="url(#ts-loader-grid)" />
      </svg>

      {/* Main Claymorphic Shield Stage */}
      <div className="relative z-10 flex flex-col items-center text-center">
        <div className="relative w-44 h-44 flex items-center justify-center mb-4">
          {/* Soft expanding lime security aura */}
          <span
            aria-hidden="true"
            className="animate-shield-aura absolute w-32 h-32 rounded-full bg-[#B9FF66]/18 blur-xl"
          />

          {/* Orbiting tiny clay beads */}
          <svg
            aria-hidden="true"
            viewBox="0 0 180 180"
            className="animate-orbit-sync absolute inset-0 w-full h-full"
            fill="none"
          >
            <circle
              cx="90"
              cy="90"
              r="76"
              stroke="rgba(243,243,243,0.12)"
              strokeWidth="1.5"
              strokeDasharray="6 10"
            />
            <circle cx="90" cy="14" r="5" fill="#B9FF66" />
            <circle cx="166" cy="90" r="3" fill="#F3F3F3" fillOpacity="0.45" />
          </svg>

          {/* Soft 3D Clay Floor Shadow under floating shield */}
          <span
            aria-hidden="true"
            className="absolute bottom-3 w-24 h-4 rounded-full bg-black/55 blur-md animate-shield-shadow"
          />

          {/* Sculpted 3D Claymorphic Security Shield */}
          <svg
            viewBox="0 0 160 176"
            className="relative w-32 h-36 animate-shield-clay-float drop-shadow-[0_22px_30px_rgba(0,0,0,0.52)]"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              {/* Outer puffy lime clay rim */}
              <linearGradient id="clayShieldOuter" x1="22" y1="12" x2="138" y2="162" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#E6FFB8" />
                <stop offset="42%" stopColor="#B9FF66" />
                <stop offset="100%" stopColor="#8FD63B" />
              </linearGradient>

              {/* Soft inner charcoal clay face */}
              <linearGradient id="clayShieldInner" x1="40" y1="30" x2="122" y2="146" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#2B2D3C" />
                <stop offset="55%" stopColor="#191A23" />
                <stop offset="100%" stopColor="#111218" />
              </linearGradient>

              {/* Glossy top highlight reflection */}
              <linearGradient id="clayGloss" x1="80" y1="18" x2="80" y2="82" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.62" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>

              {/* Puffy 3D padlock body gradient */}
              <linearGradient id="clayLockBody" x1="58" y1="78" x2="104" y2="122" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#E2FFA8" />
                <stop offset="50%" stopColor="#B9FF66" />
                <stop offset="100%" stopColor="#94DE3E" />
              </linearGradient>

              {/* Subtle soft clay bevel filter */}
              <filter id="clayInnerDepth" x="-15%" y="-15%" width="130%" height="130%">
                <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#000000" floodOpacity="0.45" />
              </filter>
            </defs>

            {/* Outer thick puffy clay shield silhouette */}
            <path
              d="M80 12 C96 24 120 31 138 35 C142 36 145 40 145 44 V82 C145 122 117 151 85.5 164.5 C82 166 78 166 74.5 164.5 C43 151 15 122 15 82 V44 C15 40 18 36 22 35 C40 31 64 24 80 12 Z"
              fill="url(#clayShieldOuter)"
              stroke="#191A23"
              strokeWidth="4"
              strokeLinejoin="round"
            />

            {/* Top glossy clay pillow highlight */}
            <path
              d="M80 20 C93 30 113 36 129 39.5 C132 40 134 42.5 134 45.5 V54 C112 46 48 46 26 54 V45.5 C26 42.5 28 40 31 39.5 C47 36 67 30 80 20 Z"
              fill="url(#clayGloss)"
            />

            {/* Inner recessed charcoal clay shield */}
            <path
              d="M80 28 C93 38 112 44 126 47.5 C128.5 48 130 50.2 130 52.8 V81 C130 112 108 136 83 147.2 C81.1 148 78.9 148 77 147.2 C52 136 30 112 30 81 V52.8 C30 50.2 31.5 48 34 47.5 C48 44 67 38 80 28 Z"
              fill="url(#clayShieldInner)"
              filter="url(#clayInnerDepth)"
            />

            {/* Subtle top bevel inside charcoal cavity */}
            <path
              d="M80 31 C92 40 109 45.5 123 49"
              stroke="#FFFFFF"
              strokeOpacity="0.16"
              strokeWidth="2.5"
              strokeLinecap="round"
            />

            {/* Animated 3D Clay Padlock inside the shield */}
            <g className="animate-lock-pulse" style={{ transformOrigin: '80px 92px' }}>
              {/* Lock shackle */}
              <path
                d="M65 81 V70 C65 61.7 71.7 55 80 55 C88.3 55 95 61.7 95 70 V81"
                stroke="#B9FF66"
                strokeWidth="8.5"
                strokeLinecap="round"
              />
              {/* Shackle glossy highlight */}
              <path
                d="M68 74 V70 C68 63.4 73.4 58 80 58"
                stroke="#FFFFFF"
                strokeOpacity="0.55"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              {/* Puffy rounded lock body */}
              <rect
                x="56"
                y="78"
                width="48"
                height="40"
                rx="13"
                fill="url(#clayLockBody)"
                stroke="#111218"
                strokeWidth="2.5"
              />
              {/* Gloss strip on top of lock body */}
              <rect
                x="63"
                y="83"
                width="34"
                height="7"
                rx="3.5"
                fill="#FFFFFF"
                fillOpacity="0.48"
              />
              {/* Keyhole */}
              <circle cx="80" cy="96" r="4.8" fill="#191A23" />
              <path
                d="M78.2 98.5 L77 107.2 C76.9 108.1 77.6 109 78.5 109 H81.5 C82.4 109 83.1 108.1 83 107.2 L81.8 98.5 Z"
                fill="#191A23"
              />
            </g>

            {/* Animated soft diagonal light sheen sweeping across the shield */}
            <rect
              x="40"
              y="20"
              width="22"
              height="140"
              rx="11"
              fill="#FFFFFF"
              fillOpacity="0.12"
              className="animate-shield-sheen"
              transform="rotate(20 80 88)"
            />
          </svg>
        </div>

        {/* Brand Wordmark */}
        <h1 className="font-sans text-2xl font-extrabold tracking-tight text-white">
          Trust<span className="text-[#B9FF66]">Share</span>
        </h1>

        {/* Rotating Security Status Copy */}
        <p className="mt-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#B9FF66] min-h-[18px] transition-opacity duration-300">
          {STATUS_STEPS[stepIdx]}
        </p>

        {/* Recessed Clay Progress Track */}
        <div
          className="mt-6 w-56 h-2.5 rounded-full bg-[#111218] overflow-hidden relative p-0.5"
          style={{
            boxShadow: 'inset 0 2px 5px rgba(0,0,0,0.65), 0 1px 0 rgba(255,255,255,0.08)',
          }}
        >
          <div className="h-full w-2/3 rounded-full bg-[#B9FF66] animate-progress-sheen shadow-[0_0_12px_rgba(185,255,102,0.55)]" />
        </div>

        <p className="mt-4 text-[11px] font-medium text-[#F3F3F3]/50 tracking-wide">
          Protected Workspace Session Handshake
        </p>
      </div>
    </div>
  );
};
