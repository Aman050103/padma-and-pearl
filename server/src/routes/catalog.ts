import { Router } from 'express';
import { z } from 'zod';
import { one, query } from '../db.js';
import { asyncHandler, HttpError, parse, requireAuth } from '../middleware/common.js';

const router = Router();

const PRODUCT_SELECT = `
  p.id, p.slug, p.name, p.description, p.price, p.discount_price, p.sizes, p.colours, p.fabric, p.care,
  p.stock, p.is_active, p.is_festive, p.is_featured, p.is_sample, p.made_to_order, p.popularity, p.created_at,
  c.slug AS category_slug, c.name AS category_name,
  COALESCE((SELECT json_agg(json_build_object('id', i.id, 'url', i.url, 'alt', i.alt, 'is_sample', i.is_sample) ORDER BY i.sort_order, i.id)
            FROM product_images i WHERE i.product_id = p.id), '[]'::json) AS images`;

router.get(
  '/categories',
  asyncHandler(async (_req, res) => {
    const rows = await query(
      `SELECT c.id, c.slug, c.name, c.description, c.image_url, c.sort_order, c.is_featured,
              (SELECT count(*)::int FROM products p WHERE p.category_id = c.id AND p.is_active) AS product_count
       FROM categories c WHERE c.is_active ORDER BY c.sort_order, c.name`
    );
    res.json({ categories: rows });
  })
);

const listSchema = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().max(80).optional(),
  festive: z.enum(['true', 'false']).optional(),
  featured: z.enum(['true', 'false']).optional(),
  inStock: z.enum(['true', 'false']).optional(),
  minPrice: z.coerce.number().int().min(0).optional(), // rupees
  maxPrice: z.coerce.number().int().min(0).optional(),
  sort: z.enum(['popular', 'newest', 'price_asc', 'price_desc']).default('popular'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(48).default(12)
});

router.get(
  '/products',
  asyncHandler(async (req, res) => {
    const f = parse(listSchema, req.query);
    const where: string[] = ['p.is_active = TRUE'];
    const params: any[] = [];
    const add = (v: any) => (params.push(v), `$${params.length}`);

    if (f.q) {
      const like = add(`%${f.q.replace(/[%_\\]/g, '\\$&')}%`);
      where.push(`(p.name ILIKE ${like} OR p.description ILIKE ${like} OR p.fabric ILIKE ${like} OR c.name ILIKE ${like})`);
    }
    if (f.category) where.push(`c.slug = ${add(f.category)}`);
    if (f.festive === 'true') where.push('p.is_festive = TRUE');
    if (f.featured === 'true') where.push('p.is_featured = TRUE');
    if (f.inStock === 'true') where.push('(p.stock > 0 OR p.made_to_order)');
    const eff = 'COALESCE(p.discount_price, p.price)';
    if (f.minPrice != null) where.push(`${eff} >= ${add(f.minPrice * 100)}`);
    if (f.maxPrice != null) where.push(`${eff} <= ${add(f.maxPrice * 100)}`);

    const order = {
      popular: 'p.popularity DESC, p.created_at DESC',
      newest: 'p.created_at DESC',
      price_asc: `${eff} ASC, p.created_at DESC`,
      price_desc: `${eff} DESC, p.created_at DESC`
    }[f.sort];

    const from = `FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE ${where.join(' AND ')}`;
    const total = (await one<{ n: number }>(`SELECT count(*)::int AS n ${from}`, params))!.n;
    const rows = await query(
      `SELECT ${PRODUCT_SELECT} ${from} ORDER BY ${order} LIMIT ${add(f.limit)} OFFSET ${add((f.page - 1) * f.limit)}`,
      params
    );
    res.json({ products: rows, total, page: f.page, pages: Math.max(1, Math.ceil(total / f.limit)) });
  })
);

router.get(
  '/products/:slug',
  asyncHandler(async (req, res) => {
    const p = await one(
      `SELECT ${PRODUCT_SELECT} FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.slug = $1 AND p.is_active`,
      [req.params.slug]
    );
    if (!p) throw new HttpError(404, 'Product not found');
    const related = await query(
      `SELECT ${PRODUCT_SELECT} FROM products p LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.is_active AND p.id <> $1 AND p.category_id = (SELECT category_id FROM products WHERE id = $1)
       ORDER BY p.popularity DESC LIMIT 4`,
      [p.id]
    );
    res.json({ product: p, related });
  })
);

