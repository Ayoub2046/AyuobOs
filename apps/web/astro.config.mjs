import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import vercel from '@astrojs/vercel/serverless';

// Astro handles routing, layouts, server rendering and page delivery.
// Server output is required for the dynamic /projects/[id] and /tasks/[id] routes.
export default defineConfig({
  integrations: [react()],
  output: 'server',
  adapter: vercel(),
  server: { port: 4321 },
  vite: {
    server: {
      proxy: {
        '/api': {
          target: 'http://localhost:4000',
          changeOrigin: true,
        },
        '/health': {
          target: 'http://localhost:4000',
          changeOrigin: true,
        },
      },
    },
  },
});
