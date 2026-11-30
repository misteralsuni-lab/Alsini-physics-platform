/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // DESIGN.md canonical physics studio palette
        canvas: '#050505',
        background: '#050505',
        surface: '#0D0D0D',
        'surface-elevated': '#141414',
        primary: '#F5F5F5',
        secondary: '#9CA3AF',
        muted: '#6B7280',
        border: '#1F1F1F',
        dark: '#050505',
        accent: {
          green: '#00D4AA',
          orange: '#FF6B35',
          purple: '#6C5CE7',
          cyan: '#22D3EE',
        },
        status: {
          success: '#22C55E',
          error: '#EF4444',
        },
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'sans-serif'],
        display: ['"Space Grotesk"', 'sans-serif'],
        drama: ['"Space Grotesk"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
        'studio-display': ['"Space Grotesk"', 'sans-serif'],
        'studio-sans': ['"IBM Plex Sans"', 'sans-serif'],
        'studio-mono': ['"JetBrains Mono"', 'monospace'],
      },
    },
  },
  plugins: [],
};
