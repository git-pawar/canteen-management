import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      // Kiosk portrait baseline: 1080×1920
      screens: {
        kiosk: '1080px',
      },
      colors: {
        brand: {
          50:  '#fff7ed',
          100: '#ffedd5',
          500: '#f97316',
          600: '#ea580c',
          700: '#c2410c',
          900: '#7c2d12',
        },
      },
      fontSize: {
        // Minimum 16px body per spec
        base: ['16px', '24px'],
        lg:   ['18px', '28px'],
        xl:   ['20px', '30px'],
        '2xl':['24px', '32px'],
        '3xl':['30px', '38px'],
        '4xl':['36px', '44px'],
      },
      minHeight: {
        touch: '48px',   // Minimum touch target
        cta:   '56px',   // Primary CTA minimum
      },
      minWidth: {
        touch: '48px',
      },
      animation: {
        'pulse-slow': 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'fade-in':    'fadeIn 0.3s ease-in-out',
        'slide-up':   'slideUp 0.3s ease-out',
      },
      keyframes: {
        fadeIn:  { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        slideUp: { '0%': { transform: 'translateY(20px)', opacity: '0' }, '100%': { transform: 'translateY(0)', opacity: '1' } },
      },
    },
  },
  plugins: [],
} satisfies Config;
