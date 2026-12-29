import React from 'react';

export const LoginIllustration = ({ className = '' }) => {
  return (
    <div className={`relative w-full mx-auto select-none ${className}`} aria-hidden="true">
      <svg
        viewBox="0 0 460 360"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-auto drop-shadow-[0_22px_38px_rgba(22,101,52,0.12)]"
      >
        {/* Soft mint organic backdrop */}
        <ellipse cx="232" cy="196" rx="188" ry="132" fill="#FFFFFF" fillOpacity="0.62" />
        <ellipse cx="236" cy="296" rx="156" ry="18" fill="#166534" fillOpacity="0.10" />

        {/* Decorative subtle plant leaf accent (left) */}
        <g opacity="0.9">
          <path
            d="M84 292 C82 252, 92 222, 108 200"
            stroke="#166534"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M90 250 C64 242, 54 218, 70 202 C86 212, 96 232, 90 250 Z"
            fill="#15803D"
            fillOpacity="0.28"
          />
          <path
            d="M96 226 C118 214, 134 226, 122 246 C108 248, 98 240, 96 226 Z"
            fill="#166534"
            fillOpacity="0.22"
          />
          <rect x="70" y="280" width="32" height="18" rx="6" fill="#166534" fillOpacity="0.82" />
        </g>

        {/* Minimal desk surface */}
        <rect x="76" y="286" width="310" height="10" rx="5" fill="#166534" fillOpacity="0.18" />

        {/* Modern Chair Back & Armrest */}
        <rect x="136" y="168" width="66" height="96" rx="18" fill="#0F291E" fillOpacity="0.14" />

        {/* Seated Professional Collaborator */}
        {/* Torso / Forest Blazer */}
        <path
          d="M150 286 L154 204 C155 182, 174 170, 198 170 C222 170, 238 184, 244 206 L256 244 L232 286 Z"
          fill="#166534"
        />
        {/* Crisp White Inner Collar */}
        <path d="M188 170 L204 208 L216 172 Z" fill="#FFFFFF" />

        {/* Neck & Head */}
        <rect x="192" y="148" width="16" height="24" rx="8" fill="#E8C3A8" />
        <circle cx="202" cy="128" r="24" fill="#F0CDB4" />
        {/* Hair */}
        <path
          d="M177 125 C177 104, 194 94, 212 98 C227 101, 230 116, 224 128 C219 116, 206 112, 192 114 C184 116, 180 120, 177 125 Z"
          fill="#101722"
        />
        {/* Subtle Friendly Features */}
        <circle cx="212" cy="128" r="2" fill="#172235" />
        <path d="M206 137 Q211 141 217 137" stroke="#9A6B52" strokeWidth="1.8" strokeLinecap="round" />

        {/* Forward Arm & Typing Hand */}
        <path
          d="M176 200 C186 226, 212 240, 244 244 L250 256 C206 256, 174 240, 162 212 Z"
          fill="#15803D"
        />
        <ellipse cx="254" cy="250" rx="11" ry="6.5" fill="#F0CDB4" />

        {/* Laptop Base + Open Screen */}
        <path d="M224 274 L334 274 L344 286 L218 286 Z" fill="#172235" />
        <rect x="252" y="198" width="96" height="76" rx="10" fill="#101722" />
        <rect x="258" y="204" width="84" height="64" rx="6" fill="#F0FDF4" />
        {/* Clean Workspace UI Inside Laptop */}
        <rect x="266" y="213" width="40" height="6" rx="3" fill="#15803D" fillOpacity="0.85" />
        <rect x="266" y="226" width="68" height="12" rx="4" fill="#DCFCE7" />
        <rect x="271" y="230" width="32" height="4" rx="2" fill="#166534" fillOpacity="0.65" />
        <rect x="266" y="243" width="68" height="12" rx="4" fill="#DCFCE7" />
        <rect x="271" y="247" width="44" height="4" rx="2" fill="#15803D" fillOpacity="0.55" />

        {/* Floating Shared File Card (subtle motion) */}
        <g className="animate-float-slow">
          <rect
            x="92"
            y="88"
            width="86"
            height="62"
            rx="12"
            fill="#FFFFFF"
            stroke="#15803D"
            strokeOpacity="0.22"
            strokeWidth="1.5"
          />
          <rect x="104" y="102" width="22" height="22" rx="6" fill="#DCFCE7" />
          <path d="M110 113 L114 117 L121 109" stroke="#15803D" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="133" y="105" width="34" height="5" rx="2.5" fill="#172235" fillOpacity="0.75" />
          <rect x="133" y="114" width="24" height="4" rx="2" fill="#344256" fillOpacity="0.35" />
          <rect x="104" y="132" width="62" height="6" rx="3" fill="#DCFCE7" />
          <rect x="104" y="132" width="42" height="6" rx="3" fill="#15803D" />
        </g>

        {/* Subtle Floating Security Shield + Verified Check (top right) */}
        <g className="animate-float-gentle">
          <circle cx="348" cy="108" r="38" fill="#15803D" fillOpacity="0.10" />
          <path
            d="M348 78 L322 89 V109 C322 126.5 333 141.5 348 147 C363 141.5 374 126.5 374 109 V89 L348 78 Z"
            fill="#166534"
            stroke="#FFFFFF"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <rect x="339" y="107" width="18" height="14" rx="3" fill="#DCFCE7" />
          <path
            d="M343 107 V103.5 C343 100.7 345.2 98.5 348 98.5 C350.8 98.5 353 100.7 353 103.5 V107"
            stroke="#DCFCE7"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="348" cy="114" r="2" fill="#166534" />
        </g>

        {/* Subtle connecting dotted arc */}
        <path
          d="M178 118 C228 84, 278 86, 310 100"
          stroke="#15803D"
          strokeOpacity="0.35"
          strokeWidth="2"
          strokeDasharray="5 6"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
};
