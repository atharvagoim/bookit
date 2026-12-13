import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    // For sharing a local run through ngrok: its addresses are accepted, and /api is passed on.
    allowedHosts: ['.ngrok-free.dev', '.ngrok-free.app'],
    proxy: { '/api': 'http://localhost:4000' },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['src/test/setup.ts'],
    // Typing-heavy tests run in parallel jsdom workers; the defaults time out on a busy machine.
    testTimeout: 45_000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/main.tsx', 'src/test/**'],
      reporter: ['text', 'text-summary', 'html'],
    },
  },
});
