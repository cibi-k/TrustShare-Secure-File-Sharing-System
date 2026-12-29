import React from 'react';
import { BrandPanel } from './BrandPanel';

export const LoginPage = ({ children }) => {
  return (
    <div className="min-h-screen w-full flex flex-col md:flex-row bg-gradient-to-br from-[#F4FAF6] via-[#EEF7F2] to-[#E6F4EC] overflow-x-hidden font-['Inter',system-ui,-apple-system,sans-serif]">
      <BrandPanel />
      <main className="w-full md:w-[61%] lg:w-[52%] flex-1 flex items-center justify-center px-4 py-6 sm:px-6 sm:py-8 lg:px-14">
        <div className="w-full max-w-[456px] clay-panel rounded-[28px] p-5 md:p-6 lg:p-8 animate-slide-up">
          {children}
        </div>
      </main>
    </div>
  );
};
