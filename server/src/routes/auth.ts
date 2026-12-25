import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { one, query } from '../db.js';
import { asyncHandler, clearAuthCookie, HttpError, optionalAuth, parse, requireAuth, setAuthCookie, signToken } from '../middleware/common.js';
import { sendWelcome } from '../services/email.js';

const router = Router();

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many attempts. Please try again later.' } });

const phone = z.string().trim().regex(/^[+]?[0-9\s-]{8,15}$/, 'Enter a valid phone number');

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(80),
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(100),
  phone: phone.optional().or(z.literal(''))
});

const publicUser = (u: any) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role });

router.post(
  '/register',
  authLimiter,
  asyncHandler(async (req, res) => {
    const d = parse(registerSchema, req.body);
    const exists = await one('SELECT id FROM users WHERE email = $1', [d.email]);
    if (exists) throw new HttpError(409, 'An account with this email already exists. Please sign in.');
    const hash = await bcrypt.hash(d.password, 12);
    const user = await one(
      `INSERT INTO users(email,password_hash,name,phone) VALUES($1,$2,$3,$4) RETURNING id,email,name,phone,role`,
      [d.email, hash, d.name, d.phone || null]
    );
    // Link previous guest orders placed with the same email
    await query('UPDATE orders SET user_id = $1 WHERE user_id IS NULL AND lower(email) = $2', [user!.id, d.email]);
    setAuthCookie(res, signToken(user!));
    void sendWelcome(d.email, d.name);
    res.status(201).json({ user: publicUser(user) });
  })
);

router.post(
  '/login',
  authLimiter,
  asyncHandler(async (req, res) => {
    const d = parse(z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1) }), req.body);
    const user = await one('SELECT * FROM users WHERE email = $1', [d.email]);
    // Compare even when the user is missing so response time does not reveal which emails exist
    const ok = await bcrypt.compare(d.password, user?.password_hash || '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinv');
    if (!user || !ok || !user.is_active) throw new HttpError(401, 'Incorrect email or password');
    setAuthCookie(res, signToken(user));
    res.json({ user: publicUser(user) });
  })
);

router.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

router.get(
  '/me',
  optionalAuth,
  asyncHandler(async (req, res) => {
    // Not an error when signed out – the storefront calls this on every page load
    if (!req.user) return res.json({ user: null });
    const u = await one('SELECT id,email,name,phone,role FROM users WHERE id = $1', [req.user.id]);
    res.json({ user: publicUser(u) });
  })
);

router.patch(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const d = parse(z.object({ name: z.string().trim().min(2).max(80), phone: phone.optional().or(z.literal('')) }), req.body);
    const u = await one('UPDATE users SET name = $2, phone = $3 WHERE id = $1 RETURNING id,email,name,phone,role', [req.user!.id, d.name, d.phone || null]);
    res.json({ user: publicUser(u) });
  })
);

router.post(
  '/change-password',
  requireAuth,
  authLimiter,
  asyncHandler(async (req, res) => {
    const d = parse(z.object({ current: z.string().min(1), next: z.string().min(8).max(100) }), req.body);
    const u = await one('SELECT password_hash FROM users WHERE id = $1', [req.user!.id]);
    if (!u || !(await bcrypt.compare(d.current, u.password_hash))) throw new HttpError(400, 'Your current password is incorrect');
    await query('UPDATE users SET password_hash = $2 WHERE id = $1', [req.user!.id, await bcrypt.hash(d.next, 12)]);
    res.json({ ok: true });
  })
);

export default router;
