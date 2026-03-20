/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Poppins', 'system-ui', 'sans-serif'],
      },
      colors: {
        rose: { DEFAULT: '#FF4D6D', light: '#FF8FA3', dark: '#C9184A' },
        blush: '#FFC2D1',
        petal: '#FFE5EC',
        night: { DEFAULT: '#1a0f1f', deep: '#120a16', surface: '#2a1536' },
      },
    },
  },
  plugins: [],
};
