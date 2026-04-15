import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}'
  ],
  theme: {
    extend: {
      colors: {
        canvas: '#f5f2ea',
        ink: '#1c1917',
        brand: '#0f766e',
        accent: '#b45309'
      }
    }
  },
  plugins: []
};

export default config;

