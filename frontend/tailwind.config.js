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
          dark: '#166534',     // Dark green
          primary: '#15803D',  // Primary green
          light: '#DCFCE7',    // Light green
          accent: '#22C55E',   // Accent vibrant green
          subtle: '#F0FDF4',   // Very light green background
          border: '#BBF7D0',   // Subtle green border
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
