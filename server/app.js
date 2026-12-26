import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import express from 'express';
import cors from 'cors';
import { getDatabaseStatus } from './db.js';

import applicationsRouter from './routes/applications.js';
import eventsRouter from './routes/events.js';
import videoRouter from './routes/video.js';
import ticketsRouter from './routes/tickets.js';
import settingsRouter from './routes/settings.js';
import sponsorsRouter from './routes/sponsors.js';
import { publicRecapRouter, adminRecapRouter } from './routes/recap.js';
import authRouter from './routes/auth.js';

import notFound from './middleware/notFound.js';
import errorHandler from './middleware/errorHandler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distPath = path.resolve(__dirname, '../dist');

const app = express();

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

const LOCAL_DEV_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d+)?$/i;
const HOSTED_PREVIEW_ORIGIN_RE = /^https?:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(vercel\.app|onrender\.com|netlify\.app|pages\.dev|hostingersite\.com)(?::\d+)?$/i;

/**
 * Parses comma-separated origin URLs from env vars and expands www./apex siblings.
 */
function parseConfiguredOrigins(rawValue) {
  if (!rawValue || typeof rawValue !== 'string') {
    return [];
  }

  const origins = new Set();

  for (const part of rawValue.split(',')) {
    const trimmed = part.trim().replace(/\/+$/, '').replace(/\/api$/i, '');
    if (!trimmed) continue;

    const candidates = /^https?:\/\//i.test(trimmed)
      ? [trimmed]
      : [`https://${trimmed}`, `http://${trimmed}`];

    for (const candidate of candidates) {
      try {
        const parsed = new URL(candidate);
        origins.add(parsed.origin);

        if (parsed.hostname.startsWith('www.')) {
          origins.add(`${parsed.protocol}//${parsed.hostname.slice(4)}${parsed.port ? `:${parsed.port}` : ''}`);
        } else if (parsed.hostname.includes('.') && !/^\d+\.\d+\.\d+\.\d+$/.test(parsed.hostname)) {
          origins.add(`${parsed.protocol}//www.${parsed.hostname}${parsed.port ? `:${parsed.port}` : ''}`);
        }
      } catch {
        // Ignore malformed URL entries
      }
    }
  }

  return Array.from(origins);
}

// Apply CORS strictly to API routes so frontend static assets and SPA pages are not processed by CORS
app.use('/api', cors({
  origin: (origin, callback) => {
    // Allow non-browser requests (no origin)
    if (!origin) {
      return callback(null, true);
    }

    const rawFrontendUrl = process.env.FRONTEND_URL?.trim();
    const rawCorsOrigins = process.env.CORS_ORIGINS?.trim();
    const hasConfiguredOrigins = Boolean(rawFrontendUrl || rawCorsOrigins);

    const allowedOrigins = new Set([
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'http://localhost:5000',
      'http://127.0.0.1:5000',
      'https://hohofficial.com',
      'https://www.hohofficial.com',
      ...parseConfiguredOrigins(rawFrontendUrl),
      ...parseConfiguredOrigins(rawCorsOrigins)
    ]);

    if (
      allowedOrigins.has(origin) ||
      LOCAL_DEV_ORIGIN_RE.test(origin) ||
      HOSTED_PREVIEW_ORIGIN_RE.test(origin) ||
      !hasConfiguredOrigins
    ) {
      return callback(null, true);
    }

    console.warn(`[CORS] Blocked origin: ${origin} (FRONTEND_URL=${rawFrontendUrl || 'unset'})`);
    const corsError = new Error('Blocked by CORS policy');
    corsError.status = 403;
    corsError.code = 'CORS_BLOCKED';
    return callback(corsError);
  },
  credentials: true
}));

// API Root Endpoint
app.get('/api', (req, res) => {
  res.status(200).json({
    success: true,
    service: 'House of Humour API',
    database: getDatabaseStatus(),
    endpoints: {
      health: '/api/health',
      events: '/api/events',
      nextEvent: '/api/events/next',
      video: '/api/video',
      tickets: '/api/tickets',
      sponsors: '/api/sponsors',
      recapSeasons: '/api/recap/seasons',
      settings: '/api/settings',
      applications: '/api/applications',
      auth: '/api/auth'
    }
  });
});

// Health Check Endpoint (Section 7)
app.get('/api/health', (req, res) => {
  const dbStatus = getDatabaseStatus();
  if (dbStatus === 'connected') {
    return res.status(200).json({
      success: true,
      server: 'ok',
      database: 'connected'
    });
  } else {
    return res.status(503).json({
      success: false,
      server: 'ok',
      database: 'disconnected',
      code: 'DATABASE_UNAVAILABLE'
    });
  }
});

// Mount Routes (Section 4)
app.use('/api/applications', applicationsRouter);
app.use('/api/events', eventsRouter);
app.use('/api/video', videoRouter);
app.use('/api/tickets', ticketsRouter);
app.use('/api/sponsors', sponsorsRouter);
app.use('/api/recap', publicRecapRouter);
app.use('/api/admin/recap', adminRecapRouter);
app.get('/api/recaps', (req, res) => res.redirect(307, '/api/recap/seasons'));
app.use('/api/settings', settingsRouter);
app.use('/api/auth', authRouter);

// 404 Handler for API endpoints — MUST be mounted before static & SPA fallback
app.use('/api', notFound);

// Serve static assets from production Vite build directory (dist)
app.use(express.static(distPath));

// SPA Fallback: serve index.html for all non-API GET routes to support React Router
app.get('{*splat}', (req, res, next) => {
  if (req.path.startsWith('/api')) {
    return next();
  }

  const indexPath = path.resolve(distPath, 'index.html');
  if (fs.existsSync(indexPath)) {
    return res.sendFile(indexPath);
  }

  if (req.path === '/') {
    return res.status(200).json({
      success: true,
      service: 'House of Humour API',
      status: 'running',
      endpoints: {
        api: '/api',
        health: '/api/health'
      }
    });
  }

  next();
});

// Global Error Handler
app.use(errorHandler);

export default app;
