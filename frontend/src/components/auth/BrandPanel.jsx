import React from 'react';
import { Link2, FolderOpen, ShieldCheck } from 'lucide-react';
import { SecurityBackground } from './SecurityBackground';

const HIGHLIGHTS = [
  { label: 'Private links', icon: Link2 },
  { label: 'Shared folders', icon: FolderOpen },
  { label: 'Always in control', icon: ShieldCheck },
];

export const BrandPanel = () => {
  return (
    <aside
      aria-label="TrustShare workspace branding"
      className="relative w-full md:w-[46%] lg:w-[48%] flex flex-col justify-between px-6 py-5 sm:px-8 sm:py-8 lg:px-11 lg:py-11 text-white overflow-hidden select-none"
    >
      <SecurityBackground />

      {/* Top Brand Mark */}
      <div className="relative z-10 flex items-center justify-between md:justify-start gap-3 animate-fade-in">
        <div className="flex items-center gap-3">
          <div
            className="w-10 h-10 lg:w-11 lg:h-11 rounded-2xl flex items-center justify-center shrink-0"
            style={{
              background: 'linear-gradient(145deg, #E2FFA8 0%, #B9FF66 60%, #92DB3C 100%)',
              boxShadow:
                '0 10px 22px -6px rgba(185,255,102,0.42), inset 0 2px 4px rgba(255,255,255,0.72)',
            }}
          >
            <svg
              className="w-5 h-5 text-[#191A23]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <rect x="9" y="10" width="6" height="5" rx="1" />
              <path d="M10.5 10V8.8a1.5 1.5 0 0 1 3 0V10" />
            </svg>
          </div>
          <div>
            <span className="font-['Space_Grotesk','Plus_Jakarta_Sans',sans-serif] text-xl lg:text-[23px] font-bold tracking-[-0.03em] text-white block leading-none">
              Trust<span className="text-[#B9FF66]">Share</span>
            </span>
            <span className="md:hidden text-[11px] font-medium text-[#B9FF66]/90 block mt-0.5 tracking-wide">
              Share files. Stay in control.
            </span>
          </div>
        </div>
      </div>

      {/* Main First-Impression Hero Block (Tablet & Desktop) */}
      <div className="relative z-10 hidden md:flex flex-col justify-center my-auto py-8 animate-shield-enter">
        <span className="inline-flex w-fit items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/[0.08] border border-[#B9FF66]/35 text-[10.5px] font-['Space_Grotesk',sans-serif] font-semibold uppercase tracking-[0.18em] text-[#B9FF66] mb-6 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#B9FF66] animate-pulse shadow-[0_0_8px_#B9FF66]" />
          Simple &amp; Private
        </span>

        <h2 className="font-['Space_Grotesk','Plus_Jakarta_Sans',sans-serif] text-[36px] lg:text-[46px] font-bold tracking-[-0.035em] text-white leading-[1.06]">
          Share files.
          <span className="block mt-1 text-[#B9FF66]">Stay in control.</span>
        </h2>

        <p className="mt-5 font-['Plus_Jakarta_Sans','Inter',sans-serif] text-[14.5px] lg:text-[15.5px] text-[#F3F3F3]/80 max-w-[330px] leading-[1.6] font-normal">
          Keep your important documents safe and share them easily — only the people you choose can open them.
        </p>

        {/* Clean Everyday Benefit Pills with Icons */}
        <div className="mt-7 flex flex-wrap gap-2.5">
          {HIGHLIGHTS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <span
                key={item.label}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/[0.07] hover:bg-white/[0.12] border border-white/15 text-[12px] font-['Plus_Jakarta_Sans','Inter',sans-serif] font-medium text-white/95 backdrop-blur-md transition-colors animate-slide-up"
                style={{ animationDelay: `${100 + idx * 70}ms` }}
              >
                <Icon className="w-3.5 h-3.5 text-[#B9FF66] shrink-0" strokeWidth={2.2} aria-hidden="true" />
                {item.label}
              </span>
            );
          })}
        </div>
      </div>

      {/* Footer Trust Tags */}
      <div className="relative z-10 hidden md:flex items-center justify-between gap-2 text-[10.5px] font-['Space_Grotesk',sans-serif] font-semibold uppercase tracking-[0.12em]">
        <span className="px-3 py-1.5 rounded-full bg-[#111218]/75 text-[#F3F3F3]/80 border border-white/10 backdrop-blur-sm">
          Made for everyone
        </span>
        <span className="px-3 py-1.5 rounded-full bg-[#111218]/85 text-[#B9FF66] border border-[#B9FF66]/30 backdrop-blur-sm">
          Private &amp; Reliable
        </span>
      </div>
    </aside>
  );
};
