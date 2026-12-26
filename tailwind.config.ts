import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'sans-serif'],
      },
      colors: {
        crimson: {
          primary: '#b91c1c',
          hover: '#991b1b',
          accent: '#f87171',
          glow: '#7f1d1d',
        },
        surface: {
          base: '#08070a',
          card: 'rgba(26, 18, 22, 0.45)',
          input: 'rgba(13, 13, 18, 0.65)',
        },
      },
      borderRadius: {
        glass: '22px',
        control: '14px',
      },
      boxShadow: {
        glass:
          '0 20px 44px rgba(0, 0, 0, 0.52), inset 0 1px 0 rgba(255, 255, 255, 0.18)',
        crimson: '0 8px 24px rgba(185, 28, 28, 0.35)',
      },
    },
  },
  plugins: [],
};

export default config;
