import React from 'react';
import { BrandPanel } from './BrandPanel';

export const LoginPage = ({ children }) => {
  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-white overflow-x-hidden">
      <BrandPanel />
      <main className="w-full lg:w-[55%] flex-1 flex items-center justify-center px-5 py-8 sm:px-10 lg:px-14 bg-white">
        <div className="w-full max-w-[430px] animate-slide-up">{children}</div>
      </main>
    </div>
  );
};
