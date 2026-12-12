export const tokens = {
  color: {
    canvas: '#0A0A0B',
    surface: '#111113',
    raised: '#17171A',
    hairline: 'rgba(255, 255, 255, 0.08)',
    hairlineStrong: 'rgba(255, 255, 255, 0.14)',
    text: '#EDEDED',
    muted: '#8A8A90',
    accent: '#F5B335',
    accentText: '#0A0A0B',
    logoCrimson: '#dc143c',
    seat: {
      available: '#3A3A40',
      availableHover: '#52525B',
      selected: '#F5B335',
      sold: '#1A1A1E',
      accessible: '#71717A',
    },
  },
  radius: {
    control: '8px',
    panel: '14px',
    pill: '9999px',
  },
  motion: {
    durationFast: '150ms',
    durationBase: '220ms',
    easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
  },
  layout: {
    maxWidth: '1200px',
    headerHeight: '56px',
  },
} as const;
