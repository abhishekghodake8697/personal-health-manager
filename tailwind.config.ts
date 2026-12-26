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
        accent: {
          primary: '#1d4ed8',
          hover: '#1e40af',
          light: '#60a5fa',
          glow: '#1e3a8a',
        },
        surface: {
          base: '#060911',
          card: 'rgba(14, 21, 38, 0.45)',
          input: 'rgba(10, 14, 24, 0.65)',
        },
      },
      borderRadius: {
        glass: '22px',
        control: '14px',
      },
      boxShadow: {
        glass:
          '0 20px 44px rgba(0, 0, 0, 0.54), inset 0 1px 0 rgba(255, 255, 255, 0.18)',
        accent: '0 8px 24px rgba(29, 78, 216, 0.38)',
      },
    },
  },
  plugins: [],
};

export default config;
