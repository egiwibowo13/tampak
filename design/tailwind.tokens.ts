// Dibuat dari design/tokens.json (tema Terang). Tempel ke theme.extend di Tailwind.
export const tampakTheme = {
  colors: {
    "surface-000": "#ffffff",
    "surface-100": "#fbf6ee",
    "surface-200": "#f3eadb",
    "line": "#e4d8c4",
    "line-strong": "#8a7d68",
    "ink": "#1f2a2e",
    "ink-muted": "#5b6467",
    "night": "#16313a",
    "on-night": "#fbf6ee",
    "on-night-muted": "#c3d0cf",
    "amber": "#e8a33d",
    "on-amber": "#1f1a12",
    "amber-soft": "#fbe7c4",
    "amber-text": "#8f520a",
    "teal": "#2a6f69",
    "teal-soft": "#dcece9",
    "primary": "#16313a",
    "primary-hover": "#234652",
    "on-primary": "#fbf6ee",
    "focus": "#8f520a",
    "success": "#1f6f4a",
    "warning": "#8f520a",
    "danger": "#b3401c",
    "info": "#2a6f69"
},
  spacing: {
    "1": "4px",
    "2": "8px",
    "3": "12px",
    "4": "16px",
    "5": "24px",
    "6": "32px",
    "7": "48px",
    "8": "64px",
    "9": "96px"
},
  borderRadius: {
    "sm": "6px",
    "md": "10px",
    "lg": "16px",
    "xl": "24px",
    "pill": "999px"
},
  fontFamily: {
    display: ["Fraunces", "Georgia", "Times New Roman", "serif"],
    sans: ["Plus Jakarta Sans", "Segoe UI", "system-ui", "sans-serif"],
    mono: ["JetBrains Mono", "ui-monospace", "Menlo", "monospace"],
  },
  boxShadow: {
    sm: '0 1px 2px rgba(31, 42, 46, 0.08)',
    md: '0 2px 4px rgba(31, 42, 46, 0.04), 0 12px 32px rgba(31, 42, 46, 0.08)',
  },
  maxWidth: { container: '1200px', content: '680px' },
} as const;
