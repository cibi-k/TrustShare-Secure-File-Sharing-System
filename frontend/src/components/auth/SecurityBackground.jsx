import React from 'react';

const FLOATING_NODES = [
  { top: '18%', left: '16%', size: 'w-2 h-2', delay: '0s' },
  { top: '28%', left: '78%', size: 'w-2.5 h-2.5', delay: '2.4s' },
  { top: '64%', left: '14%', size: 'w-2 h-2', delay: '4.1s' },
  { top: '74%', left: '80%', size: 'w-2 h-2', delay: '1.6s' },
  { top: '46%', left: '86%', size: 'w-1.5 h-1.5', delay: '3.3s' },
];

export const SecurityBackground = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden bg-gradient-to-br from-[#061810] via-[#0D2E1E] to-[#166534]"
    >
      {/* Soft top-left & center-right ambient radial glows */}
      <div
        className="absolute -top-24 -left-24 w-96 h-96 rounded-full blur-3xl opacity-35"
        style={{ background: 'radial-gradient(circle, #15803D 0%, transparent 70%)' }}
      />
      <div
        className="animate-security-aura absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[26rem] h-[26rem] rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(220, 252, 231, 0.24) 0%, rgba(21, 128, 61, 0.28) 45%, transparent 72%)',
        }}
      />

      {/* Subtle architectural geometric mesh & interconnected security nodes */}
      <svg
        className="animate-mesh-drift absolute -inset-6 w-[calc(100%+3rem)] h-[calc(100%+3rem)] opacity-35"
        viewBox="0 0 600 800"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <pattern id="ts-sec-grid" width="48" height="48" patternUnits="userSpaceOnUse">
            <path d="M 48 0 L 0 0 0 48" stroke="#DCFCE7" strokeOpacity="0.11" strokeWidth="0.75" />
          </pattern>
        </defs>
        <rect width="600" height="800" fill="url(#ts-sec-grid)" />

        {/* Subtle network connection lines representing encrypted transfer */}
        <g stroke="#DCFCE7" strokeOpacity="0.22" strokeWidth="1">
          <line x1="78" y1="148" x2="298" y2="310" />
          <line x1="512" y1="196" x2="300" y2="395" />
          <line x1="92" y1="538" x2="298" y2="410" />
          <line x1="490" y1="628" x2="302" y2="412" />
          <line x1="78" y1="148" x2="512" y2="196" className="animate-network-flow" />
          <line x1="92" y1="538" x2="490" y2="628" className="animate-network-flow" />
        </g>

        {/* Animated encrypted signal pulses along core node links */}
        <g stroke="#4ADE80" strokeOpacity="0.42" strokeWidth="1.25">
          <line x1="78" y1="148" x2="298" y2="310" className="animate-network-flow" />
          <line x1="512" y1="196" x2="300" y2="395" className="animate-network-flow" />
          <line x1="92" y1="538" x2="298" y2="410" className="animate-network-flow" />
          <line x1="490" y1="628" x2="302" y2="412" className="animate-network-flow" />
        </g>

        {/* Geometric rings & node anchors */}
        <circle cx="300" cy="400" r="190" stroke="#DCFCE7" strokeOpacity="0.12" strokeWidth="1" />
        <circle cx="300" cy="400" r="265" stroke="#DCFCE7" strokeOpacity="0.08" strokeWidth="1" strokeDasharray="6 8" />
        <g fill="#DCFCE7" fillOpacity="0.55">
          <circle cx="78" cy="148" r="3.5" />
          <circle cx="512" cy="196" r="3.5" />
          <circle cx="92" cy="538" r="3" />
          <circle cx="490" cy="628" r="3.5" />
        </g>
      </svg>

      {/* Soft drifting accent particles */}
      <div className="hidden lg:block">
        {FLOATING_NODES.map((node, idx) => (
          <span
            key={idx}
            style={{ top: node.top, left: node.left, animationDelay: node.delay }}
            className={`animate-particle-float absolute ${node.size} rounded-full bg-[#DCFCE7]/50 shadow-[0_0_12px_rgba(220,252,231,0.55)]`}
          />
        ))}
      </div>
    </div>
  );
};
