/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: 'rgb(var(--s-well) / <alpha-value>)',
          900: 'rgb(var(--s-card) / <alpha-value>)',
          850: 'rgb(var(--s-pill) / <alpha-value>)',
          800: 'rgb(var(--s-border-soft) / <alpha-value>)',
          700: 'rgb(var(--s-border) / <alpha-value>)',
          600: 'rgb(var(--s-border-strong) / <alpha-value>)',
        },
        slate: {
          50: 'rgb(var(--c-ink) / <alpha-value>)',
          100: 'rgb(var(--c-ink) / <alpha-value>)',
          200: 'rgb(var(--c-ink) / <alpha-value>)',
          300: 'rgb(var(--c-ink-soft) / <alpha-value>)',
          400: 'rgb(var(--c-ink-muted) / <alpha-value>)',
          500: 'rgb(var(--c-ink-faint) / <alpha-value>)',
          600: 'rgb(var(--c-ink-faint) / <alpha-value>)',
          700: 'rgb(var(--s-rock-border) / <alpha-value>)',
          800: 'rgb(var(--s-rock) / <alpha-value>)',
          900: 'rgb(var(--s-card) / <alpha-value>)',
          950: 'rgb(var(--c-cta-ink) / <alpha-value>)',
        },
        sky: {
          100: 'rgb(var(--c-accent-text) / <alpha-value>)',
          200: 'rgb(var(--c-accent-text) / <alpha-value>)',
          300: 'rgb(var(--c-accent-text) / <alpha-value>)',
          400: 'rgb(var(--c-accent-hover) / <alpha-value>)',
          500: 'rgb(var(--c-accent) / <alpha-value>)',
          600: 'rgb(var(--c-accent) / <alpha-value>)',
        },
        teal: {
          100: 'rgb(var(--c-good-text) / <alpha-value>)',
          200: 'rgb(var(--c-good-text) / <alpha-value>)',
          300: 'rgb(var(--c-good-text) / <alpha-value>)',
          400: 'rgb(var(--c-good) / <alpha-value>)',
          500: 'rgb(var(--c-good) / <alpha-value>)',
        },
        amber: {
          100: 'rgb(var(--c-warm-text) / <alpha-value>)',
          200: 'rgb(var(--c-warm-text) / <alpha-value>)',
          300: 'rgb(var(--c-warm-text) / <alpha-value>)',
          400: 'rgb(var(--c-warm) / <alpha-value>)',
          500: 'rgb(var(--c-warm) / <alpha-value>)',
          700: '180 118 48',
        },
        rose: {
          100: 'rgb(var(--c-hit-text) / <alpha-value>)',
          200: 'rgb(var(--c-hit-text) / <alpha-value>)',
          300: 'rgb(var(--c-hit-text) / <alpha-value>)',
          400: 'rgb(var(--c-hit) / <alpha-value>)',
          500: 'rgb(var(--c-hit) / <alpha-value>)',
          800: 'rgb(var(--c-sunk-border) / <alpha-value>)',
          900: 'rgb(var(--c-sunk-bg) / <alpha-value>)',
          950: 'rgb(var(--c-sunk-bg) / <alpha-value>)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
};
