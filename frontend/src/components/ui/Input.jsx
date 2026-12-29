import React, { forwardRef, useId } from 'react';

export const Input = forwardRef(({
  label,
  error,
  helperText,
  icon: Icon,
  className = '',
  id,
  required,
  ...props
}, ref) => {
  const generatedId = useId();
  const inputId = id || props.name || generatedId;
  const descId = error ? `${inputId}-error` : helperText ? `${inputId}-help` : undefined;

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-xs font-semibold text-[#172235] mb-1.5 tracking-tight"
        >
          {label}
          {required && (
            <span className="text-[#191A23] ml-0.5" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      <div className="relative rounded-xl">
        {Icon && (
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#344256]/70 z-10">
            <Icon className="w-4 h-4" aria-hidden="true" />
          </div>
        )}
        <input
          ref={ref}
          id={inputId}
          required={required}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={descId}
          className={`block w-full min-h-[44px] rounded-xl border text-base sm:text-sm text-[#101722] placeholder:text-[#344256]/55 transition-all duration-200 focus:outline-none
            ${Icon ? 'pl-10' : 'pl-3.5'} pr-3.5 py-2.5
            ${
              error
                ? 'border-rose-400 focus:border-rose-600 focus:ring-4 focus:ring-rose-500/15 bg-rose-50/40'
                : 'border-[#E5E7EB] hover:border-[#191A23]/40 focus:border-[#191A23] focus:ring-4 focus:ring-[#B9FF66]/45 bg-white'
            }
            ${className}`}
          {...props}
        />
      </div>
      {error && (
        <p id={`${inputId}-error`} role="alert" className="mt-1.5 text-xs text-rose-700 font-medium">
          {error}
        </p>
      )}
      {helperText && !error && (
        <p id={`${inputId}-help`} className="mt-1.5 text-xs text-[#344256]/80">
          {helperText}
        </p>
      )}
    </div>
  );
});

Input.displayName = 'Input';
