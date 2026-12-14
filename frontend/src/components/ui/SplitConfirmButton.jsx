import React, { useState } from 'react';
import { Check, X } from 'lucide-react';

/**
 * Non-blocking Split-Confirm control for destructive actions.
 * Keeps Cancel pinned cleanly without moving controls unexpectedly under the pointer.
 */
export const SplitConfirmButton = ({
  onConfirm,
  label = 'Delete',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  icon: Icon,
  busy = false,
  className = '',
  compact = false,
}) => {
  const [armed, setArmed] = useState(false);

  if (!armed) {
    return (
      <button
        type="button"
        onClick={() => setArmed(true)}
        disabled={busy}
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50/70 hover:bg-rose-100/80 text-rose-700 font-medium transition-colors ${
          compact ? 'px-2 py-1.5 text-xs' : 'px-3 py-1.5 text-xs'
        } ${className}`}
      >
        {Icon && <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
        <span>{label}</span>
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label={`Confirm ${label}`}
      className={`inline-flex items-center rounded-lg border border-rose-300 bg-white overflow-hidden shadow-sm ${className}`}
    >
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          await onConfirm?.();
          setArmed(false);
        }}
        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors disabled:opacity-50"
      >
        <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>{confirmLabel}</span>
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => setArmed(false)}
        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white hover:bg-[#F7F8FA] text-[#344256] text-xs font-medium border-l border-rose-200 transition-colors"
      >
        <X className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>{cancelLabel}</span>
      </button>
    </div>
  );
};
