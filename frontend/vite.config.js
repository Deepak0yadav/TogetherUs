import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

function hasProxyErrorCode(err, codes) {
  if (!err) return false;
  if (codes.has(err.code)) return true;
  if (Array.isArray(err.errors)) {
    return err.errors.some((inner) => hasProxyErrorCode(inner, codes));
  }
  return false;
}

function isExpectedDevProxyError(err) {
  return hasProxyErrorCode(err, new Set(['ECONNREFUSED', 'ECONNRESET']));
}

function closeProxyResponse(res) {
  if (!res) return;
  if ('req' in res) {
    if (!res.headersSent && !res.writableEnded) {
      res.writeHead(503, { 'Content-Type': 'text/plain' }).end('Backend is starting');
    }
    return;
  }
  res.end?.();
}

function silenceExpectedDevProxyErrors(proxy) {
  const originalOn = proxy.on.bind(proxy);
  proxy.on = (eventName, listener) => {
    if (eventName !== 'error') return originalOn(eventName, listener);
    return originalOn(eventName, (err, req, res) => {
      if (isExpectedDevProxyError(err)) {
        closeProxyResponse(res);
        return;
      }
      listener(err, req, res);
    });
  };
}

function isTrustworthyDevHost(hostHeader = '') {
  const host = hostHeader.split(':')[0].toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1';
}

function coopForTrustworthyDevOrigins() {
  return {
    name: 'coop-for-trustworthy-dev-origins',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (isTrustworthyDevHost(req.headers.host)) {
          res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), coopForTrustworthyDevOrigins()],
  resolve: {
    dedupe: ['react', 'react-dom'],
    modules: [path.resolve(__dirname, '../node_modules'), 'node_modules'],
  },
  build: {
    // Raise the warning threshold slightly — Phaser is unavoidably large
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Phaser — largest dep, separate chunk so it caches independently
          if (id.includes('node_modules/phaser')) {
            return 'vendor-phaser';
          }
          // Framer Motion
          if (id.includes('node_modules/framer-motion')) {
            return 'vendor-framer';
          }
          // Socket.IO client
          if (id.includes('node_modules/socket.io-client') || id.includes('node_modules/engine.io-client')) {
            return 'vendor-socket';
          }
          // Zustand state
          if (id.includes('node_modules/zustand')) {
            return 'vendor-zustand';
          }
          // Lucide icons
          if (id.includes('node_modules/lucide-react')) {
            return 'vendor-icons';
          }
          // Firebase — heavy, only used in specific features
          if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) {
            return 'vendor-firebase';
          }
          // face-api (both face-api.js and @vladmandic/face-api)
          if (id.includes('node_modules/face-api') || id.includes('node_modules/@vladmandic')) {
            return 'vendor-faceapi';
          }
          // TensorFlow (pulled in by face-api)
          if (id.includes('node_modules/@tensorflow')) {
            return 'vendor-tensorflow';
          }
          // Excalidraw — already lazy-loaded, split vendor chunk too
          if (id.includes('node_modules/@excalidraw')) {
            return 'vendor-excalidraw';
          }
          // react-icons — large icon library
          if (id.includes('node_modules/react-icons')) {
            return 'vendor-react-icons';
          }
          // Emoji picker
          if (id.includes('node_modules/emoji-picker-react')) {
            return 'vendor-emoji';
          }
          // Google AI / Generative AI SDK
          if (id.includes('node_modules/@google/generative-ai')) {
            return 'vendor-google-ai';
          }
          // WebRTC / simple-peer
          if (id.includes('node_modules/simple-peer')) {
            return 'vendor-webrtc';
          }
          // PDF.js
          if (id.includes('node_modules/pdfjs-dist')) {
            return 'vendor-pdfjs';
          }
          // country-state-city — data-heavy lookup lib
          if (id.includes('node_modules/country-state-city')) {
            return 'vendor-geo';
          }
          // Everything else in node_modules → shared vendor chunk
          if (id.includes('node_modules/')) {
            return 'vendor-misc';
          }
        },
      },
    },
  },
  server: {
    host: '0.0.0.0',
    strictPort: true,
    port: 5173,
    hmr: {
      host: 'localhost',
      clientPort: 5173,
      protocol: 'ws',
    },
    proxy: {
      '/api': {
        target: 'http://localhost:4001',
        changeOrigin: true,
        configure: (proxy) => {
          silenceExpectedDevProxyErrors(proxy);
        },
      },
      '/socket.io': {
        target: 'http://localhost:4001',
        ws: true,
        changeOrigin: true,
        configure: (proxy) => {
          silenceExpectedDevProxyErrors(proxy);
        },
      },
    },
  },
});
