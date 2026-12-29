import React from 'react';

export const SecurityBackground = () => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
      style={{
        background:
          'radial-gradient(36rem 34rem at 15% 20%, #1E462D 0%, #122119 58%, #0E1511 100%)',
      }}
    >
      {/* Oversized curved emerging sphere backdrop */}
      <div
        className="hidden md:block absolute -top-28 -left-24 w-[135%] h-[120%] rounded-full"
        style={{
          background:
            'radial-gradient(circle at 38% 36%, #245C36 0%, #163322 54%, #101A14 100%)',
          boxShadow: 'inset -18px -18px 46px rgba(0,0,0,0.45)',
        }}
      />

      {/* Primary emerging 3D lime-jade sphere overlapping the edge */}
      <div
        className="hidden md:block absolute -bottom-12 right-4 lg:right-8 w-36 h-36 lg:w-44 lg:h-44 rounded-full animate-sphere-float"
        style={{
          background:
            'radial-gradient(circle at 32% 28%, #D9FFA3 0%, #86E33D 38%, #15803D 78%, #0D331B 100%)',
          boxShadow:
            '0 28px 50px -12px rgba(0,0,0,0.58), inset 8px 10px 22px rgba(255,255,255,0.42), inset -8px -10px 24px rgba(10,36,20,0.55)',
        }}
      />

      {/* Secondary emerging 3D obsidian-emerald sphere at bottom left */}
      <div
        className="hidden md:block absolute -bottom-16 -left-14 w-44 h-44 rounded-full animate-float-slow"
        style={{
          background:
            'radial-gradient(circle at 30% 25%, #2D6A44 0%, #152E20 55%, #0A140F 100%)',
          boxShadow:
            '0 22px 44px -10px rgba(0,0,0,0.65), inset 6px 8px 18px rgba(185,255,102,0.18)',
        }}
      />

      {/* Small floating lime bead */}
      <div
        className="hidden md:block absolute top-16 right-8 w-10 h-10 rounded-full animate-float-gentle"
        style={{
          background:
            'radial-gradient(circle at 30% 30%, #EEFFCF 0%, #B9FF66 55%, #2E7D32 100%)',
          boxShadow:
            '0 14px 26px -8px rgba(0,0,0,0.45), inset 3px 3px 8px rgba(255,255,255,0.6)',
        }}
      />

      {/* Subtle architectural dot grid overlay */}
      <svg
        className="hidden md:block absolute inset-0 w-full h-full opacity-20"
        viewBox="0 0 600 800"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <pattern id="ts-emerging-dots" width="34" height="34" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.2" fill="#B9FF66" fillOpacity="0.45" />
          </pattern>
        </defs>
        <rect width="600" height="800" fill="url(#ts-emerging-dots)" />
      </svg>
    </div>
  );
};
