import React from 'react';

const FLOATING_ACCENTS = [
  { top: '14%', left: '12%', size: 'w-2.5 h-2.5', delay: '0s' },
  { top: '24%', left: '84%', size: 'w-3 h-3', delay: '1.8s' },
  { top: '76%', left: '14%', size: 'w-2 h-2', delay: '3.2s' },
  { top: '82%', left: '80%', size: 'w-2.5 h-2.5', delay: '2.4s' },
];

export const SecurityBackground = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden bg-gradient-to-br from-[#F0FDF4] via-[#DCFCE7] to-[#BBF7D0]"
    >
      {/* Soft top-left white glow & bottom-right emerald wash */}
      <div
        className="hidden md:block absolute -top-24 -left-24 w-96 h-96 rounded-full blur-3xl opacity-80"
        style={{ background: 'radial-gradient(circle, rgba(255,255,255,0.95) 0%, transparent 70%)' }}
      />
      <div
        className="hidden md:block absolute -bottom-28 -right-24 w-[28rem] h-[28rem] rounded-full blur-3xl opacity-65"
        style={{ background: 'radial-gradient(circle, rgba(21,128,61,0.22) 0%, transparent 72%)' }}
      />

      {/* Subtle architectural dot pattern on tablet/desktop */}
      <svg
        className="hidden md:block absolute inset-0 w-full h-full opacity-35"
        viewBox="0 0 600 800"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <pattern id="ts-mint-dots" width="32" height="32" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.15" fill="#166534" fillOpacity="0.18" />
          </pattern>
        </defs>
        <rect width="600" height="800" fill="url(#ts-mint-dots)" />
        <circle cx="520" cy="120" r="140" stroke="#15803D" strokeOpacity="0.10" strokeWidth="1.25" />
        <circle cx="70" cy="690" r="170" stroke="#166534" strokeOpacity="0.08" strokeWidth="1.25" strokeDasharray="6 8" />
      </svg>

      {/* Soft drifting accent particles on desktop */}
      <div className="hidden lg:block">
        {FLOATING_ACCENTS.map((node, idx) => (
          <span
            key={idx}
            style={{ top: node.top, left: node.left, animationDelay: node.delay }}
            className={`animate-particle-float absolute ${node.size} rounded-full bg-[#15803D]/25`}
          />
        ))}
      </div>
    </div>
  );
};
