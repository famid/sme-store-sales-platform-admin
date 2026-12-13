import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The shop app uses 5173; the admin app uses 5174 (add it to the backend CORS_ORIGINS).
export default defineConfig({
  plugins: [react()],
  server: { port: 5174, strictPort: true },
  preview: { port: 5174, strictPort: true },
  test: { environment: 'jsdom', include: ['tests/**/*.test.{js,jsx}'], globals: false },
});
