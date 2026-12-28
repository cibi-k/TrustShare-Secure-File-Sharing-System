import React from 'react';

export const ProgressBar = ({
  progress = 0,
  className = '',
  showLabel = false,
  animated = false,
  variant = 'quota', // 'quota' | 'upload' | 'success' | 'error'
}) => {
  const clamped = Math.min(100, Math.max(0, progress));

  let color = 'bg-gradient-to-r from-[#166534] to-[#15803D]';
  let trackClass = 'bg-[#DCFCE7]/80 border border-[#15803D]/15';
  if (variant === 'upload' || variant === 'success') {
    color = 'bg-gradient-to-r from-[#166534] via-[#15803D] to-[#22C55E]';
  } else if (variant === 'error') {
    color = 'bg-rose-500';
    trackClass = 'bg-rose-100 border border-rose-200';
  } else {
    if (clamped > 90) color = 'bg-rose-600';
    else if (clamped > 75) color = 'bg-amber-500';
  }

  return (
    <div className={`w-full ${className}`}>
      <div
        role="progressbar"
        aria-valuenow={Math.round(clamped)}
        aria-valuemin={0}
        aria-valuemax={100}
        className={`w-full ${trackClass} rounded-full h-2 overflow-hidden`}
      >
        <div
          className={`relative h-full rounded-full transition-all duration-300 ease-out overflow-hidden ${color}`}
          style={{ width: `${clamped}%` }}
        >
          {animated && (
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/35 to-transparent animate-progress-sheen" />
          )}
        </div>
      </div>
      {showLabel && (
        <div className="flex justify-between items-center text-xs text-[#344256] mt-1.5 font-medium">
          <span>{clamped.toFixed(1)}% used</span>
          <span>100%</span>
        </div>
      )}
    </div>
  );
};

export const Badge = ({ children, variant = 'green', className = '' }) => {
  const variantStyles = {
    green: 'bg-[#DCFCE7] text-[#166534] border border-[#15803D]/25',
    deep: 'bg-[#0B2418] text-[#DCFCE7] border border-[#DCFCE7]/20',
    blue: 'bg-sky-50 text-sky-800 border border-sky-200/80',
    amber: 'bg-amber-50 text-amber-800 border border-amber-200/80',
    gray: 'bg-[#F7F8FA] text-[#344256] border border-[#E5E7EB]',
    rose: 'bg-rose-50 text-rose-700 border border-rose-200/80',
  };

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${variantStyles[variant] || variantStyles.green} ${className}`}
    >
      {children}
    </span>
  );
};
