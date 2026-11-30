/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Paleta oficial do projeto
        pine: { DEFAULT: '#32ae99', deep: '#193C38', mist: '#DDF2EC' },
        cream: '#F6F4EC',
        gold: { DEFAULT: '#E5C87D', ink: '#A8853F' },
      },
      fontFamily: {
        // Segoe UI (Windows) com Noto Sans como alternativa aberta e quase idêntica
        display: ['"Segoe UI"', '"Noto Sans"', 'system-ui', 'sans-serif'],
        sans: ['"Segoe UI"', '"Noto Sans"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        door: '0 1px 0 rgba(255,255,255,.06) inset, 0 10px 30px -12px rgba(25,60,56,.45)',
        soft: '0 30px 80px -30px rgba(25,60,56,.45)',
      },
    },
  },
  plugins: [],
}
