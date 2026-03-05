import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        molokai: {
          navy: '#0A1628',
          'navy-800': '#0D1F3C',
          'navy-700': '#102550',
          'navy-600': '#163063',
          gold: '#C9A84C',
          'gold-light': '#E2C47A',
          'gold-dark': '#A8862E',
          white: '#FFFFFF',
          'off-white': '#F8F9FC',
          'slate': '#64748B',
          'slate-light': '#94A3B8',
          'border': '#E2E8F0',
          'border-dark': '#CBD5E1',
          success: '#10B981',
          warning: '#F59E0B',
          danger: '#EF4444',
          'success-light': '#D1FAE5',
          'warning-light': '#FEF3C7',
          'danger-light': '#FEE2E2',
        },
      },
      fontFamily: {
        heading: ['var(--font-plus-jakarta)', 'sans-serif'],
        body: ['var(--font-inter)', 'sans-serif'],
        sans: ['var(--font-inter)', 'sans-serif'],
      },
      fontSize: {
        'display': ['3rem', { lineHeight: '1.1', fontWeight: '700' }],
        'h1': ['2.25rem', { lineHeight: '1.2', fontWeight: '700' }],
        'h2': ['1.875rem', { lineHeight: '1.25', fontWeight: '600' }],
        'h3': ['1.5rem', { lineHeight: '1.3', fontWeight: '600' }],
        'h4': ['1.25rem', { lineHeight: '1.4', fontWeight: '600' }],
      },
      boxShadow: {
        'card': '0 1px 3px 0 rgba(10, 22, 40, 0.08), 0 1px 2px -1px rgba(10, 22, 40, 0.06)',
        'card-hover': '0 4px 12px 0 rgba(10, 22, 40, 0.12), 0 2px 4px -1px rgba(10, 22, 40, 0.08)',
        'gold': '0 0 0 3px rgba(201, 168, 76, 0.15)',
        'nav': '4px 0 24px rgba(10, 22, 40, 0.12)',
      },
      animation: {
        'fade-in': 'fadeIn 0.3s ease-out',
        'slide-up': 'slideUp 0.3s ease-out',
        'slide-in-right': 'slideInRight 0.3s ease-out',
        'pulse-gold': 'pulseGold 2s ease-in-out infinite',
        'typing': 'typing 1.4s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        slideInRight: {
          '0%': { opacity: '0', transform: 'translateX(12px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        pulseGold: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.6' },
        },
        typing: {
          '0%, 60%, 100%': { transform: 'translateY(0)' },
          '30%': { transform: 'translateY(-6px)' },
        },
      },
      backgroundImage: {
        'navy-gradient': 'linear-gradient(135deg, #0A1628 0%, #163063 100%)',
        'gold-gradient': 'linear-gradient(135deg, #C9A84C 0%, #E2C47A 100%)',
        'card-gradient': 'linear-gradient(135deg, #FFFFFF 0%, #F8F9FC 100%)',
      },
    },
  },
  plugins: [],
}

export default config
