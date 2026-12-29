import React from 'react';

export const LoginIllustration = ({ className = '' }) => {
  return (
    <div className={`relative w-full mx-auto select-none ${className}`} aria-hidden="true">
      <svg
        viewBox="0 0 460 360"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-auto drop-shadow-[0_26px_38px_rgba(16,72,41,0.16)]"
      >
        <defs>
          <linearGradient id="clayPodGrad" x1="60" y1="60" x2="390" y2="330" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#E4F7EB" stopOpacity="0.78" />
          </linearGradient>
          <linearGradient id="clayBlazerGrad" x1="150" y1="170" x2="256" y2="286" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1E944B" />
            <stop offset="100%" stopColor="#12582E" />
          </linearGradient>
          <linearGradient id="clayShieldGrad" x1="322" y1="78" x2="374" y2="147" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#209B50" />
            <stop offset="100%" stopColor="#11532B" />
          </linearGradient>
          <linearGradient id="clayTileGrad" x1="92" y1="88" x2="178" y2="150" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#EDF9F2" />
          </linearGradient>
          <filter id="claySoftShadow" x="-15%" y="-15%" width="130%" height="140%">
            <feDropShadow dx="0" dy="10" stdDeviation="8" floodColor="#14532D" floodOpacity="0.16" />
          </filter>
        </defs>

        {/* Pillowy clay workspace oval backdrop */}
        <ellipse cx="232" cy="196" rx="188" ry="132" fill="url(#clayPodGrad)" stroke="#FFFFFF" strokeWidth="2.5" />
        <ellipse cx="236" cy="295" rx="154" ry="17" fill="#14532D" fillOpacity="0.12" />

        {/* Rounded clay plant pot & sage leaves */}
        <g>
          <path
            d="M84 290 C82 252, 92 222, 108 200"
            stroke="#14532D"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            d="M90 250 C63 242, 54 218, 70 202 C86 212, 96 232, 90 250 Z"
            fill="#1D9048"
            fillOpacity="0.45"
          />
          <path
            d="M96 226 C118 214, 134 226, 122 246 C108 248, 98 240, 96 226 Z"
            fill="#15803D"
            fillOpacity="0.34"
          />
          <rect x="68" y="278" width="36" height="20" rx="9" fill="#166534" />
          <rect x="72" y="280" width="18" height="4" rx="2" fill="#FFFFFF" fillOpacity="0.28" />
        </g>

        {/* Sculpted clay desk bar */}
        <rect x="74" y="284" width="314" height="14" rx="7" fill="#FFFFFF" stroke="#DCFCE7" strokeWidth="1.5" />

        {/* Soft Chair Cushion */}
        <rect x="136" y="168" width="68" height="96" rx="24" fill="#14532D" fillOpacity="0.14" />

        {/* Seated Collaborator with clay volume */}
        <path
          d="M150 286 L154 204 C155 182, 174 170, 198 170 C222 170, 238 184, 244 206 L256 244 L232 286 Z"
          fill="url(#clayBlazerGrad)"
        />
        <path d="M188 170 L204 208 L216 172 Z" fill="#FFFFFF" />

        <rect x="192" y="148" width="16" height="24" rx="8" fill="#E8C3A8" />
        <circle cx="202" cy="128" r="24" fill="#F2D0B7" />
        <path
          d="M177 125 C177 104, 194 94, 212 98 C227 101, 230 116, 224 128 C219 116, 206 112, 192 114 C184 116, 180 120, 177 125 Z"
          fill="#102119"
        />
        <circle cx="212" cy="128" r="2" fill="#172235" />
        <path d="M206 137 Q211 141 217 137" stroke="#9A6B52" strokeWidth="1.8" strokeLinecap="round" />

        <path
          d="M176 200 C186 226, 212 240, 244 244 L250 256 C206 256, 174 240, 162 212 Z"
          fill="#198241"
        />
        <ellipse cx="254" cy="250" rx="11" ry="6.5" fill="#F2D0B7" />

        {/* Tactile Clay Laptop */}
        <path d="M222 272 L336 272 L346 286 L216 286 Z" fill="#182C22" />
        <rect x="250" y="196" width="100" height="78" rx="16" fill="#0F2419" filter="url(#claySoftShadow)" />
        <rect x="257" y="203" width="86" height="64" rx="10" fill="#F4FBF7" />
        <rect x="266" y="213" width="40" height="6" rx="3" fill="#15803D" fillOpacity="0.88" />
        <rect x="266" y="226" width="68" height="12" rx="6" fill="#DCFCE7" />
        <rect x="272" y="230" width="32" height="4" rx="2" fill="#166534" fillOpacity="0.68" />
        <rect x="266" y="243" width="68" height="12" rx="6" fill="#DCFCE7" />
        <rect x="272" y="247" width="44" height="4" rx="2" fill="#15803D" fillOpacity="0.58" />

        {/* Floating Clay File Check Card */}
        <g className="animate-float-slow" filter="url(#claySoftShadow)">
          <rect
            x="92"
            y="88"
            width="88"
            height="64"
            rx="18"
            fill="url(#clayTileGrad)"
            stroke="#FFFFFF"
            strokeWidth="2"
          />
          <rect x="104" y="102" width="24" height="24" rx="8" fill="#DCFCE7" />
          <path d="M111 114 L115 118 L122 110" stroke="#15803D" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="135" y="106" width="34" height="5" rx="2.5" fill="#172235" fillOpacity="0.78" />
          <rect x="135" y="115" width="24" height="4" rx="2" fill="#344256" fillOpacity="0.35" />
          <rect x="104" y="134" width="64" height="6" rx="3" fill="#DCFCE7" />
          <rect x="104" y="134" width="44" height="6" rx="3" fill="#15803D" />
        </g>

        {/* Floating Clay Security Shield Medallion */}
        <g className="animate-float-gentle" filter="url(#claySoftShadow)">
          <circle cx="348" cy="108" r="40" fill="#FFFFFF" fillOpacity="0.68" stroke="#FFFFFF" strokeWidth="2" />
          <path
            d="M348 78 L322 89 V109 C322 126.5 333 141.5 348 147 C363 141.5 374 126.5 374 109 V89 L348 78 Z"
            fill="url(#clayShieldGrad)"
            stroke="#FFFFFF"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <rect x="339" y="107" width="18" height="14" rx="4" fill="#DCFCE7" />
          <path
            d="M343 107 V103.5 C343 100.7 345.2 98.5 348 98.5 C350.8 98.5 353 100.7 353 103.5 V107"
            stroke="#DCFCE7"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="348" cy="114" r="2" fill="#14532D" />
        </g>

        {/* Dotted clay link path */}
        <path
          d="M180 118 C228 84, 278 86, 308 100"
          stroke="#15803D"
          strokeOpacity="0.38"
          strokeWidth="2.2"
          strokeDasharray="5 7"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
};
