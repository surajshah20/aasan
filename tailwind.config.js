/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: '#0A0A0B',
        deep: '#111113',
        offwhite: '#F4F3EF',
        bg: '#0A0A0B',
        canvas: '#0A0A0B',
        surface: '#111113',
        raised: '#17171A',
        'surface-border': 'rgba(255, 255, 255, 0.08)',
        hairline: 'rgba(255, 255, 255, 0.08)',
        text: '#F4F3EF',
        muted: '#8F9096',
        accent: '#F5B335',
        crimson: '#dc143c',
      },
      fontFamily: {
        sans: ['"Space Grotesk"', '"Noto Sans Devanagari"', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Space Grotesk"', '"Noto Sans Devanagari"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      borderRadius: {
        control: '8px',
        panel: '14px',
        card: '14px',
        pill: '9999px',
      },
      transitionTimingFunction: {
        studio: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
      },
      transitionDuration: {
        fast: '150ms',
        base: '220ms',
      },
    },
  },
  plugins: [],
};
