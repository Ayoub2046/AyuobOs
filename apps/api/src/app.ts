import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { apiRateLimit } from './middleware/rateLimit.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';
import { apiRouter } from './routes/index.js';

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

  app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: false }));
  app.use(cors({
    origin: env.FRONTEND_URL.split(',').map((s) => s.trim()),
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  }));
  app.use(express.json({ limit: '1mb' }));
  app.use(morgan(env.LOG_LEVEL, { skip: (req) => req.path === '/health' }));

  app.get('/health', (_req, res) => {
    res.json({ success: true, data: { status: 'ok', service: 'ayuob-os-api', time: new Date().toISOString() }, error: null });
  });

  app.use('/api', apiRateLimit, apiRouter);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
