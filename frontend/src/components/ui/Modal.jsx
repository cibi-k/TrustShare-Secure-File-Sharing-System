import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

const MAX_WIDTH_PX = {
  'max-w-xs': '320px',
  'max-w-sm': '384px',
  'max-w-md': '448px',
  'max-w-lg': '512px',
  'max-w-xl': '576px',
  'max-w-2xl': '672px',
  'max-w-[420px]': '420px',
  'max-w-[440px]': '440px',
};

export const Modal = ({
  isOpen,
  onClose,
  title,
  children,
  maxWidth = 'max-w-lg',
  hideHeader = false,
  cardClassName = '',
  bodyClassName = 'p-6 max-h-[calc(100dvh-9rem)] overflow-y-auto',
}) => {
  const dialogRef = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    } else if (!isOpen && dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [isOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      if (isOpen) onClose?.();
    };

    const handleCancel = (e) => {
      e.preventDefault();
      onClose?.();
    };

    let pressedOutside = false;
    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onPointerDown = (e) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e) => {
      if (pressedOutside && isOutside(e)) {
        pressedOutside = false;
        onClose?.();
      }
    };

    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('cancel', handleCancel);
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const resolvedMax = MAX_WIDTH_PX[maxWidth] || '512px';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: 'any' })}
      style={{
        width: `min(${resolvedMax}, calc(100vw - 2rem))`,
        maxWidth: resolvedMax,
        margin: 'auto',
      }}
      className="rounded-3xl overflow-visible bg-transparent p-0 border-0 animate-modal-in"
    >
      <div
        className={`w-full rounded-3xl overflow-hidden text-left shadow-[0_32px_70px_-18px_rgba(25,26,35,0.45)] ${
          cardClassName || 'clay-card border border-[#191A23]/15 bg-white'
        }`}
      >
        {!hideHeader && (
          <div className="flex items-center justify-between border-b border-[#191A23]/10 px-6 py-4 bg-[#F3F3F3]/60">
            <h1 id={titleId} className="font-serif text-lg font-semibold text-[#191A23] tracking-tight">
              {title}
            </h1>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="rounded-xl p-1.5 text-[#191A23]/65 hover:bg-[#B9FF66] hover:text-[#191A23] transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        <div className={bodyClassName}>{children}</div>
      </div>
    </dialog>
  );
};
