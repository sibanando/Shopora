import { defineConfig } from 'vite';

export default defineConfig({
  base: '/admin/',
  server: {
    port: 5174,
    strictPort: true,
    host: true,
    proxy: {
      '/api': { target: process.env.VITE_PROXY_TARGET || 'http://localhost:3000', changeOrigin: true },
    },
  },
  preview: { port: 5174, host: true },
});
