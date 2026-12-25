import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { one, pool, query, tx } from '../db.js';
import { asyncHandler, HttpError, parse, requireAdmin, slugify } from '../middleware/common.js';
import { saveImage } from '../services/storage.js';
import { DEFAULT_SETTINGS, getAllSettings, setSetting } from '../services/settings.js';
import { ORDER_STATUSES, addEvent, cancelOrder, loadOrderWithItems } from '../services/orders.js';
import { sendRefundUpdate, sendStatusUpdate } from '../services/email.js';
import { createRefund } from '../services/razorpay.js';
import { createShiprocketOrder, trackAwb } from '../services/shiprocket.js';
import { razorpayConfigured, shiprocketConfigured } from '../config.js';

const router = Router();
router.use(requireAdmin); // every admin endpoint requires an authenticated administrator

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 6 * 1024 * 1024, files: 10 } });

const uuid = z.string().uuid();

// ====================================================================================
// Dashboard & reports
// ====================================================================================
const REVENUE_FILTER = `(payment_status IN ('paid','partially_refunded') OR (payment_method = 'cod' AND order_status = 'delivered')) AND order_status <> 'cancelled'`;

router.get(
  '/stats',
  asyncHandler(async (_req, res) => {
    const totals = await one(
      `SELECT
         COALESCE(sum(total) FILTER (WHERE ${REVENUE_FILTER}), 0)::bigint AS revenue,
         count(*) FILTER (WHERE ${REVENUE_FILTER})::int AS paid_orders,
         count(*)::int AS all_orders,
         count(*) FILTER (WHERE order_status IN ('pending','confirmed','processing'))::int AS open_orders,
         count(*) FILTER (WHERE payment_status = 'refund_pending')::int AS refunds_due
       FROM orders`
    );
    const customers = await one<{ n: number }>(`SELECT count(*)::int AS n FROM users WHERE role = 'customer'`);
    const lowStock = await query(
      `SELECT id, name, stock FROM products WHERE is_active AND NOT made_to_order AND stock <= 3 ORDER BY stock, name LIMIT 10`
    );
    const daily = await query(
      `SELECT to_char(d::date, 'YYYY-MM-DD') AS day,
              COALESCE((SELECT sum(total) FROM orders o WHERE o.created_at::date = d::date AND ${REVENUE_FILTER}), 0)::bigint AS revenue,
              COALESCE((SELECT count(*) FROM orders o WHERE o.created_at::date = d::date), 0)::int AS orders
       FROM generate_series(current_date - interval '29 days', current_date, interval '1 day') d ORDER BY d`
    );
    const top = await query(
      `SELECT oi.name, sum(oi.quantity)::int AS units, sum(oi.quantity * oi.unit_price)::bigint AS revenue
       FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE ${REVENUE_FILTER.replace(/payment_status/g, 'o.payment_status').replace(/payment_method/g, 'o.payment_method').replace(/order_status/g, 'o.order_status')}
       GROUP BY oi.name ORDER BY units DESC LIMIT 5`
    );
    const unread = await one<{ n: number }>(`SELECT (SELECT count(*) FROM contact_messages WHERE NOT is_read) + (SELECT count(*) FROM custom_requests WHERE status = 'new') AS n`);
    res.json({
      totals: { ...totals, customers: customers!.n, unread: Number(unread!.n) },
      lowStock,
      daily,
      top,
      integrations: {
        razorpay: razorpayConfigured(),
        shiprocket: shiprocketConfigured()
      }
    });
  })
);

