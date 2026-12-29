import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { MICRO_ICON_CATALOG } from './MicroIcons';

const STATES = ['idle', 'active', 'success'];

export const MicroIconsShowcase = () => {
  const [iconStates, setIconStates] = useState({});
  const [copiedId, setCopiedId] = useState('');

  const cycleState = (id) => {
    setIconStates((prev) => {
      const curr = prev[id] || 'idle';
      const next = STATES[(STATES.indexOf(curr) + 1) % STATES.length];
      return { ...prev, [id]: next };
    });
  };

  const handleCopy = async (e, id, snippet) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(snippet);
      setCopiedId(id);
      setTimeout(() => setCopiedId(''), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#191A23]/12">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#191A23]/70">
            UI System · Zero Dependencies
          </p>
          <h1
            id="workspace-view-heading"
            tabIndex={-1}
            className="font-['Space_Grotesk',sans-serif] text-2xl sm:text-3xl font-bold tracking-tight text-[#191A23] mt-0.5 focus:outline-none"
          >
            Animated Micro-Interaction Icons
          </h1>
          <p className="text-sm text-[#191A23]/65 mt-1">
            24×24 inline SVGs · 1.75px stroke · Click any card to cycle{' '}
            <strong className="text-[#191A23]">Idle → Active → Success</strong>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {MICRO_ICON_CATALOG.map((item) => {
          const Icon = item.component;
          const currState = iconStates[item.id] || 'active';
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => cycleState(item.id)}
              className="group text-left bg-white rounded-3xl p-5 border border-slate-200/80 shadow-[0_8px_24px_-12px_rgba(17,24,39,0.12)] hover:shadow-[0_14px_30px_-12px_rgba(17,24,39,0.18)] hover:-translate-y-0.5 transition-all duration-200 flex flex-col gap-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="w-14 h-14 rounded-2xl bg-[#F3F4F6] text-[#111827] flex items-center justify-center border border-slate-200/70 group-hover:scale-105 transition-transform">
                  <Icon size={30} state={currState} />
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                    currState === 'success'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : currState === 'active'
                        ? item.id === 'go-live'
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : 'bg-blue-50 text-blue-700 border border-blue-200'
                        : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {currState}
                </span>
              </div>

              <div>
                <h2 className="text-base font-bold text-[#111827]">{item.name}</h2>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">{item.desc}</p>
              </div>

              <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <code className="text-[10.5px] font-mono text-slate-600 truncate">
                  {item.snippet}
                </code>
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => handleCopy(e, item.id, item.snippet)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      handleCopy(e, item.id, item.snippet);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 shrink-0"
                >
                  {copiedId === item.id ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" /> Copy
                    </>
                  )}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
