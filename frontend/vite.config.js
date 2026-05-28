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
