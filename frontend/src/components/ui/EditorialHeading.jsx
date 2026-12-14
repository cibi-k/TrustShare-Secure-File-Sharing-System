import React from 'react';

export const EditorialHeading = ({
  kicker,
  title,
  subtitle,
  actions,
  headingId,
}) => {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#166534]/12">
      <div className="space-y-1.5 min-w-0">
        {kicker && (
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#15803D]">
            {kicker}
          </p>
        )}
        <h1
          id={headingId}
          tabIndex={headingId ? -1 : undefined}
          className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-[#101722] focus:outline-none"
        >
          {title}
        </h1>
        {subtitle && (
          <p className="text-sm text-[#344256] max-w-2xl leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
    </div>
  );
};
