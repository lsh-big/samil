/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        navy: { 950: '#060d1f', 900: '#0b1630', 800: '#11203f', 700: '#1a2d55', 600: '#24406f' },
        electric: { 400: '#4da3ff', 500: '#1f7cff', 600: '#0f62e6', 700: '#0b4fbf' },
      },
      fontFamily: {
        sans: ['Pretendard', '"Noto Sans KR"', '"Malgun Gothic"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
