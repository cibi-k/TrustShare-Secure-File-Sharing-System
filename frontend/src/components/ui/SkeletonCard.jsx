import React from 'react';

export const SkeletonCard = ({ rows = 3, label = 'Loading data...' }) => {
  return (
    <>
      <p className="visually-hidden" role="status">
        {label}
      </p>
      <div
        className="glass-panel rounded-2xl p-6 space-y-4 skeleton"
        aria-busy="true"
        aria-hidden="true"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="skeleton-bar h-5 w-44" />
          <div className="skeleton-bar h-6 w-20 rounded-full" />
        </div>
        <div className="space-y-2.5">
          {Array.from({ length: rows }).map((_, i) => (
            <div
              key={i}
              className="skeleton-bar h-10"
              style={{ width: i === rows - 1 ? '72%' : '100%' }}
            />
          ))}
        </div>
      </div>
    </>
  );
};
