import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import vercel from '@astrojs/vercel/serverless';

// Single unified full-stack application: Astro serves all pages & React islands
// plus the embedded Express API under /api/* and /health on the same origin.
export default defineConfig({
  integrations: [react()],
  output: 'server',
  adapter: vercel(),
  server: {
    port: 4321,
    host: true,
  },
});
