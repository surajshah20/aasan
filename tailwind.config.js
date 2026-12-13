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
        cream: '#F3EEE4',
        'warm-grey': '#D9D2C5',
        bg: '#0A0A0B',
        canvas: '#0A0A0B',
        surface: '#111113',
        raised: '#17171A',
        'surface-elevated': '#17171A',
        'surface-border': 'rgba(255, 255, 255, 0.08)',
        hairline: 'rgba(255, 255, 255, 0.08)',
        text: '#EDEDED',
        muted: '#9A9AA2',
        accent: '#F5B335',
        crimson: '#dc143c',
      },
      fontFamily: {
        serif: ['"Instrument Serif"', '"Noto Serif Devanagari"', 'Georgia', 'serif'],
        sans: ['Inter', '"Noto Sans Devanagari"', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Instrument Serif"', '"Noto Serif Devanagari"', 'Georgia', 'serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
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
