import React from 'react';

export const ProgressBar = ({
  progress = 0,
  className = '',
  showLabel = false,
  animated = false,
  variant = 'quota', // 'quota' | 'upload' | 'success' | 'error'
}) => {
  const clamped = Math.min(100, Math.max(0, progress));

  let color = 'bg-[#B9FF66]';
  let trackClass = 'bg-[#191A23]/15 border border-[#191A23]/15';
  if (variant === 'upload' || variant === 'success') {
    color = 'bg-[#B9FF66]';
    trackClass = 'bg-[#191A23] border border-[#191A23]';
  } else if (variant === 'error') {
    color = 'bg-rose-500';
    trackClass = 'bg-rose-100 border border-rose-200';
  } else {
    if (clamped > 90) color = 'bg-rose-600';
    else if (clamped > 75) color = 'bg-amber-400';
  }

  return (
    <div className={`w-full ${className}`}>
      <div
        role="progressbar"
        aria-valuenow={Math.round(clamped)}
        aria-valuemin={0}
        aria-valuemax={100}
        className={`w-full ${trackClass} rounded-full h-2.5 overflow-hidden`}
      >
        <div
          className={`relative h-full rounded-full transition-all duration-300 ease-out overflow-hidden ${color}`}
          style={{ width: `${clamped}%` }}
        >
          {animated && (
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/55 to-transparent animate-progress-sheen" />
          )}
        </div>
      </div>
      {showLabel && (
        <div className="flex justify-between items-center text-xs text-[#191A23] mt-1.5 font-semibold">
          <span>{clamped.toFixed(1)}% used</span>
          <span>100%</span>
        </div>
      )}
    </div>
  );
};

export const Badge = ({ children, variant = 'green', className = '' }) => {
  const variantStyles = {
    green: 'bg-[#B9FF66] text-[#191A23] border border-[#191A23]/20 font-semibold',
    deep: 'bg-[#191A23] text-[#B9FF66] border border-[#191A23] font-semibold',
    blue: 'bg-sky-50 text-sky-900 border border-sky-200 font-semibold',
    amber: 'bg-amber-50 text-amber-900 border border-amber-200 font-semibold',
    gray: 'bg-[#F3F3F3] text-[#191A23] border border-[#191A23]/12 font-medium',
    rose: 'bg-rose-50 text-rose-700 border border-rose-200 font-semibold',
  };

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs ${variantStyles[variant] || variantStyles.green} ${className}`}
    >
      {children}
    </span>
  );
};
