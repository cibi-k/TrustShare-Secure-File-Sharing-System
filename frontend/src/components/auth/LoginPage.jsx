import React from 'react';
import { BrandPanel } from './BrandPanel';

export const LoginPage = ({ children }) => {
  return (
    <div className="min-h-screen w-full flex flex-col md:flex-row bg-white overflow-x-hidden font-['Inter',system-ui,-apple-system,sans-serif]">
      <BrandPanel />
      <main className="w-full md:w-[56%] lg:w-[52%] flex-1 flex items-center justify-center px-5 py-7 sm:px-8 sm:py-10 lg:px-14 bg-white">
        <div className="w-full max-w-[430px] animate-slide-up">{children}</div>
      </main>
    </div>
  );
};
