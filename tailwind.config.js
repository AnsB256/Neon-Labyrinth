/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        arcade: [
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Monaco',
          'Consolas',
          '"Liberation Mono"',
          '"Courier New"',
          'monospace',
        ],
      },
      colors: {
        labyrinth: {
          bg: '#060913',
          wall: '#00b88d',
          wallBright: '#5effd6',
          spark: '#ffd166',
          shard: '#7ef9ff',
          overdrive: '#ff4fd8',
          vector: '#ff3864',
          mirage: '#a855f7',
          orbit: '#38bdf8',
          drift: '#a3e635',
        },
      },
    },
  },
  plugins: [],
};
