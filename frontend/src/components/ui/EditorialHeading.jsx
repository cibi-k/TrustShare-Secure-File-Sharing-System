import React from 'react';

export const EditorialHeading = ({
  kicker,
  title,
  subtitle,
  actions,
  headingId,
}) => {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#191A23]/12">
      <div className="space-y-2 min-w-0">
        {kicker && (
          <span className="inline-flex w-fit px-2.5 py-0.5 rounded-md bg-[#B9FF66] border border-[#191A23]/20 text-[11px] font-bold uppercase tracking-[0.12em] text-[#191A23]">
            {kicker}
          </span>
        )}
        <h1
          id={headingId}
          tabIndex={headingId ? -1 : undefined}
          className="font-sans text-2xl sm:text-3xl font-extrabold tracking-tight text-[#191A23] focus:outline-none"
        >
          {title}
        </h1>
        {subtitle && (
          <p className="text-sm text-[#475569] max-w-2xl leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
    </div>
  );
};
