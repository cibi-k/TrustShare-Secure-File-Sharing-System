/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        trust: {
          dark: '#166534',      // Primary forest green
          primary: '#15803D',   // Action green
          deep: '#0B2418',      // Deep forest green
          charcoal: '#101722',  // Dark charcoal ink
          navy: '#172235',      // Dark navy slate
          slate: '#344256',     // Body secondary slate
          canvas: '#F7F8FA',    // Soft white editorial canvas
          light: '#DCFCE7',     // Light mint highlight
          neutral: '#E5E7EB',   // Hairline structural grey
          accent: '#22C55E',    // Live indicator green
          subtle: '#F0FDF4',    // Soft mint wash
          border: '#BBF7D0',    // Frosted green border
        }
      },
      fontFamily: {
        serif: ['Newsreader', 'Georgia', 'Cambria', 'serif'],
        sans: ['Plus Jakarta Sans', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        'glass': '0 10px 34px -12px rgba(11, 36, 24, 0.10), inset 0 1px 0 rgba(255, 255, 255, 0.78)',
        'glass-hover': '0 18px 42px -14px rgba(22, 101, 52, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.90)',
        'smoked': '0 16px 38px -12px rgba(11, 36, 24, 0.42), inset 0 1px 0 rgba(220, 252, 231, 0.18)',
      }
    },
  },
  plugins: [],
};