/** Resolve cart lines to live product data (used by the cart page so prices/stock are always fresh). */
router.post(
  '/products/lookup',
  asyncHandler(async (req, res) => {
    const { ids } = parse(z.object({ ids: z.array(z.string().uuid()).max(50) }), req.body);
    if (!ids.length) return res.json({ products: [] });
    const rows = await query(
      `SELECT ${PRODUCT_SELECT} FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = ANY($1::uuid[])`,
      [ids]
    );
    res.json({ products: rows });
  })
);

// ---------- Wishlist ----------
router.get(
  '/wishlist',
  requireAuth,
  asyncHandler(async (req, res) => {
    const rows = await query(
      `SELECT ${PRODUCT_SELECT} FROM wishlist_items w JOIN products p ON p.id = w.product_id
       LEFT JOIN categories c ON c.id = p.category_id WHERE w.user_id = $1 AND p.is_active ORDER BY w.created_at DESC`,
      [req.user!.id]
    );
    res.json({ products: rows });
  })
);

router.put(
  '/wishlist/:productId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parse(z.string().uuid(), req.params.productId);
    await query('INSERT INTO wishlist_items(user_id,product_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [req.user!.id, id]);
    res.json({ ok: true });
  })
);

router.delete(
  '/wishlist/:productId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parse(z.string().uuid(), req.params.productId);
    await query('DELETE FROM wishlist_items WHERE user_id = $1 AND product_id = $2', [req.user!.id, id]);
    res.json({ ok: true });
  })
);

// ---------- Addresses ----------
const addressSchema = z.object({
  label: z.string().trim().max(30).default('Home'),
  full_name: z.string().trim().min(2).max(80),
  phone: z.string().trim().regex(/^[+]?[0-9\s-]{8,15}$/, 'Enter a valid phone number'),
  line1: z.string().trim().min(3).max(150),
  line2: z.string().trim().max(150).nullish().or(z.literal('')),
  city: z.string().trim().min(2).max(60),
  state: z.string().trim().min(2).max(60),
  pincode: z.string().trim().regex(/^[1-9][0-9]{5}$/, 'Enter a valid 6-digit PIN code'),
  is_default: z.boolean().default(false)
});
export { addressSchema };

router.get(
  '/addresses',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json({ addresses: await query('SELECT * FROM addresses WHERE user_id = $1 ORDER BY is_default DESC, created_at DESC', [req.user!.id]) });
  })
);

router.post(
  '/addresses',
  requireAuth,
  asyncHandler(async (req, res) => {
    const d = parse(addressSchema, req.body);
    const count = await one<{ n: number }>('SELECT count(*)::int AS n FROM addresses WHERE user_id = $1', [req.user!.id]);
    if (count!.n >= 10) throw new HttpError(400, 'You can save up to 10 addresses');
    const makeDefault = d.is_default || count!.n === 0;
    if (makeDefault) await query('UPDATE addresses SET is_default = FALSE WHERE user_id = $1', [req.user!.id]);
    const a = await one(
      `INSERT INTO addresses(user_id,label,full_name,phone,line1,line2,city,state,pincode,is_default) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [req.user!.id, d.label, d.full_name, d.phone, d.line1, d.line2 || null, d.city, d.state, d.pincode, makeDefault]
    );
    res.status(201).json({ address: a });
  })
);

router.put(
  '/addresses/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parse(z.string().uuid(), req.params.id);
    const d = parse(addressSchema, req.body);
    if (d.is_default) await query('UPDATE addresses SET is_default = FALSE WHERE user_id = $1', [req.user!.id]);
    const a = await one(
      `UPDATE addresses SET label=$3, full_name=$4, phone=$5, line1=$6, line2=$7, city=$8, state=$9, pincode=$10, is_default=$11
       WHERE id=$1 AND user_id=$2 RETURNING *`,
      [id, req.user!.id, d.label, d.full_name, d.phone, d.line1, d.line2 || null, d.city, d.state, d.pincode, d.is_default]
    );
    if (!a) throw new HttpError(404, 'Address not found');
    res.json({ address: a });
  })
);

router.delete(
  '/addresses/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const id = parse(z.string().uuid(), req.params.id);
    await query('DELETE FROM addresses WHERE id = $1 AND user_id = $2', [id, req.user!.id]);
    res.json({ ok: true });
  })
);

export default router;
