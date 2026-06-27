/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        pixel: ['"Press Start 2P"', 'monospace'],
        sans: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        retro: ['"VT323"', 'monospace'],
      },
      
      colors: {
        sky: '#4CA8FF',
        sunny: '#FFD12B',
        action: '#3B82F6',
        alert: '#EF4444',
        cloud: '#FFFFFF',
        ink: '#000000',
        grass: '#4ADE80',
      },
      boxShadow: {
        'neo': '4px 4px 0px 0px rgba(0,0,0,1)',
        'neo-sm': '2px 2px 0px 0px rgba(0,0,0,1)',
        'neo-lg': '6px 6px 0px 0px rgba(0,0,0,1)',
      },
      keyframes: {
        cloudDrift: {
          '0%': { backgroundPosition: '0 0' },
          '100%': { backgroundPosition: '512px 0' },
        },
        cloudDriftReverse: {
          '0%': { backgroundPosition: '0 0' },
          '100%': { backgroundPosition: '-512px 0' },
        },
      },
      animation: {
        'cloud-drift': 'cloudDrift 110s linear infinite',
        'cloud-drift-reverse': 'cloudDriftReverse 150s linear infinite',
      },
    },
  },
  plugins: [],
};
