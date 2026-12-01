import React from 'react';
import { Loader2 } from 'lucide-react';

export const Button = ({
  children,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  disabled = false,
  className = '',
  icon: Icon,
  ...props
}) => {
  const baseStyles =
    'group inline-flex items-center justify-center font-medium transition-all duration-200 ease-out rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100';

  const sizeStyles = {
    sm: 'text-xs px-3.5 py-2 gap-1.5',
    md: 'text-sm px-4 py-2.5 gap-2',
    lg: 'text-sm px-5 py-3 gap-2',
  };

  const variantStyles = {
    primary:
      'bg-[#15803D] hover:bg-[#166534] text-white focus-visible:ring-[#15803D] shadow-sm hover:shadow',
    secondary:
      'bg-white hover:bg-[#F0FDF4] text-slate-700 hover:text-[#166534] border border-slate-200 hover:border-[#15803D]/40 focus-visible:ring-[#15803D]/50',
    subtle:
      'bg-[#DCFCE7] hover:bg-emerald-200/80 text-[#166534] focus-visible:ring-[#15803D] font-semibold',
    danger:
      'bg-rose-600 hover:bg-rose-700 text-white focus-visible:ring-rose-500 shadow-sm',
    ghost:
      'text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-slate-300',
  };

  return (
    <button
      disabled={disabled || isLoading}
      className={`${baseStyles} ${sizeStyles[size]} ${variantStyles[variant]} ${className}`}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="w-4 h-4 animate-spin" />
      ) : Icon ? (
        <Icon className="w-4 h-4 transition-transform duration-200 group-hover:scale-105" />
      ) : null}
      {children}
    </button>
  );
};
