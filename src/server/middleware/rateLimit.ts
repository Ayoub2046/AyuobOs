import rateLimit from 'express-rate-limit';

export const apiRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  // Single-user / friends personal OS: generous ceiling to survive normal page loads
  // (dashboard fans out to several endpoints) and dev hot-reloads.
  limit: 2000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  validate: { xForwardedForHeader: false, trustProxy: false },
  message: { success: false, data: null, error: { code: 'RATE_LIMITED', message: 'Too many requests. Please try again shortly.' } },
});

export const writeRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  validate: { xForwardedForHeader: false, trustProxy: false },
  message: { success: false, data: null, error: { code: 'RATE_LIMITED', message: 'Too many writes. Slow down a moment.' } },
});