router.get(
  '/reports/sales',
  asyncHandler(async (req, res) => {
    const d = parse(
      z.object({
        from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        group: z.enum(['day', 'month']).default('day'),
        format: z.enum(['json', 'csv']).default('json')
      }),
      req.query
    );
    const from = d.from || new Date(Date.now() - 29 * 864e5).toISOString().slice(0, 10);
    const to = d.to || new Date().toISOString().slice(0, 10);
    const rows = await query(
      `SELECT to_char(date_trunc($3, created_at), $4) AS period,
              count(*)::int AS orders,
              COALESCE(sum(subtotal),0)::bigint AS subtotal,
              COALESCE(sum(discount),0)::bigint AS discounts,
              COALESCE(sum(shipping_fee),0)::bigint AS shipping,
              COALESCE(sum(total),0)::bigint AS total
       FROM orders WHERE ${REVENUE_FILTER} AND created_at::date BETWEEN $1 AND $2
       GROUP BY 1 ORDER BY 1`,
      [from, to, d.group, d.group === 'day' ? 'YYYY-MM-DD' : 'YYYY-MM']
    );
    if (d.format === 'csv') {
      const csv = ['Period,Orders,Subtotal (INR),Discounts (INR),Shipping (INR),Total (INR)']
        .concat(rows.map((r: any) => [r.period, r.orders, r.subtotal / 100, r.discounts / 100, r.shipping / 100, r.total / 100].join(',')))
        .join('\n');
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="sales-${from}-to-${to}.csv"`);
      return res.send(csv);
    }
    res.json({ from, to, rows });
  })
);

// ====================================================================================
// Products
// ====================================================================================
const productSchema = z
  .object({
    name: z.string().trim().min(2).max(150),
    description: z.string().trim().max(5000).default(''),
    category_id: uuid.nullable().optional(),
    price: z.number().int().min(0),            // paise
    discount_price: z.number().int().min(0).nullable().optional(),
    sizes: z.array(z.string().trim().min(1).max(20)).max(20).default([]),
    colours: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
    fabric: z.string().trim().max(500).default(''),
    care: z.string().trim().max(1000).default(''),
    stock: z.number().int().min(0).max(100000).default(0),
    is_active: z.boolean().default(true),
    is_festive: z.boolean().default(false),
    is_featured: z.boolean().default(false),
    is_sample: z.boolean().default(false),
    made_to_order: z.boolean().default(false)
  })
  .refine((p) => p.discount_price == null || p.discount_price < p.price, { message: 'Discounted price must be lower than the regular price', path: ['discount_price'] })
  .refine((p) => !p.is_active || p.price > 0, { message: 'Set a price above ₹0 before making a product active', path: ['price'] });

const PRODUCT_ADMIN_SELECT = `
  p.*, c.name AS category_name,
  COALESCE((SELECT json_agg(json_build_object('id', i.id, 'url', i.url, 'alt', i.alt, 'is_sample', i.is_sample) ORDER BY i.sort_order, i.id)
            FROM product_images i WHERE i.product_id = p.id), '[]'::json) AS images`;

router.get(
  '/products',
  asyncHandler(async (req, res) => {
    const q = typeof req.query.q === 'string' ? `%${req.query.q.trim()}%` : '%';
    const rows = await query(
      `SELECT ${PRODUCT_ADMIN_SELECT} FROM products p LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.name ILIKE $1 ORDER BY p.created_at DESC LIMIT 500`,
      [q]
    );
    res.json({ products: rows });
  })
);

router.get(
  '/products/:id',
  asyncHandler(async (req, res) => {
    const p = await one(`SELECT ${PRODUCT_ADMIN_SELECT} FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = $1`, [parse(uuid, req.params.id)]);
    if (!p) throw new HttpError(404, 'Product not found');
    res.json({ product: p });
  })
);

async function uniqueSlug(base: string, excludeId?: string) {
  let slug = slugify(base) || 'product';
  let n = 1;
  for (;;) {
    const hit = await one('SELECT id FROM products WHERE slug = $1 AND ($2::uuid IS NULL OR id <> $2)', [slug, excludeId ?? null]);
    if (!hit) return slug;
    slug = `${slugify(base)}-${++n}`;
  }
}

router.post(
  '/products',
  asyncHandler(async (req, res) => {
    const d = parse(productSchema, req.body);
    const slug = await uniqueSlug(d.name);
    const p = await one(
      `INSERT INTO products(slug,name,description,category_id,price,discount_price,sizes,colours,fabric,care,stock,is_active,is_festive,is_featured,is_sample,made_to_order)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING id`,
      [slug, d.name, d.description, d.category_id ?? null, d.price, d.discount_price ?? null, d.sizes, d.colours, d.fabric, d.care, d.stock, d.is_active, d.is_festive, d.is_featured, d.is_sample, d.made_to_order]
    );
    res.status(201).json({ id: p!.id });
  })
);

router.put(
  '/products/:id',
  asyncHandler(async (req, res) => {
    const id = parse(uuid, req.params.id);
    const d = parse(productSchema, req.body);
    const existing = await one<{ name: string; slug: string }>('SELECT name, slug FROM products WHERE id = $1', [id]);
    if (!existing) throw new HttpError(404, 'Product not found');
    const slug = existing.name === d.name ? existing.slug : await uniqueSlug(d.name, id);
    await query(
      `UPDATE products SET slug=$2,name=$3,description=$4,category_id=$5,price=$6,discount_price=$7,sizes=$8,colours=$9,fabric=$10,care=$11,
              stock=$12,is_active=$13,is_festive=$14,is_featured=$15,is_sample=$16,made_to_order=$17,updated_at=now() WHERE id=$1`,
      [id, slug, d.name, d.description, d.category_id ?? null, d.price, d.discount_price ?? null, d.sizes, d.colours, d.fabric, d.care, d.stock, d.is_active, d.is_festive, d.is_featured, d.is_sample, d.made_to_order]
    );
    res.json({ ok: true });
  })
);

/** Quick inline edits from the product list (stock / price / active). */
router.patch(
  '/products/:id',
  asyncHandler(async (req, res) => {
    const id = parse(uuid, req.params.id);
    const d = parse(
      z.object({ stock: z.number().int().min(0).max(100000).optional(), is_active: z.boolean().optional(), price: z.number().int().min(0).optional(), discount_price: z.number().int().min(0).nullable().optional() }),
      req.body
    );
    const sets: string[] = [];
    const params: any[] = [id];
    for (const [k, v] of Object.entries(d)) {
      if (v === undefined) continue;
      params.push(v);
      sets.push(`${k} = $${params.length}`);
    }
    if (!sets.length) return res.json({ ok: true });
    const cur = await one<{ price: number; discount_price: number | null }>('SELECT price, discount_price FROM products WHERE id = $1', [id]);
    if (!cur) throw new HttpError(404, 'Product not found');
    const price = d.price ?? cur.price;
    const disc = d.discount_price === undefined ? cur.discount_price : d.discount_price;
    if (disc != null && disc >= price) throw new HttpError(400, 'Discounted price must be lower than the regular price');
    const willBeActive = d.is_active ?? (await one<{ is_active: boolean }>('SELECT is_active FROM products WHERE id = $1', [id]))!.is_active;
    if (willBeActive && price <= 0) throw new HttpError(400, 'Set a price above ₹0 before making a product active');
    await query(`UPDATE products SET ${sets.join(', ')}, updated_at = now() WHERE id = $1`, params);
    res.json({ ok: true });
  })
);

router.delete(
  '/products/:id',
  asyncHandler(async (req, res) => {
    await query('DELETE FROM products WHERE id = $1', [parse(uuid, req.params.id)]);
    res.json({ ok: true });
  })
);

router.post(
  '/products/:id/images',
  upload.array('images', 10),
  asyncHandler(async (req, res) => {
    const id = parse(uuid, req.params.id);
    const product = await one<{ name: string }>('SELECT name FROM products WHERE id = $1', [id]);
    if (!product) throw new HttpError(404, 'Product not found');
    const files = (req.files as Express.Multer.File[]) || [];
    if (!files.length) throw new HttpError(400, 'No images received');
    const max = await one<{ m: number }>('SELECT COALESCE(max(sort_order),0)::int AS m FROM product_images WHERE product_id = $1', [id]);
    let order = max!.m;
    for (const f of files) {
      const url = await saveImage(f);
      await query('INSERT INTO product_images(product_id,url,alt,is_sample,sort_order) VALUES($1,$2,$3,FALSE,$4)', [id, url, product.name, ++order]);
    }
    res.status(201).json({ ok: true });
  })
);

router.post(
  '/products/:id/images/url',
  asyncHandler(async (req, res) => {
    const id = parse(uuid, req.params.id);
    const d = parse(z.object({ url: z.string().url().startsWith('https://'), alt: z.string().max(200).default('') }), req.body);
    const max = await one<{ m: number }>('SELECT COALESCE(max(sort_order),0)::int AS m FROM product_images WHERE product_id = $1', [id]);
    await query('INSERT INTO product_images(product_id,url,alt,is_sample,sort_order) VALUES($1,$2,$3,FALSE,$4)', [id, d.url, d.alt, max!.m + 1]);
    res.status(201).json({ ok: true });
  })
);

router.put(
  '/products/:id/images/order',
  asyncHandler(async (req, res) => {
    const id = parse(uuid, req.params.id);
    const { ids } = parse(z.object({ ids: z.array(uuid).max(30) }), req.body);
    await tx(async (db) => {
      for (let i = 0; i < ids.length; i++) await db.query('UPDATE product_images SET sort_order = $3 WHERE id = $1 AND product_id = $2', [ids[i], id, i + 1]);
    });
    res.json({ ok: true });
  })
);

router.delete(
  '/products/:id/images/:imageId',
  asyncHandler(async (req, res) => {
    await query('DELETE FROM product_images WHERE id = $1 AND product_id = $2', [parse(uuid, req.params.imageId), parse(uuid, req.params.id)]);
    res.json({ ok: true });
  })
);

/** Generic image upload for banners / categories / founder photo etc. Returns a URL. */
router.post(
  '/upload',
  upload.single('image'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new HttpError(400, 'No image received');
    res.status(201).json({ url: await saveImage(req.file) });
  })
);

// ====================================================================================
// Orders
// ====================================================================================
router.get(
  '/orders',
  asyncHandler(async (req, res) => {
    const f = parse(
      z.object({
        status: z.enum(ORDER_STATUSES).optional(),
        payment: z.string().max(30).optional(),
        q: z.string().trim().max(100).optional(),
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(25)
      }),
      req.query
    );
    const where: string[] = ['TRUE'];
    const params: any[] = [];
    const add = (v: any) => (params.push(v), `$${params.length}`);
    if (f.status) where.push(`order_status = ${add(f.status)}`);
    if (f.payment) where.push(`payment_status = ${add(f.payment)}`);
    if (f.q) {
      const like = add(`%${f.q}%`);
      where.push(`(order_number ILIKE ${like} OR email ILIKE ${like} OR phone ILIKE ${like} OR shipping_address->>'full_name' ILIKE ${like})`);
    }
    const total = (await one<{ n: number }>(`SELECT count(*)::int AS n FROM orders WHERE ${where.join(' AND ')}`, params))!.n;
    const rows = await query(
      `SELECT o.*, (SELECT count(*)::int FROM order_items i WHERE i.order_id = o.id) AS item_count
       FROM orders o WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT ${add(f.limit)} OFFSET ${add((f.page - 1) * f.limit)}`,
      params
    );
    res.json({ orders: rows, total, pages: Math.max(1, Math.ceil(total / f.limit)) });
  })
);

router.get(
  '/orders/:id',
  asyncHandler(async (req, res) => {
    const id = parse(uuid, req.params.id);
    const o: any = await loadOrderWithItems(id);
    if (!o) throw new HttpError(404, 'Order not found');
    o.events = await query('SELECT status, note, created_at FROM order_events WHERE order_id = $1 ORDER BY created_at, id', [id]);
    o.refunds = await query('SELECT * FROM refunds WHERE order_id = $1 ORDER BY created_at', [id]);
    res.json({ order: o });
  })
);

router.patch(
  '/orders/:id/status',
  asyncHandler(async (req, res) => {
    const id = parse(uuid, req.params.id);
    const d = parse(z.object({ status: z.enum(ORDER_STATUSES), note: z.string().trim().max(300).optional() }), req.body);
    const o = await one('SELECT * FROM orders WHERE id = $1', [id]);
    if (!o) throw new HttpError(404, 'Order not found');
    if (o.order_status === d.status) return res.json({ ok: true });

    if (d.status === 'cancelled') {
      await cancelOrder(id, d.note || 'Cancelled by store');
      return res.json({ ok: true });
    }
    if (o.order_status === 'cancelled') throw new HttpError(400, 'A cancelled order cannot be reopened. Ask the customer to place a new order.');

    await tx(async (db) => {
      // Cash on Delivery orders become paid once delivered
      const paymentStatus = d.status === 'delivered' && o.payment_method === 'cod' && o.payment_status === 'cod_pending' ? 'paid' : o.payment_status;
      await db.query('UPDATE orders SET order_status = $2, payment_status = $3, updated_at = now() WHERE id = $1', [id, d.status, paymentStatus]);
      await addEvent(db, id, d.status, d.note);
    });
    void sendStatusUpdate(o, d.status.replace('_', ' '), d.note);
    res.json({ ok: true });
  })
);

router.patch(
  '/orders/:id/shipping',
  asyncHandler(async (req, res) => {
    const id = parse(uuid, req.params.id);
    const d = parse(
      z.object({
        courier_name: z.string().trim().max(80).nullable().optional(),
        tracking_number: z.string().trim().max(80).nullable().optional(),
        tracking_url: z.string().trim().url().max(500).nullable().optional().or(z.literal('')),
        estimated_delivery: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
        markShipped: z.boolean().default(false)
      }),
      req.body
    );
    const o = await one('SELECT * FROM orders WHERE id = $1', [id]);
    if (!o) throw new HttpError(404, 'Order not found');
    await query(
      `UPDATE orders SET courier_name = $2, tracking_number = $3, tracking_url = $4, estimated_delivery = COALESCE($5, estimated_delivery), updated_at = now() WHERE id = $1`,
      [id, d.courier_name || null, d.tracking_number || null, d.tracking_url || null, d.estimated_delivery ?? null]
    );
    if (d.markShipped && !['shipped', 'delivered', 'cancelled'].includes(o.order_status)) {
      await tx(async (db) => {
        await db.query(`UPDATE orders SET order_status = 'shipped' WHERE id = $1`, [id]);
        await addEvent(db, id, 'shipped', `Shipped via ${d.courier_name || 'courier'}${d.tracking_number ? ` – tracking ${d.tracking_number}` : ''}`);
      });
      const url = d.tracking_url ? ` <a href="${d.tracking_url}">Track shipment</a>` : '';
      void sendStatusUpdate(o, 'shipped', `Courier: ${d.courier_name || '—'} · Tracking: ${d.tracking_number || '—'}.${url}`);
    }
    res.json({ ok: true });
  })
);

router.post(
  '/orders/:id/shiprocket',
  asyncHandler(async (req, res) => {
    const id = parse(uuid, req.params.id);
    const o: any = await loadOrderWithItems(id);
    if (!o) throw new HttpError(404, 'Order not found');
    const result = await createShiprocketOrder({
      order_number: o.order_number,
      created_at: new Date(o.created_at),
      email: o.email,
      phone: o.phone,
      payment_method: o.payment_method,
      subtotal: o.subtotal,
      shipping_address: o.shipping_address,
      items: o.items
    });
    await query('UPDATE orders SET shiprocket_order_id = $2 WHERE id = $1', [id, String(result.order_id ?? '')]);
    await addEvent(pool, id, 'processing', 'Order pushed to Shiprocket');
    res.json({ ok: true, shiprocket: { order_id: result.order_id, shipment_id: result.shipment_id } });
  })
);

router.get(
  '/orders/:id/courier-tracking',
  asyncHandler(async (req, res) => {
    const o = await one('SELECT tracking_number FROM orders WHERE id = $1', [parse(uuid, req.params.id)]);
    if (!o?.tracking_number) throw new HttpError(400, 'No tracking number on this order');
    res.json(await trackAwb(o.tracking_number));
  })
);

// ---------- Refunds ----------
router.post(
  '/orders/:id/refunds',
  asyncHandler(async (req, res) => {
    const id = parse(uuid, req.params.id);
    const d = parse(
      z.object({ amount: z.number().int().min(100), reason: z.string().trim().max(300).optional(), method: z.enum(['razorpay', 'manual']) }),
      req.body
    );
    const o = await one('SELECT * FROM orders WHERE id = $1', [id]);
    if (!o) throw new HttpError(404, 'Order not found');
    if (!['paid', 'partially_refunded', 'refund_pending'].includes(o.payment_status)) throw new HttpError(400, 'Only paid orders can be refunded');
    const already = await one<{ n: number }>(`SELECT COALESCE(sum(amount),0)::int AS n FROM refunds WHERE order_id = $1 AND status IN ('pending','processed','manual')`, [id]);
    if (d.amount + already!.n > o.total) throw new HttpError(400, `Refund exceeds the order total. Already refunded or pending: ₹${(already!.n / 100).toLocaleString('en-IN')}`);

    let status: 'pending' | 'processed' | 'manual' = 'manual';
    let rpId: string | null = null;
    if (d.method === 'razorpay') {
      if (o.payment_method !== 'razorpay' || !o.razorpay_payment_id) throw new HttpError(400, 'This order was not paid through Razorpay. Record a manual refund instead.');
      const r = await createRefund(o.razorpay_payment_id, d.amount, { order_number: o.order_number });
      rpId = r.id;
      status = r.status === 'processed' ? 'processed' : 'pending';
    }
    await tx(async (db) => {
      await db.query('INSERT INTO refunds(order_id,amount,reason,status,razorpay_refund_id) VALUES($1,$2,$3,$4,$5)', [id, d.amount, d.reason ?? null, status, rpId]);
      const settled = d.method === 'manual' || status === 'processed';
      const newTotalRefunded = already!.n + d.amount;
      const payment = settled ? (newTotalRefunded >= o.total ? 'refunded' : 'partially_refunded') : 'refund_pending';
      await db.query('UPDATE orders SET payment_status = $2, updated_at = now() WHERE id = $1', [id, payment]);
      await addEvent(db, id, `refund_${status}`, `Refund of ₹${(d.amount / 100).toLocaleString('en-IN')} ${d.method === 'manual' ? 'recorded manually' : 'initiated via Razorpay'}`);
    });
    void sendRefundUpdate(o, d.amount, status === 'pending' ? 'being processed' : 'processed');
    res.status(201).json({ ok: true, status });
  })
);

router.patch(
  '/refunds/:id',
  asyncHandler(async (req, res) => {
    const id = parse(uuid, req.params.id);
    const d = parse(z.object({ status: z.enum(['pending', 'processed', 'failed', 'manual']) }), req.body);
    const r = await one<{ order_id: string }>('UPDATE refunds SET status = $2 WHERE id = $1 RETURNING order_id', [id, d.status]);
    if (!r) throw new HttpError(404, 'Refund not found');
    const o = await one<{ total: number }>('SELECT total FROM orders WHERE id = $1', [r.order_id]);
    const done = await one<{ n: number }>(`SELECT COALESCE(sum(amount),0)::int AS n FROM refunds WHERE order_id = $1 AND status IN ('processed','manual')`, [r.order_id]);
    const pending = await one<{ n: number }>(`SELECT count(*)::int AS n FROM refunds WHERE order_id = $1 AND status = 'pending'`, [r.order_id]);
    const payment = pending!.n > 0 ? 'refund_pending' : done!.n >= o!.total ? 'refunded' : done!.n > 0 ? 'partially_refunded' : 'paid';
    await query('UPDATE orders SET payment_status = $2, updated_at = now() WHERE id = $1', [r.order_id, payment]);
    res.json({ ok: true });
  })
);

// ====================================================================================
// Customers
// ====================================================================================
router.get(
  '/customers',
  asyncHandler(async (req, res) => {
    const q = typeof req.query.q === 'string' ? `%${req.query.q.trim()}%` : '%';
    const rows = await query(
      `SELECT u.id, u.name, u.email, u.phone, u.is_active, u.created_at,
              (SELECT count(*)::int FROM orders o WHERE o.user_id = u.id) AS order_count,
              COALESCE((SELECT sum(total) FROM orders o WHERE o.user_id = u.id AND ${REVENUE_FILTER.replace(/payment_status/g, 'o.payment_status').replace(/payment_method/g, 'o.payment_method').replace(/order_status/g, 'o.order_status')}), 0)::bigint AS total_spent
       FROM users u WHERE u.role = 'customer' AND (u.name ILIKE $1 OR u.email ILIKE $1) ORDER BY u.created_at DESC LIMIT 500`,
      [q]
    );
    res.json({ customers: rows });
  })
);

router.get(
  '/customers/:id',
  asyncHandler(async (req, res) => {
    const id = parse(uuid, req.params.id);
    const c = await one('SELECT id,name,email,phone,is_active,created_at FROM users WHERE id = $1 AND role = $2', [id, 'customer']);
    if (!c) throw new HttpError(404, 'Customer not found');
    const orders = await query('SELECT id, order_number, total, order_status, payment_status, created_at FROM orders WHERE user_id = $1 ORDER BY created_at DESC', [id]);
    const addresses = await query('SELECT * FROM addresses WHERE user_id = $1', [id]);
    res.json({ customer: c, orders, addresses });
  })
);

router.patch(
  '/customers/:id',
  asyncHandler(async (req, res) => {
    const d = parse(z.object({ is_active: z.boolean() }), req.body);
    await query(`UPDATE users SET is_active = $2 WHERE id = $1 AND role = 'customer'`, [parse(uuid, req.params.id), d.is_active]);
    res.json({ ok: true });
  })
);

// ====================================================================================
// Website content: banners, categories (featured collections), offers, settings
// ====================================================================================
const bannerSchema = z.object({
  title: z.string().trim().min(1).max(120),
  subtitle: z.string().trim().max(200).nullish(),
  description: z.string().trim().max(500).nullish(),
  image_url: z.string().trim().max(500).nullish(),
  cta_label: z.string().trim().max(60).nullish(),
  cta_link: z.string().trim().max(300).nullish(),
  sort_order: z.number().int().default(0),
  is_active: z.boolean().default(true)
});

router.get('/banners', asyncHandler(async (_req, res) => res.json({ banners: await query('SELECT * FROM banners ORDER BY sort_order') })));
router.post('/banners', asyncHandler(async (req, res) => {
  const d = parse(bannerSchema, req.body);
  const b = await one(`INSERT INTO banners(title,subtitle,description,image_url,cta_label,cta_link,sort_order,is_active) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [d.title, d.subtitle ?? null, d.description ?? null, d.image_url ?? null, d.cta_label ?? null, d.cta_link ?? null, d.sort_order, d.is_active]);
  res.status(201).json({ banner: b });
}));
router.put('/banners/:id', asyncHandler(async (req, res) => {
  const d = parse(bannerSchema, req.body);
  const b = await one(`UPDATE banners SET title=$2,subtitle=$3,description=$4,image_url=$5,cta_label=$6,cta_link=$7,sort_order=$8,is_active=$9 WHERE id=$1 RETURNING *`,
    [parse(uuid, req.params.id), d.title, d.subtitle ?? null, d.description ?? null, d.image_url ?? null, d.cta_label ?? null, d.cta_link ?? null, d.sort_order, d.is_active]);
  if (!b) throw new HttpError(404, 'Banner not found');
  res.json({ banner: b });
}));
router.delete('/banners/:id', asyncHandler(async (req, res) => { await query('DELETE FROM banners WHERE id = $1', [parse(uuid, req.params.id)]); res.json({ ok: true }); }));

