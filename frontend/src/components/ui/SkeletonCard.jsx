import React from 'react';

export const SkeletonCard = ({ rows = 3, label = 'Fetching data...' }) => {
  return (
    <div
      className="glass-panel rounded-3xl p-6 space-y-4 animate-fade-in"
      role="status"
      aria-busy="true"
      aria-live="polite"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="relative w-9 h-9 flex items-center justify-center">
            <span className="animate-radar-ping absolute inset-0 rounded-full bg-[#B9FF66]/65" />
            <span className="animate-orbit-sync w-9 h-9 rounded-full border-2 border-[#191A23]/15 border-t-[#191A23] border-r-[#65A30D] block" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#B9FF66] border border-[#191A23] absolute" />
          </div>
          <div>
            <p className="text-xs font-bold text-[#191A23] tracking-tight">{label}</p>
            <div className="skeleton-bar h-2.5 w-28 mt-1.5 rounded-full" />
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-[#E9FFCC] border border-[#191A23]/12 text-[10px] font-bold uppercase tracking-wider text-[#191A23] animate-pulse">
          Syncing
        </span>
      </div>
      <div className="space-y-2.5 pt-1" aria-hidden="true">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="skeleton-bar h-11 rounded-2xl"
            style={{
              width: i === rows - 1 ? '76%' : '100%',
              animationDelay: `${i * 120}ms`,
            }}
          />
        ))}
      </div>
    </div>
  );
};
