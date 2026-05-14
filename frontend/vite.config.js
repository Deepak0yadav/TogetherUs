import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    dedupe: ['react', 'react-dom'],
    modules: [path.resolve(__dirname, '../node_modules'), 'node_modules'],
  },
  server: {
    host: '0.0.0.0',
    strictPort: true,
    port: 5241,
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    },
    hmr: {
      host: 'localhost',
      clientPort: 5241,
      protocol: 'ws',
    },
    proxy: {
      '/api': {
        target: 'http://localhost:4001',
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('error', (err) => {
            if (err.code === 'ECONNREFUSED') { }
            // ECONNRESET = backend restarted mid-request (e.g. node --watch); avoid log spam
            if (err.code === 'ECONNRESET') return;
          });
        },
      },
      '/socket.io': {
        target: 'http://localhost:4001',
        ws: true,
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('error', (err) => {
            if (err.code === 'ECONNREFUSED') return; // avoid spam; backend not running
          });
        },
      },
    },
  },
});
