import React from 'react';

const BASE = {
  fill: 'none',
  strokeWidth: 1.75,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  viewBox: '0 0 24 24',
};

/**
 * 1. SyncIcon — Rotating dual arrows with active blue spin & success check swap
 * state: 'idle' | 'active' | 'success'
 */
export const SyncIcon = ({ size = 24, state = 'idle', className = '', label }) => {
  const stroke =
    state === 'success' ? '#10B981' : state === 'active' ? '#2563EB' : 'currentColor';
  return (
    <svg
      width={size}
      height={size}
      className={`mi-svg mi-transition ${className}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      {...BASE}
      stroke={stroke}
    >
      <g className={`mi-origin ${state === 'active' ? 'mi-spin' : ''}`}>
        <path d="M20 11a8.1 8.1 0 0 0-15.5-2M4 5v4h4" />
        <path d="M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4" />
      </g>
      {state === 'success' && (
        <path
          d="M9 12l2 2 4-4"
          className="mi-draw"
          style={{ '--mi-len': 16 }}
        />
      )}
    </svg>
  );
};

/**
 * 2. VerifyIcon — Shield outline with stroke-dashoffset draw-on checkmark
 * state: 'idle' | 'active' | 'success'
 */
export const VerifyIcon = ({
  size = 24,
  state = 'idle',
  accentColor,
  className = '',
  label,
}) => {
  const stroke =
    accentColor ||
    (state === 'success' ? '#10B981' : state === 'active' ? '#2563EB' : 'currentColor');
  return (
    <svg
      width={size}
      height={size}
      className={`mi-svg mi-transition ${className}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      {...BASE}
      stroke={stroke}
    >
      <path
        d="M12 3l7 3v5.5c0 4.6-3 8.1-7 9.5-4-1.4-7-4.9-7-9.5V6l7-3z"
        className={state === 'active' ? 'mi-bio-pulse mi-origin' : ''}
      />
      <path
        d="M8.8 12.2l2.1 2.1 4.3-4.6"
        className={state === 'success' || state === 'active' ? 'mi-draw' : ''}
        style={{ '--mi-len': 16 }}
      />
    </svg>
  );
};

/**
 * 3. TouchIdIcon — Concentric biometric ridges with pulse scan state
 * state: 'idle' | 'active' | 'success'
 */
export const TouchIdIcon = ({ size = 24, state = 'idle', className = '', label }) => {
  const stroke =
    state === 'success' ? '#10B981' : state === 'active' ? '#4F46E5' : 'currentColor';
  return (
    <svg
      width={size}
      height={size}
      className={`mi-svg mi-transition ${className}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      {...BASE}
      stroke={stroke}
    >
      <path
        d="M5.5 11.5a6.5 6.5 0 0 1 13 0c0 2.6-.6 5.2-1.8 7.5"
        className={state === 'active' ? 'mi-bio-pulse mi-origin' : ''}
      />
      <path
        d="M8.2 11.5a3.8 3.8 0 0 1 7.6 0c0 2-.5 4-1.4 5.9"
        className={state === 'active' ? 'mi-bio-pulse mi-origin' : ''}
        style={{ animationDelay: '180ms' }}
      />
      <path
        d="M11 11.5a1 1 0 0 1 2 0c0 1.6-.4 3.2-1 4.8"
        className={state === 'active' ? 'mi-bio-pulse mi-origin' : ''}
        style={{ animationDelay: '320ms' }}
      />
      <path d="M5.8 16.4c.5-1.4.8-3 .8-4.9" />
      <path d="M8.7 19.3c.7-1.6 1.2-3.4 1.3-5.2" />
      {state === 'success' && (
        <circle cx="18" cy="18" r="3" fill="#10B981" stroke="#FFFFFF" strokeWidth="1.5" />
      )}
    </svg>
  );
};

/**
 * 4. DeliveredIcon — Envelope with animated check confirmation badge
 * state: 'idle' | 'active' | 'success'
 */
export const DeliveredIcon = ({ size = 24, state = 'idle', className = '', label }) => {
  const stroke =
    state === 'success' ? '#10B981' : state === 'active' ? '#2563EB' : 'currentColor';
  return (
    <svg
      width={size}
      height={size}
      className={`mi-svg mi-transition ${className}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      {...BASE}
      stroke={stroke}
    >
      <path d="M20 13.2V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h6.2" />
      <path d="M4.5 7l7.5 5.2L19.5 7" />
      <path
        d="M15.2 17.8l2 2 3.8-4"
        stroke={state === 'idle' ? 'currentColor' : '#10B981'}
        className={state === 'success' || state === 'active' ? 'mi-draw' : ''}
        style={{ '--mi-len': 16 }}
      />
    </svg>
  );
};

/**
 * 5. LaunchIcon — Minimal rocket with diagonal lift & exhaust flicker
 * state: 'idle' | 'active' | 'success'
 */
export const LaunchIcon = ({ size = 24, state = 'idle', className = '', label }) => {
  const stroke =
    state === 'success' ? '#10B981' : state === 'active' ? '#4F46E5' : 'currentColor';
  return (
    <svg
      width={size}
      height={size}
      className={`mi-svg mi-transition ${className}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      {...BASE}
      stroke={stroke}
    >
      <g className={`mi-origin ${state === 'active' ? 'mi-rocket-lift' : ''}`}>
        <path d="M12 15l-3-3c1.8-4.5 5.5-7.6 10-8-0.4 4.5-3.5 8.2-7 11z" />
        <path d="M9 12H5.5l2-3H11" />
        <path d="M12 15v3.5l3-2V13" />
        <circle cx="14.5" cy="9.5" r="1.2" fill={stroke} stroke="none" />
      </g>
      {state === 'active' && (
        <path
          d="M5.2 18.8l2-2M4 16.5l1.5-1.5M7.5 20l1.5-1.5"
          stroke="#2563EB"
          className="mi-dot-blink"
        />
      )}
    </svg>
  );
};

/**
 * 6. GoLiveIcon — Broadcast waves with pulsing red live dot
 * state: 'idle' | 'active' | 'success'
 */
export const GoLiveIcon = ({ size = 24, state = 'idle', className = '', label }) => {
  const isLive = state === 'active';
  const stroke = isLive ? '#EF4444' : state === 'success' ? '#10B981' : 'currentColor';
  return (
    <svg
      width={size}
      height={size}
      className={`mi-svg mi-transition ${className}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      {...BASE}
      stroke={stroke}
    >
      {isLive && (
        <circle
          cx="12"
          cy="12"
          r="3.2"
          fill="#EF4444"
          fillOpacity="0.28"
          stroke="none"
          className="mi-origin mi-live-ping"
        />
      )}
      <circle
        cx="12"
        cy="12"
        r="2.4"
        fill={isLive ? '#EF4444' : state === 'success' ? '#10B981' : 'currentColor'}
        stroke="none"
        className={isLive ? 'mi-dot-blink' : ''}
      />
      <path d="M8.5 8.5a5 5 0 0 0 0 7" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
      <path d="M5.8 5.8a8.8 8.8 0 0 0 0 12.4" opacity={isLive ? 1 : 0.72} />
      <path d="M18.2 5.8a8.8 8.8 0 0 1 0 12.4" opacity={isLive ? 1 : 0.72} />
    </svg>
  );
};

export const MICRO_ICON_CATALOG = [
  {
    id: 'sync',
    name: 'Sync',
    component: SyncIcon,
    desc: 'Smooth rotating arrows with optional check completion state.',
    snippet: `<SyncIcon size={24} state="active" />`,
  },
  {
    id: 'verify',
    name: 'Verify',
    component: VerifyIcon,
    desc: 'Shield emblem with stroke-dashoffset draw-on checkmark.',
    snippet: `<VerifyIcon size={24} state="success" />`,
  },
  {
    id: 'touch-id',
    name: 'Touch ID',
    component: TouchIdIcon,
    desc: 'Concentric biometric ridges with staggered scan pulse.',
    snippet: `<TouchIdIcon size={24} state="active" />`,
  },
  {
    id: 'delivered',
    name: 'Delivered',
    component: DeliveredIcon,
    desc: 'Envelope confirmation with animated emerald checkmark.',
    snippet: `<DeliveredIcon size={24} state="success" />`,
  },
  {
    id: 'launch',
    name: 'Launch',
    component: LaunchIcon,
    desc: 'Diagonal lift rocket with subtle exhaust blink loop.',
    snippet: `<LaunchIcon size={24} state="active" />`,
  },
  {
    id: 'go-live',
    name: 'Go Live',
    component: GoLiveIcon,
    desc: 'Broadcast waves with real-time pulsing red live dot.',
    snippet: `<GoLiveIcon size={24} state="active" />`,
  },
];
