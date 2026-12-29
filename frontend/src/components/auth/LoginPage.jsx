import React from 'react';
import { BrandPanel } from './BrandPanel';

export const LoginPage = ({ children }) => {
  return (
    <div
      className="relative min-h-screen w-full flex items-center justify-center p-0 sm:p-6 lg:p-10 overflow-x-hidden font-['Inter',system-ui,-apple-system,sans-serif]"
      style={{
        background:
          'radial-gradient(50rem 38rem at 14% 16%, rgba(185, 255, 102, 0.16), transparent 58%), radial-gradient(46rem 36rem at 88% 85%, rgba(185, 255, 102, 0.10), transparent 62%), #191A23',
      }}
    >
      {/* Ambient floating stage clay orbs behind the emerging card */}
      <div
        aria-hidden="true"
        className="hidden sm:block pointer-events-none fixed -bottom-16 -right-12 w-56 h-56 rounded-full animate-sphere-float"
        style={{
          background:
            'radial-gradient(circle at 30% 30%, #E4FFB3 0%, #B9FF66 54%, #8ED438 100%)',
          boxShadow:
            '0 28px 60px -12px rgba(0,0,0,0.55), inset 6px 8px 18px rgba(255,255,255,0.55), inset -8px -10px 22px rgba(25,26,35,0.22)',
          opacity: 0.78,
        }}
      />
      <div
        aria-hidden="true"
        className="hidden lg:block pointer-events-none fixed top-10 left-12 w-24 h-24 rounded-full animate-float-gentle"
        style={{
          background:
            'radial-gradient(circle at 32% 28%, #34374A 0%, #1E202B 58%, #111218 100%)',
          boxShadow:
            '0 18px 36px -10px rgba(0,0,0,0.55), inset 4px 5px 10px rgba(185,255,102,0.22)',
          opacity: 0.9,
        }}
      />

      {/* Centered Emerging Sculpted Card */}
      <div className="relative z-10 w-full max-w-[980px] min-h-screen sm:min-h-[640px] flex flex-col md:flex-row bg-white sm:rounded-[32px] overflow-hidden sm:shadow-[0_38px_90px_-20px_rgba(0,0,0,0.68),0_0_0_1px_rgba(255,255,255,0.14)] animate-slide-up">
        <BrandPanel />

        {/* Right Crisp Off-White Clay Form Surface */}
        <main className="relative w-full md:w-[54%] lg:w-[52%] flex-1 flex items-center justify-center px-5 py-7 sm:px-8 sm:py-9 lg:px-12 bg-gradient-to-br from-[#FFFFFF] via-[#F7F7F7] to-[#F3F3F3]">
          {/* Subtle emerging bottom-right corner Neo-Lime clay sphere on the card itself */}
          <div
            aria-hidden="true"
            className="hidden md:block pointer-events-none absolute -bottom-10 -right-10 w-28 h-28 rounded-full"
            style={{
              background:
                'radial-gradient(circle at 30% 30%, #E6FFB8 0%, #B9FF66 56%, #94DE3E 100%)',
              boxShadow:
                'inset 4px 6px 12px rgba(255,255,255,0.58), 0 12px 24px -8px rgba(25,26,35,0.22)',
              opacity: 0.92,
            }}
          />
          <div className="relative z-10 w-full max-w-[404px]">{children}</div>
        </main>
      </div>
    </div>
  );
};
