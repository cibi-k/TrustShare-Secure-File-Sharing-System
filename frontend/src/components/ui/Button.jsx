import React, { useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';

export const Button = ({
  children,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  disabled = false,
  magnetic = false,
  className = '',
  icon: Icon,
  type = 'button',
  ...props
}) => {
  const btnRef = useRef(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const canMagnetize =
    (magnetic || variant === 'primary' || variant === 'smoked') &&
    !disabled &&
    !isLoading &&
    typeof window !== 'undefined' &&
    !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches &&
    window.matchMedia?.('(pointer: fine)')?.matches;

  const handleMouseMove = (e) => {
    if (!canMagnetize || !btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const dx = ((e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2)) * 3.5;
    const dy = ((e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2)) * 2.5;
    setOffset({ x: Math.max(-4, Math.min(4, dx)), y: Math.max(-3, Math.min(3, dy)) });
  };

  const handleMouseLeave = () => {
    if (offset.x !== 0 || offset.y !== 0) {
      setOffset({ x: 0, y: 0 });
    }
  };

  const baseStyles =
    'group relative inline-flex items-center justify-center font-medium transition-all duration-200 ease-out rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100 select-none';

  const sizeStyles = {
    sm: 'text-xs px-3.5 py-2 gap-1.5 min-h-[36px]',
    md: 'text-sm px-4 py-2.5 gap-2 min-h-[42px]',
    lg: 'text-sm px-5 py-3 gap-2 min-h-[46px]',
  };

  const variantStyles = {
    primary:
      'bg-[#15803D] hover:bg-[#166534] text-white shadow-[0_6px_18px_-6px_rgba(21,128,61,0.55),inset_0_1px_0_rgba(255,255,255,0.22)] hover:shadow-[0_10px_24px_-6px_rgba(22,101,52,0.55)]',
    smoked:
      'bg-[#0B2418] hover:bg-[#166534] text-[#DCFCE7] border border-[#DCFCE7]/20 shadow-[0_8px_22px_-8px_rgba(11,36,24,0.65),inset_0_1px_0_rgba(220,252,231,0.20)]',
    secondary:
      'bg-white/85 backdrop-blur-sm hover:bg-[#DCFCE7]/50 text-[#101722] hover:text-[#166534] border border-[#E5E7EB] hover:border-[#15803D]/35 shadow-sm',
    subtle:
      'bg-[#DCFCE7] hover:bg-emerald-200/80 text-[#166534] border border-[#15803D]/15 font-semibold',
    danger:
      'bg-rose-600 hover:bg-rose-700 text-white shadow-sm focus-visible:outline-rose-600',
    ghost:
      'text-[#344256] hover:bg-[#DCFCE7]/45 hover:text-[#166534]',
  };

  return (
    <button
      ref={btnRef}
      type={type}
      disabled={disabled || isLoading}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={
        canMagnetize && (offset.x !== 0 || offset.y !== 0)
          ? { transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` }
          : undefined
      }
      className={`${baseStyles} ${sizeStyles[size] || sizeStyles.md} ${variantStyles[variant] || variantStyles.primary} ${className}`}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
      ) : Icon ? (
        <Icon className="w-4 h-4 shrink-0 transition-transform duration-200 group-hover:scale-105" aria-hidden="true" />
      ) : null}
      {children}
    </button>
  );
};
