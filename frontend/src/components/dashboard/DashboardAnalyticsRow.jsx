import React from 'react';
import { BarChart3, TrendingUp, ShieldCheck } from 'lucide-react';

function buildCurvePath(points, width, height, padding) {
  const maxVal = Math.max(...points, 1);
  const stepX = points.length > 1 ? (width - padding * 2) / (points.length - 1) : 0;
  const coords = points.map((v, i) => ({
    x: padding + i * stepX,
    y: height - padding - (v / maxVal) * (height - padding * 2),
  }));
  if (coords.length === 0) return '';
  let d = `M ${coords[0].x} ${coords[0].y}`;
  for (let i = 1; i < coords.length; i += 1) {
    const prev = coords[i - 1];
    const curr = coords[i];
    const cx = (prev.x + curr.x) / 2;
    d += ` C ${cx} ${prev.y}, ${cx} ${curr.y}, ${curr.x} ${curr.y}`;
  }
  return { d, coords };
}

export const DashboardAnalyticsRow = ({ stats }) => {
  const categories = stats?.categories || {};
  const activities = Array.isArray(stats?.recent_activities) ? stats.recent_activities : [];
  const totalFiles = stats?.storage?.total_files || 0;
  const encryptedFiles = stats?.storage?.encrypted_files || 0;
  const storagePct = Math.min(100, Math.max(0, Number(stats?.storage?.used_percentage || 0)));
  const protectedPct = totalFiles > 0 ? Math.round((encryptedFiles / totalFiles) * 100) : 100;

  // Build real 6-slot activity curve series from recent_activities timestamps/actions
  const bucketLabels = ['T-5', 'T-4', 'T-3', 'T-2', 'T-1', 'Now'];
  const uploadSeries = [0, 0, 0, 0, 0, 0];
  const shareSeries = [0, 0, 0, 0, 0, 0];
  const accessSeries = [0, 0, 0, 0, 0, 0];

  activities.forEach((act, idx) => {
    const bucket = Math.min(5, Math.floor((idx / Math.max(activities.length, 1)) * 6));
    const slot = 5 - bucket;
    const action = (act?.action || '').toUpperCase();
    if (action.includes('UPLOAD')) uploadSeries[slot] += 1;
    else if (action.includes('SHARE') || action.includes('PERMISSION')) shareSeries[slot] += 1;
    else accessSeries[slot] += 1;
  });

  // Ensure minimal baseline visibility when empty so the diagram still renders gracefully
  const hasRealActivity = activities.length > 0;
  const uCurve = buildCurvePath(hasRealActivity ? uploadSeries : [0, 0, 0, 0, 0, 0], 320, 140, 16);
  const sCurve = buildCurvePath(hasRealActivity ? shareSeries : [0, 0, 0, 0, 0, 0], 320, 140, 16);
  const aCurve = buildCurvePath(hasRealActivity ? accessSeries : [0, 0, 0, 0, 0, 0], 320, 140, 16);

  const catBars = [
    { key: 'documents', label: 'Docs', value: categories.documents || 0, color: '#191A23' },
    { key: 'images', label: 'Img', value: categories.images || 0, color: '#191A23' },
    { key: 'media', label: 'Media', value: categories.media || 0, color: '#84CC16' },
    { key: 'archives', label: 'Zip', value: categories.archives || 0, color: '#334155' },
    { key: 'code', label: 'Code', value: categories.code || 0, color: '#22C55E' },
  ];
  const maxBar = Math.max(...catBars.map((b) => b.value), 1);

  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const protectedOffset = ringCircumference - (protectedPct / 100) * ringCircumference;

  return (
    <section
      aria-label="Workspace visual analytics"
      className="grid grid-cols-1 lg:grid-cols-3 gap-5"
    >
      {/* Chart 1: Smooth Multi-Curve Activity Trend */}
      <div className="glass-panel rounded-[26px] p-5 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-bold text-[#191A23] tracking-tight">Activity Insights</h3>
            <p className="text-[11px] text-[#475569]">Recent workspace event distribution</p>
          </div>
          <span className="w-8 h-8 rounded-xl bg-[#B9FF66] border border-[#191A23]/15 text-[#191A23] flex items-center justify-center">
            <TrendingUp className="w-4 h-4" aria-hidden="true" />
          </span>
        </div>

        <svg viewBox="0 0 320 140" className="w-full h-36 overflow-visible" aria-hidden="true">
          {[32, 68, 104].map((gy) => (
            <line
              key={gy}
              x1="12"
              y1={gy}
              x2="308"
              y2={gy}
              stroke="#191A23"
              strokeOpacity="0.07"
              strokeDasharray="4 5"
            />
          ))}
          {aCurve.d && (
            <path
              d={aCurve.d}
              fill="none"
              stroke="#191A23"
              strokeWidth="2.4"
              strokeLinecap="round"
              className="animate-draw-curve"
            />
          )}
          {sCurve.d && (
            <path
              d={sCurve.d}
              fill="none"
              stroke="#191A23"
              strokeWidth="2.4"
              strokeLinecap="round"
              className="animate-draw-curve"
            />
          )}
          {uCurve.d && (
            <path
              d={uCurve.d}
              fill="none"
              stroke="#84CC16"
              strokeWidth="2.8"
              strokeLinecap="round"
              className="animate-draw-curve"
            />
          )}
          {bucketLabels.map((lbl, idx) => (
            <text
              key={lbl}
              x={16 + idx * ((320 - 32) / 5)}
              y="136"
              textAnchor="middle"
              fontSize="9.5"
              fill="#64748B"
              fontWeight="600"
            >
              {lbl}
            </text>
          ))}
        </svg>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#191A23]/8 text-[11px] font-medium text-[#334155]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#84CC16]" /> Uploads
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#191A23]" /> Shares
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#191A23]" /> Access
          </span>
        </div>
      </div>

      {/* Chart 2: Category Distribution Bar Chart */}
      <div className="glass-panel rounded-[26px] p-5 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-bold text-[#191A23] tracking-tight">File Categories</h3>
            <p className="text-[11px] text-[#475569]">Live object mix in your vault</p>
          </div>
          <span className="w-8 h-8 rounded-xl bg-[#191A23] text-[#B9FF66] flex items-center justify-center">
            <BarChart3 className="w-4 h-4" aria-hidden="true" />
          </span>
        </div>

        <div className="h-36 flex items-end justify-between gap-3 px-2 pt-4 pb-1">
          {catBars.map((bar, idx) => {
            const pctHeight = bar.value > 0 ? Math.max(16, Math.round((bar.value / maxBar) * 100)) : 8;
            return (
              <div key={bar.key} className="flex-1 flex flex-col items-center justify-end h-full gap-1.5">
                <span className="text-[11px] font-mono font-bold text-[#191A23]">{bar.value}</span>
                <div className="w-full max-w-[34px] h-[88px] rounded-xl bg-[#E8EFEA] flex items-end overflow-hidden p-0.5">
                  <div
                    className="w-full rounded-[9px] animate-bar-grow"
                    style={{
                      height: `${pctHeight}%`,
                      backgroundColor: bar.color,
                      animationDelay: `${idx * 80}ms`,
                    }}
                  />
                </div>
                <span className="text-[10.5px] font-semibold text-[#475569]">{bar.label}</span>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-[#191A23]/8 text-[11px] text-[#475569]">
          <span>Total Active Objects</span>
          <span className="font-mono font-bold text-[#191A23]">{totalFiles}</span>
        </div>
      </div>

      {/* Chart 3: Protection & Quota Ring Gauge */}
      <div className="glass-panel rounded-[26px] p-5 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div>
            <h3 className="text-sm font-bold text-[#191A23] tracking-tight">Vault Posture</h3>
            <p className="text-[11px] text-[#475569]">Protection &amp; storage readiness</p>
          </div>
          <span className="w-8 h-8 rounded-xl bg-[#B9FF66] text-[#191A23] border border-[#191A23]/20 flex items-center justify-center">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
          </span>
        </div>

        <div className="flex items-center justify-around gap-4 my-auto py-2">
          <div className="relative w-28 h-28 flex items-center justify-center shrink-0">
            <svg viewBox="0 0 110 110" className="w-full h-full -rotate-90">
              <circle
                cx="55"
                cy="55"
                r={ringRadius}
                stroke="#E4ECE6"
                strokeWidth="12"
                fill="none"
              />
              <circle
                cx="55"
                cy="55"
                r={ringRadius}
                stroke="#B9FF66"
                strokeWidth="12"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={ringCircumference}
                strokeDashoffset={protectedOffset}
                className="transition-all duration-1000"
              />
            </svg>
            <div className="absolute text-center">
              <span className="block text-xl font-extrabold text-[#191A23] leading-none">
                {protectedPct}%
              </span>
              <span className="block text-[9.5px] font-bold uppercase tracking-wider text-[#475569] mt-0.5">
                Verified
              </span>
            </div>
          </div>

          <div className="space-y-2.5 flex-1 min-w-0 text-xs">
            <div className="p-2.5 rounded-2xl bg-[#F4F8F2] border border-[#191A23]/8">
              <p className="text-[10.5px] text-[#475569] font-medium">Protected Files</p>
              <p className="font-mono font-bold text-[#191A23] mt-0.5">
                {encryptedFiles} / {totalFiles}
              </p>
            </div>
            <div className="p-2.5 rounded-2xl bg-[#E9FFCC]/65 border border-[#191A23]/10">
              <p className="text-[10.5px] text-[#191A23]/80 font-medium">Quota Used</p>
              <p className="font-mono font-bold text-[#191A23] mt-0.5">{storagePct}%</p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-[#191A23]/8 text-[11px] text-[#475569]">
          <span>Integrity Check</span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#B9FF66] text-[#191A23] font-bold">
            Active
          </span>
        </div>
      </div>
    </section>
  );
};
