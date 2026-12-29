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
      'bg-gradient-to-b from-[#1E944B] via-[#15803D] to-[#136132] hover:from-[#22A354] hover:to-[#156C38] text-white border border-white/20 shadow-[0_10px_20px_-8px_rgba(22,101,52,0.52),0_3px_0_rgba(12,56,30,0.35),inset_0_2px_3px_rgba(255,255,255,0.32)]',
    lime:
      'bg-gradient-to-b from-[#CEFF8E] via-[#B9FF66] to-[#A3F046] hover:brightness-105 text-[#191A23] border-[1.5px] border-[#191A23] font-semibold shadow-[0_4px_0_#191A23,inset_0_2px_4px_rgba(255,255,255,0.65)]',
    smoked:
      'bg-gradient-to-b from-[#232531] to-[#191A23] hover:from-[#2B2E3C] hover:to-[#191A23] text-[#B9FF66] border border-[#B9FF66]/25 shadow-[0_10px_22px_-8px_rgba(25,26,35,0.55),0_3px_0_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.14)]',
    secondary:
      'bg-gradient-to-b from-white to-[#F2F6F1] hover:from-white hover:to-[#E8F8DE] text-[#191A23] border-[1.5px] border-[#191A23]/15 hover:border-[#191A23]/35 shadow-[0_6px_14px_-8px_rgba(25,26,35,0.16),inset_0_2px_4px_rgba(255,255,255,0.95)]',
    subtle:
      'bg-[#E4FFBE] hover:bg-[#CEFF8E] text-[#191A23] border border-[#191A23]/15 font-semibold shadow-[inset_0_2px_4px_rgba(255,255,255,0.75)]',
    danger:
      'bg-gradient-to-b from-rose-500 to-rose-600 hover:from-rose-600 hover:to-rose-700 text-white shadow-[0_8px_18px_-6px_rgba(225,29,72,0.45),inset_0_1px_0_rgba(255,255,255,0.28)] focus-visible:outline-rose-600',
    ghost:
      'text-[#344256] hover:bg-[#B9FF66]/25 hover:text-[#191A23]',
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
