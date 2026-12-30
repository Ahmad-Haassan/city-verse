/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        cv: {
          bg: '#050B14',
          bg2: '#0B1424',
          panel: '#101D30',
          cyan: '#EA580C',
          purple: '#DC2626',
          success: '#00E5A0',
          warning: '#FFB547',
          danger: '#FF4757',
          text: '#F1F5F9',
          muted: '#94A3B8',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Space Grotesk', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 24px rgba(234, 88, 12, 0.14)',
        'glow-purple': '0 0 24px rgba(220, 38, 38, 0.18)',
      },
    },
  },
  plugins: [],
};
