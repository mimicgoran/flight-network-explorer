import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// base: GitHub Pages servira aplikaciju sa /flight-network-explorer/
export default defineConfig({
  base: '/flight-network-explorer/',
  plugins: [react()],
  test: {
    include: ['src/**/*.test.ts'],
  },
});
