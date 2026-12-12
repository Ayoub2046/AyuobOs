import { createApp } from './app.js';
import { env, isSupabaseConfigured } from './config/env.js';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`AYUOB OS API listening on http://localhost:${env.PORT}`);
  if (!isSupabaseConfigured) {
    console.warn('Warning: Supabase server credentials are missing. Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and SUPABASE_ANON_KEY.');
  }
});

function shutdown() {
  server.closeAllConnections?.();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 500).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
