/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./views/**/*.ejs', './public/js/**/*.js'],
  theme: {
    extend: {
      colors: {
        paper: '#F2E9DA',
        'paper-deep': '#E7DAC4',
        bone: '#FBF6EC',
        ink: '#191310',
        'ink-soft': '#4A3D34',
        terracotta: { DEFAULT: '#A94227', deep: '#7F2F1B', light: '#C2603F' },
        ochre: '#CF9236',
        indigo: { DEFAULT: '#1D3557', deep: '#12233A' },
        clay: '#8A5A3C',
        sage: '#6F7A5A',
        line: '#D8C9B2',
      },
      fontFamily: {
        display: ['Fraunces', 'Georgia', 'Times New Roman', 'serif'],
        sans: ['"Instrument Sans"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      borderRadius: { none: '0', xs: '2px', sm: '3px', DEFAULT: '4px' },
      boxShadow: {
        frame: '7px 7px 0 0 #191310',
        'frame-sm': '4px 4px 0 0 #191310',
        soft: '0 24px 60px -32px rgba(25,19,16,.55)',
        lift: '0 2px 0 0 rgba(25,19,16,.9)',
      },
      letterSpacing: { label: '0.17em', wide2: '0.24em' },
      maxWidth: { shell: '1320px', prose: '66ch' },
      transitionTimingFunction: {
        swift: 'cubic-bezier(.22,.68,.16,1)',
        out: 'cubic-bezier(.16,1,.3,1)',
      },
      aspectRatio: { poster: '4 / 5', wide: '16 / 10' },
    },
  },
  plugins: [],
};
