import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { pool, query } from '../db.js';
import { asyncHandler, parse } from '../middleware/common.js';
import { getAllSettings } from '../services/settings.js';
import { applyOffer, deliveryEstimate } from '../services/pricing.js';
import { notifyOwner, esc } from '../services/email.js';
import { razorpayConfigured } from '../config.js';

const router = Router();
const formLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many submissions. Please try again later.' } });

/** Everything the storefront needs for first paint: editable content, banners, categories, featured products. */
router.get(
  '/site',
  asyncHandler(async (_req, res) => {
    const settings = await getAllSettings();
    const banners = await query('SELECT id,title,subtitle,description,image_url,cta_label,cta_link FROM banners WHERE is_active ORDER BY sort_order');
    const estimate = await deliveryEstimate();
    res.json({
      brand: settings.brand,
      hero: settings.hero,
      ajrakh_story: settings.ajrakh_story,
      philosophy: settings.philosophy,
      founder: settings.founder,
      heritage_page: settings.heritage_page,
      about_page: settings.about_page,
      instagram_gallery: settings.instagram_gallery,
      announcement: settings.announcement,
      policies: settings.policies,
      shipping: { ...settings.shipping, estimate },
      payment: {
        razorpay_available: razorpayConfigured() && settings.payment.razorpay_enabled,
        cod_enabled: settings.payment.cod_enabled,
        cod_fee: settings.payment.cod_fee,
        cod_max_order: settings.payment.cod_max_order
      },
      banners
    });
  })
);

router.post(
  '/offers/validate',
  asyncHandler(async (req, res) => {
    const d = parse(z.object({ code: z.string().trim().min(1).max(40), subtotal: z.number().int().min(0) }), req.body);
    const r = await applyOffer(pool, d.code, d.subtotal);
    res.json({ offer: r });
  })
);

router.post(
  '/newsletter',
  formLimiter,
  asyncHandler(async (req, res) => {
    const d = parse(z.object({ email: z.string().trim().toLowerCase().email('Enter a valid email') }), req.body);
    await query('INSERT INTO newsletter_subscribers(email) VALUES($1) ON CONFLICT DO NOTHING', [d.email]);
    res.json({ ok: true });
  })
);

router.post(
  '/contact',
  formLimiter,
  asyncHandler(async (req, res) => {
    const d = parse(
      z.object({
        name: z.string().trim().min(2).max(80),
        email: z.string().trim().toLowerCase().email(),
        phone: z.string().trim().max(20).optional().or(z.literal('')),
        message: z.string().trim().min(5).max(3000)
      }),
      req.body
    );
    await query('INSERT INTO contact_messages(name,email,phone,message) VALUES($1,$2,$3,$4)', [d.name, d.email, d.phone || null, d.message]);
    void notifyOwner('New contact message', `<p><strong>${esc(d.name)}</strong> (${esc(d.email)} ${esc(d.phone)})</p><p>${esc(d.message)}</p>`);
    res.status(201).json({ ok: true });
  })
);

router.post(
  '/custom-requests',
  formLimiter,
  asyncHandler(async (req, res) => {
    const d = parse(
      z.object({
        name: z.string().trim().min(2).max(80),
        email: z.string().trim().toLowerCase().email(),
        phone: z.string().trim().max(20).optional().or(z.literal('')),
        occasion: z.string().trim().max(100).optional().or(z.literal('')),
        budget: z.string().trim().max(60).optional().or(z.literal('')),
        details: z.string().trim().min(10).max(3000)
      }),
      req.body
    );
    await query('INSERT INTO custom_requests(name,email,phone,occasion,budget,details) VALUES($1,$2,$3,$4,$5,$6)', [d.name, d.email, d.phone || null, d.occasion || null, d.budget || null, d.details]);
    void notifyOwner('New custom design enquiry', `<p><strong>${esc(d.name)}</strong> (${esc(d.email)} ${esc(d.phone)})</p><p>Occasion: ${esc(d.occasion)} · Budget: ${esc(d.budget)}</p><p>${esc(d.details)}</p>`);
    res.status(201).json({ ok: true });
  })
);

export default router;