const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).nullish(),
  image_url: z.string().trim().max(500).nullish(),
  sort_order: z.number().int().default(0),
  is_active: z.boolean().default(true),
  is_featured: z.boolean().default(true)
});

router.get('/categories', asyncHandler(async (_req, res) => res.json({ categories: await query('SELECT * FROM categories ORDER BY sort_order, name') })));
router.post('/categories', asyncHandler(async (req, res) => {
  const d = parse(categorySchema, req.body);
  const c = await one(`INSERT INTO categories(slug,name,description,image_url,sort_order,is_active,is_featured) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [slugify(d.name), d.name, d.description ?? null, d.image_url ?? null, d.sort_order, d.is_active, d.is_featured]);
  res.status(201).json({ category: c });
}));
router.put('/categories/:id', asyncHandler(async (req, res) => {
  const d = parse(categorySchema, req.body);
  const c = await one(`UPDATE categories SET name=$2,description=$3,image_url=$4,sort_order=$5,is_active=$6,is_featured=$7 WHERE id=$1 RETURNING *`,
    [parse(uuid, req.params.id), d.name, d.description ?? null, d.image_url ?? null, d.sort_order, d.is_active, d.is_featured]);
  if (!c) throw new HttpError(404, 'Category not found');
  res.json({ category: c });
}));
router.delete('/categories/:id', asyncHandler(async (req, res) => { await query('DELETE FROM categories WHERE id = $1', [parse(uuid, req.params.id)]); res.json({ ok: true }); }));

const offerSchema = z.object({
  code: z.string().trim().min(3).max(30).regex(/^[A-Za-z0-9_-]+$/, 'Letters, numbers, - and _ only').transform((s) => s.toUpperCase()),
  description: z.string().trim().max(200).default(''),
  type: z.enum(['percent', 'flat']),
  value: z.number().int().min(1),
  min_order: z.number().int().min(0).default(0),
  max_discount: z.number().int().min(0).nullish(),
  starts_at: z.string().nullish(),
  ends_at: z.string().nullish(),
  usage_limit: z.number().int().min(1).nullish(),
  is_active: z.boolean().default(true)
}).refine((o) => o.type !== 'percent' || o.value <= 100, { message: 'Percentage cannot exceed 100', path: ['value'] });

router.get('/offers', asyncHandler(async (_req, res) => res.json({ offers: await query('SELECT * FROM offers ORDER BY code') })));
router.post('/offers', asyncHandler(async (req, res) => {
  const d = parse(offerSchema, req.body);
  const o = await one(`INSERT INTO offers(code,description,type,value,min_order,max_discount,starts_at,ends_at,usage_limit,is_active) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [d.code, d.description, d.type, d.value, d.min_order, d.max_discount || null, d.starts_at || null, d.ends_at || null, d.usage_limit ?? null, d.is_active]);
  res.status(201).json({ offer: o });
}));
router.put('/offers/:id', asyncHandler(async (req, res) => {
  const d = parse(offerSchema, req.body);
  const o = await one(`UPDATE offers SET code=$2,description=$3,type=$4,value=$5,min_order=$6,max_discount=$7,starts_at=$8,ends_at=$9,usage_limit=$10,is_active=$11 WHERE id=$1 RETURNING *`,
    [parse(uuid, req.params.id), d.code, d.description, d.type, d.value, d.min_order, d.max_discount || null, d.starts_at || null, d.ends_at || null, d.usage_limit ?? null, d.is_active]);
  if (!o) throw new HttpError(404, 'Offer not found');
  res.json({ offer: o });
}));
router.delete('/offers/:id', asyncHandler(async (req, res) => { await query('DELETE FROM offers WHERE id = $1', [parse(uuid, req.params.id)]); res.json({ ok: true }); }));

