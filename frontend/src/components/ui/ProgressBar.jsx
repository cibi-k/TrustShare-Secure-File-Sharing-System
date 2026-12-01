import React from 'react';

export const ProgressBar = ({ progress = 0, className = '', showLabel = false, animated = false }) => {
  const clamped = Math.min(100, Math.max(0, progress));

  // Color calculation based on usage
  let color = 'bg-[#15803D]';
  if (clamped > 90) color = 'bg-rose-500';
  else if (clamped > 75) color = 'bg-amber-500';

  return (
    <div className={`w-full ${className}`}>
      <div className="w-full bg-[#DCFCE7]/60 rounded-full h-2 overflow-hidden">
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
        <div className="flex justify-between items-center text-xs text-slate-500 mt-1.5 font-medium">
          <span>{clamped.toFixed(1)}% used</span>
          <span>100%</span>
        </div>
      )}
    </div>
  );
};

export const Badge = ({ children, variant = 'green', className = '' }) => {
  const variantStyles = {
    green: 'bg-[#DCFCE7] text-[#166534] border border-[#15803D]/20',
    blue: 'bg-sky-50 text-sky-700 border border-sky-200/80',
    amber: 'bg-amber-50 text-amber-700 border border-amber-200/80',
    gray: 'bg-slate-100 text-slate-700 border border-slate-200/80',
    rose: 'bg-rose-50 text-rose-700 border border-rose-200/80',
  };

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${variantStyles[variant]} ${className}`}>
      {children}
    </span>
  );
};
