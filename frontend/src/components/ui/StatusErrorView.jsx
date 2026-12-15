import React from 'react';
import { ShieldAlert, FileQuestion, ArrowLeft } from 'lucide-react';
import { Button } from './Button';

export const AccessDeniedView = ({ requiredRole = 'Administrator', onReturn }) => (
  <div className="glass-panel rounded-3xl p-10 sm:p-14 text-center max-w-xl mx-auto my-8 animate-fade-in">
    <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto mb-5">
      <ShieldAlert className="w-7 h-7" aria-hidden="true" />
    </div>
    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-rose-600">
      HTTP 403 · Access Denied
    </p>
    <h1
      id="workspace-view-heading"
      tabIndex={-1}
      className="font-serif text-3xl font-semibold text-[#101722] mt-2 focus:outline-none"
    >
      Insufficient Governance Privileges
    </h1>
    <p className="text-sm text-[#344256] mt-3 leading-relaxed">
      This route is protected by TrustShare Role-Based Access Control and requires the{' '}
      <span className="font-semibold text-[#101722]">{requiredRole}</span> role.
    </p>
    <div className="mt-6 flex justify-center">
      <Button variant="primary" size="md" icon={ArrowLeft} onClick={onReturn}>
        Return to Workspace Overview
      </Button>
    </div>
  </div>
);

export const NotFoundView = ({ path = '', authenticated = false, onReturn }) => (
  <div className="glass-panel rounded-3xl p-10 sm:p-14 text-center max-w-xl mx-auto my-8 animate-fade-in">
    <div className="w-14 h-14 rounded-2xl bg-[#DCFCE7] border border-[#15803D]/25 text-[#166534] flex items-center justify-center mx-auto mb-5">
      <FileQuestion className="w-7 h-7" aria-hidden="true" />
    </div>
    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#15803D]">
      HTTP 404 · Route Not Found
    </p>
    <h1
      id="workspace-view-heading"
      tabIndex={-1}
      className="font-serif text-3xl font-semibold text-[#101722] mt-2 focus:outline-none"
    >
      Page Could Not Be Found
    </h1>
    <p className="text-sm text-[#344256] mt-3 leading-relaxed">
      {path ? (
        <>
          No TrustShare view exists at <code className="px-1.5 py-0.5 rounded bg-slate-100 text-xs font-mono">{path}</code>.
        </>
      ) : (
        'The requested TrustShare page does not exist or has moved.'
      )}
    </p>
    <div className="mt-6 flex justify-center">
      <Button variant="primary" size="md" icon={ArrowLeft} onClick={onReturn}>
        {authenticated ? 'Back to Workspace' : 'Back to Home'}
      </Button>
    </div>
  </div>
);
