import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { apiRateLimit } from './middleware/rateLimit.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';
import { apiRouter } from './routes/index.js';
import { loginConfigController } from './controllers/loginConfigController.js';
import { calendarSyncController } from './controllers/calendarSyncController.js';
import { notificationsController } from './controllers/notificationsController.js';
import { asyncHandler } from './middleware/errorHandler.js';
import { AppError } from './utils/response.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  // API JSON must never be served as 304 Not Modified: the browser would get
  // an empty body and treat a valid cached response as a failure.
  app.set('etag', false);
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  const allowedOrigins = env.FRONTEND_URL
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (env.VERCEL_URL) {
    allowedOrigins.push(`https://${env.VERCEL_URL.replace(/^https?:\/\//, '')}`);
  }

  app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: false }));
  app.use(cors((req, callback) => {
    const origin = req.headers.origin;
    const baseOpts = {
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      exposedHeaders: ['X-Ayuob-Motivation'],
      credentials: true,
    };

    // Requests without an Origin header (curl, server-to-server, standard GETs)
    if (!origin) {
      callback(null, { ...baseOpts, origin: true });
      return;
    }

    // Always allow same-origin requests on ANY custom domain (e.g. ayuobos.jsomtech.com)
    const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    if (rawHost) {
      try {
        const originHost = new URL(origin).host.toLowerCase();
        if (originHost === rawHost.toLowerCase()) {
          callback(null, { ...baseOpts, origin: true });
          return;
        }
      } catch {
        // Fall through to explicit allowlist checks
      }
    }

    if (allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
      callback(null, { ...baseOpts, origin: true });
      return;
    }
    if (/^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin)) {
      callback(null, { ...baseOpts, origin: true });
      return;
    }
    if (env.NODE_ENV !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/.test(origin)) {
      callback(null, { ...baseOpts, origin: true });
      return;
    }

    callback(new AppError(`Origin ${origin} not allowed by CORS`, 403, 'CORS_DENIED'));
  }));
  app.use(express.json({ limit: '1mb' }));
  app.use(morgan(env.LOG_LEVEL, { skip: (req) => req.path === '/health' }));

  app.get('/health', (_req, res) => {
    res.json({ success: true, data: { status: 'ok', service: 'ayuob-os', time: new Date().toISOString() }, error: null });
  });

  // Public read-only login screen configuration (no auth required)
  app.get('/api/public/login-config', apiRateLimit, asyncHandler(loginConfigController.getPublic));

  // Public token-authenticated iCalendar (.ics) feed for iPhone, Android, Google Calendar & Outlook
  app.get('/api/public/calendar-feed/:token', apiRateLimit, asyncHandler(calendarSyncController.publicFeed));

  // Scheduled Cron endpoint for automatic background Firebase push reminders (Vercel Cron / CRON_SECRET)
  app.get('/api/cron/notifications', apiRateLimit, asyncHandler(notificationsController.cronDispatch));
  app.post('/api/cron/notifications', apiRateLimit, asyncHandler(notificationsController.cronDispatch));

  app.use('/api', apiRateLimit, apiRouter);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
