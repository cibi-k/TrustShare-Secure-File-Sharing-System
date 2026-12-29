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
      'bg-[#B9FF66] hover:bg-[#AEFA54] text-[#191A23] border-[1.5px] border-[#191A23] font-semibold shadow-[0_4px_0_#191A23,inset_0_2px_3px_rgba(255,255,255,0.65)] hover:shadow-[0_6px_0_#191A23]',
    lime:
      'bg-[#B9FF66] hover:bg-[#AEFA54] text-[#191A23] border-[1.5px] border-[#191A23] font-semibold shadow-[0_4px_0_#191A23,inset_0_2px_3px_rgba(255,255,255,0.65)] hover:shadow-[0_6px_0_#191A23]',
    smoked:
      'bg-[#191A23] hover:bg-[#272936] text-[#B9FF66] border border-[#B9FF66]/25 shadow-[0_6px_16px_-6px_rgba(25,26,35,0.5),inset_0_1px_0_rgba(255,255,255,0.12)]',
    secondary:
      'bg-white hover:bg-[#F3F3F3] text-[#191A23] border-[1.5px] border-[#191A23]/18 hover:border-[#191A23] shadow-[0_2px_0_rgba(25,26,35,0.08)]',
    subtle:
      'bg-[#F3F3F3] hover:bg-[#B9FF66] text-[#191A23] border border-[#191A23]/15 font-semibold',
    danger:
      'bg-rose-600 hover:bg-rose-700 text-white border border-rose-700 shadow-[0_3px_0_#9f1239] focus-visible:outline-rose-600',
    ghost:
      'text-[#191A23]/75 hover:bg-[#F3F3F3] hover:text-[#191A23]',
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