router.get('/settings', asyncHandler(async (_req, res) => res.json({ settings: await getAllSettings() })));

const settingValidators: Record<string, z.ZodTypeAny> = {
  shipping: z.object({
    flat_rate: z.number().int().min(0),
    free_above: z.number().int().min(0),
    estimated_days_min: z.number().int().min(0).max(60),
    estimated_days_max: z.number().int().min(0).max(90),
    dispatch_hours: z.number().int().min(1).max(720).default(24),
    return_days: z.number().int().min(0).max(90).default(7),
    ships_to: z.string().max(100),
    shiprocket_enabled: z.boolean()
  }),
  payment: z.object({
    razorpay_enabled: z.boolean(),
    cod_enabled: z.boolean(),
    cod_fee: z.number().int().min(0),
    cod_max_order: z.number().int().min(0)
  })
};

router.put(
  '/settings/:key',
  asyncHandler(async (req, res) => {
    const key = req.params.key;
    if (!(key in DEFAULT_SETTINGS)) throw new HttpError(400, 'Unknown setting');
    const value = settingValidators[key] ? settingValidators[key].parse(req.body) : req.body;
    if (value === null || typeof value !== 'object') throw new HttpError(400, 'Invalid value');
    if (JSON.stringify(value).length > 60000) throw new HttpError(400, 'Content is too long');
    await setSetting(key, value);
    res.json({ ok: true });
  })
);

// ====================================================================================
// Inbox: contact messages, custom design enquiries, newsletter
// ====================================================================================
router.get('/messages', asyncHandler(async (_req, res) => res.json({
  messages: await query('SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 200'),
  customRequests: await query('SELECT * FROM custom_requests ORDER BY created_at DESC LIMIT 200')
})));
router.patch('/messages/:id', asyncHandler(async (req, res) => { await query('UPDATE contact_messages SET is_read = TRUE WHERE id = $1', [parse(uuid, req.params.id)]); res.json({ ok: true }); }));
router.patch('/custom-requests/:id', asyncHandler(async (req, res) => {
  const d = parse(z.object({ status: z.enum(['new', 'in_progress', 'quoted', 'closed']) }), req.body);
  await query('UPDATE custom_requests SET status = $2 WHERE id = $1', [parse(uuid, req.params.id), d.status]);
  res.json({ ok: true });
}));
router.get('/newsletter', asyncHandler(async (_req, res) => res.json({ subscribers: await query('SELECT email, created_at FROM newsletter_subscribers ORDER BY created_at DESC') })));

export default router;
