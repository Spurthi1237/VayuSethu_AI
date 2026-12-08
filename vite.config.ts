import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { app } from './server/app.js';

function attachApiMiddleware(server: {
  middlewares: {
    use: (
      handler: (
        req: import('node:http').IncomingMessage,
        res: import('node:http').ServerResponse,
        next: (err?: unknown) => void
      ) => void
    ) => void;
  };
}) {
  server.middlewares.use((req, res, next) => {
    if (req.url && req.url.startsWith('/api')) {
      app(req, res, next);
      return;
    }
    next();
  });
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'vayu-backend-api',
      configureServer(server) {
        attachApiMiddleware(server);
      },
      configurePreviewServer(server) {
        attachApiMiddleware(server);
      },
    },
  ],
  server: {
    host: true,
    port: 5173,
  },
  preview: {
    host: true,
    port: 4173,
  },
});
