import React from 'react';

const CLAY_ORBS = [
  { top: '12%', left: '10%', size: 'w-14 h-14', delay: '0s' },
  { top: '20%', left: '80%', size: 'w-20 h-20', delay: '1.8s' },
  { top: '74%', left: '10%', size: 'w-16 h-16', delay: '3.2s' },
  { top: '80%', left: '78%', size: 'w-12 h-12', delay: '2.4s' },
];

export const SecurityBackground = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden bg-gradient-to-br from-[#DCF5E5] via-[#C5ECD6] to-[#ADDEC3]"
    >
      {/* Sculpted ambient light washes */}
      <div
        className="hidden md:block absolute -top-28 -left-28 w-[26rem] h-[26rem] rounded-full blur-3xl opacity-85"
        style={{ background: 'radial-gradient(circle, rgba(255,255,255,0.92) 0%, transparent 72%)' }}
      />
      <div
        className="hidden md:block absolute -bottom-32 -right-24 w-[30rem] h-[30rem] rounded-full blur-3xl opacity-60"
        style={{ background: 'radial-gradient(circle, rgba(16,120,66,0.28) 0%, transparent 72%)' }}
      />

      {/* Soft clay spheres with dual inner highlight/shadow on tablet & desktop */}
      <div className="hidden md:block">
        {CLAY_ORBS.map((orb, idx) => (
          <span
            key={idx}
            style={{
              top: orb.top,
              left: orb.left,
              animationDelay: orb.delay,
              background: 'linear-gradient(145deg, rgba(255,255,255,0.72) 0%, rgba(190,238,208,0.45) 100%)',
              boxShadow:
                '10px 14px 26px -8px rgba(17, 74, 43, 0.16), inset 4px 4px 10px rgba(255,255,255,0.88), inset -4px -5px 10px rgba(21,128,61,0.12)',
            }}
            className={`animate-float-slow absolute ${orb.size} rounded-full backdrop-blur-[2px]`}
          />
        ))}
      </div>

      {/* Subtle architectural dot matrix */}
      <svg
        className="hidden md:block absolute inset-0 w-full h-full opacity-25"
        viewBox="0 0 600 800"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <pattern id="ts-clay-dots" width="36" height="36" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.15" fill="#14532D" fillOpacity="0.24" />
          </pattern>
        </defs>
        <rect width="600" height="800" fill="url(#ts-clay-dots)" />
      </svg>
    </div>
  );
};
