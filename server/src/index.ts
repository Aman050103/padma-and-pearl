import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { config } from './config.js';
import { pool } from './db.js';
import { errorHandler, notFound } from './middleware/common.js';
import authRoutes from './routes/auth.js';
import catalogRoutes from './routes/catalog.js';
import contentRoutes from './routes/content.js';
import orderRoutes from './routes/orders.js';
import adminRoutes from './routes/admin.js';
import webhookRoutes from './routes/webhooks.js';
import { expireAbandonedOrders } from './services/orders.js';
import { query } from './db.js';

const app = express();
app.set('trust proxy', 1); // behind a reverse proxy / platform load balancer

app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        'script-src': ["'self'", 'https://checkout.razorpay.com'],
        'frame-src': ["'self'", 'https://api.razorpay.com', 'https://checkout.razorpay.com'],
        'connect-src': ["'self'", 'https://api.razorpay.com', 'https://lumberjack.razorpay.com'],
        'img-src': ["'self'", 'data:', 'https://res.cloudinary.com', 'https:'],
        'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        'font-src': ["'self'", 'https://fonts.gstatic.com', 'data:']
      }
    },
    crossOriginEmbedderPolicy: false
  })
);
app.use(compression());
app.use(cors({ origin: config.clientUrl, credentials: true }));

// Webhooks need the raw body for signature verification, so they are mounted BEFORE express.json()
app.use('/api/webhooks', webhookRoutes);

app.use(express.json({ limit: '200kb' }));
app.use(cookieParser());
app.use('/api', rateLimit({ windowMs: 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false }));

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true });
  } catch {
    res.status(503).json({ ok: false });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', catalogRoutes);
app.use('/api', contentRoutes);
app.use('/api', notFound);

// Uploaded images (local storage driver)
app.use('/uploads', express.static(config.storage.uploadDir, { maxAge: '30d', immutable: true }));

// In production the API server also serves the built storefront (single deployable)
if (fs.existsSync(path.join(config.clientDist, 'index.html'))) {
  app.use(express.static(config.clientDist, { maxAge: '1h', index: false }));
  app.get('/sitemap.xml', async (_req, res) => {
    const products = await query<{ slug: string; updated_at: Date }>('SELECT slug, updated_at FROM products WHERE is_active');
    const cats = await query<{ slug: string }>('SELECT slug FROM categories WHERE is_active');
    const base = config.clientUrl.replace(/\/$/, '');
    const staticPaths = ['', '/shop', '/our-story', '/ajrakh-heritage', '/custom-designs', '/contact', '/collections'];
    const urls = [
      ...staticPaths.map((p) => `<url><loc>${base}${p}</loc></url>`),
      ...cats.map((c) => `<url><loc>${base}/collections/${c.slug}</loc></url>`),
      ...products.map((p) => `<url><loc>${base}/product/${p.slug}</loc><lastmod>${p.updated_at.toISOString().slice(0, 10)}</lastmod></url>`)
    ];
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`);
  });
  app.get('/robots.txt', (_req, res) => {
    res.type('text/plain').send(`User-agent: *\nDisallow: /admin\nDisallow: /account\nDisallow: /checkout\nSitemap: ${config.clientUrl.replace(/\/$/, '')}/sitemap.xml\n`);
  });
  app.get('*', (_req, res) => res.sendFile(path.join(config.clientDist, 'index.html')));
}

app.use(errorHandler);

const server = app.listen(config.port, () => {
  console.log(`Padma & Pearl API listening on http://localhost:${config.port}`);
});

// Release stock held by unpaid online orders
const timer = setInterval(() => expireAbandonedOrders().catch((e) => console.error('[cleanup]', e)), 5 * 60 * 1000);

const shutdown = () => {
  clearInterval(timer);
  server.close(() => pool.end().finally(() => process.exit(0)));
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
