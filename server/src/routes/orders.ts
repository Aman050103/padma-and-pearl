import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { one, pool, query, tx } from '../db.js';
import { config, razorpayConfigured } from '../config.js';
import { asyncHandler, HttpError, optionalAuth, parse, requireAuth } from '../middleware/common.js';
import { getSetting } from '../services/settings.js';
import { applyOffer, deliveryEstimate, priceLines, shippingFor } from '../services/pricing.js';
import { cancelOrder, loadOrderWithItems, markOrderPaid, markPaymentFailed, reserveStock, addEvent } from '../services/orders.js';
import { createRazorpayOrder, verifyPaymentSignature } from '../services/razorpay.js';
import { sendOrderConfirmation } from '../services/email.js';
import { addressSchema } from './catalog.js';

const router = Router();

const lookupLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 40, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many lookups. Please try again later.' } });
const orderLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many order attempts. Please try again later.' } });

const lineSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().int().min(1).max(10),
  size: z.string().trim().max(20).nullish(),
  colour: z.string().trim().max(40).nullish()
});

const quoteSchema = z.object({
  items: z.array(lineSchema).min(1).max(30),
  offerCode: z.string().trim().max(40).optional().or(z.literal('')),
  paymentMethod: z.enum(['razorpay', 'cod']).optional()
});

async function computeTotals(db: any, d: z.infer<typeof quoteSchema>, consumeOffer = false) {
  const lines = await priceLines(db, d.items, { lock: consumeOffer });
  const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  const offer = await applyOffer(db, d.offerCode || null, subtotal, { consume: consumeOffer });
  const discount = offer?.discount || 0;
  const shipping = await shippingFor(subtotal - discount);
  const pay: any = await getSetting('payment');
  let codFee = 0;
  if (d.paymentMethod === 'cod') codFee = pay.cod_fee || 0;
  const total = subtotal - discount + shipping + codFee;
  return { lines, subtotal, discount, offer, shipping, codFee, total, pay };
}

router.post(
  '/quote',
  asyncHandler(async (req, res) => {
    const d = parse(quoteSchema, req.body);
    const t = await computeTotals(pool, d);
    res.json({
      subtotal: t.subtotal,
      discount: t.discount,
      offer: t.offer,
      shipping_fee: t.shipping,
      cod_fee: t.codFee,
      total: t.total,
      lines: t.lines.map((l) => ({ productId: l.productId, name: l.name, unitPrice: l.unitPrice, quantity: l.quantity })),
      estimate: await deliveryEstimate()
    });
  })
);

const createSchema = quoteSchema.extend({
  paymentMethod: z.enum(['razorpay', 'cod']),
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  phone: z.string().trim().regex(/^[+]?[0-9\s-]{8,15}$/, 'Enter a valid phone number'),
  addressId: z.string().uuid().optional(),
  address: addressSchema.omit({ is_default: true, label: true }).optional(),
  saveAddress: z.boolean().optional(),
  notes: z.string().trim().max(500).optional().or(z.literal(''))
});

const publicOrder = (o: any) => ({
  id: o.id,
  order_number: o.order_number,
  tracking_token: o.tracking_token,
  email: o.email,
  phone: o.phone,
  shipping_address: o.shipping_address,
  subtotal: o.subtotal,
  discount: o.discount,
  shipping_fee: o.shipping_fee,
  cod_fee: o.cod_fee,
  total: o.total,
  offer_code: o.offer_code,
  payment_method: o.payment_method,
  payment_status: o.payment_status,
  order_status: o.order_status,
  courier_name: o.courier_name,
  tracking_number: o.tracking_number,
  tracking_url: o.tracking_url,
  estimated_delivery: o.estimated_delivery,
  created_at: o.created_at,
  items: o.items,
  events: o.events
});

async function withEvents(order: any) {
  const full: any = await loadOrderWithItems(order.id);
  full.events = await query('SELECT status, note, created_at FROM order_events WHERE order_id = $1 ORDER BY created_at, id', [order.id]);
  return full;
}

router.post(
  '/',
  orderLimiter,
  optionalAuth,
  asyncHandler(async (req, res) => {
    const d = parse(createSchema, req.body);

    // Resolve delivery address
    let address: any = d.address;
    if (d.addressId) {
      if (!req.user) throw new HttpError(401, 'Please sign in to use a saved address');
      const a = await one('SELECT * FROM addresses WHERE id = $1 AND user_id = $2', [d.addressId, req.user.id]);
      if (!a) throw new HttpError(400, 'Delivery address not found');
      address = { full_name: a.full_name, phone: a.phone, line1: a.line1, line2: a.line2, city: a.city, state: a.state, pincode: a.pincode };
    }
    if (!address) throw new HttpError(400, 'Please provide a delivery address');
    address = parse(addressSchema.omit({ is_default: true, label: true }), address);
    address.country = 'India';

    const pay: any = await getSetting('payment');
    if (d.paymentMethod === 'razorpay' && !(razorpayConfigured() && pay.razorpay_enabled)) {
      throw new HttpError(400, 'Online payment is not available right now. Please choose another method.');
    }
    if (d.paymentMethod === 'cod' && !pay.cod_enabled) throw new HttpError(400, 'Cash on Delivery is not available');

    const ship: any = await getSetting('shipping');
    const eta = new Date();
    eta.setDate(eta.getDate() + (ship.estimated_days_max || 10));
    const token = crypto.randomBytes(16).toString('hex');

    const created = await tx(async (db) => {
      const t = await computeTotals(db, d, true);
      if (d.paymentMethod === 'cod' && t.total > pay.cod_max_order && pay.cod_max_order > 0) {
        throw new HttpError(400, `Cash on Delivery is available for orders up to ₹${(pay.cod_max_order / 100).toLocaleString('en-IN')}`);
      }
      const seq = await db.query(`SELECT nextval('order_number_seq') AS n`);
      const orderNumber = `PP${seq.rows[0].n}`;
      const isCod = d.paymentMethod === 'cod';
      const ins = await db.query(
        `INSERT INTO orders(order_number,tracking_token,user_id,email,phone,shipping_address,subtotal,discount,shipping_fee,cod_fee,total,offer_code,
                            payment_method,payment_status,order_status,estimated_delivery,notes)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING *`,
        [orderNumber, token, req.user?.id ?? null, d.email, d.phone, JSON.stringify(address), t.subtotal, t.discount, t.shipping, t.codFee, t.total,
         t.offer?.code ?? null, d.paymentMethod, isCod ? 'cod_pending' : 'pending', isCod ? 'confirmed' : 'pending', eta.toISOString().slice(0, 10), d.notes || null]
      );
      const order = ins.rows[0];
      for (const l of t.lines) {
        await db.query(
          `INSERT INTO order_items(order_id,product_id,name,image_url,size,colour,unit_price,quantity) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
          [order.id, l.productId, l.name, l.imageUrl, l.size, l.colour, l.unitPrice, l.quantity]
        );
      }
      if (!(await reserveStock(db, order.id))) throw new HttpError(409, 'Sorry, one of the items just sold out');
      await addEvent(db, order.id, isCod ? 'confirmed' : 'pending', isCod ? 'Order placed – Cash on Delivery' : 'Order created – awaiting payment');
      return order;
    });

    // Optionally remember the address for signed-in customers
    if (req.user && d.saveAddress && !d.addressId) {
      await query(
        `INSERT INTO addresses(user_id,label,full_name,phone,line1,line2,city,state,pincode,is_default)
         VALUES($1,'Home',$2,$3,$4,$5,$6,$7,$8,NOT EXISTS (SELECT 1 FROM addresses WHERE user_id=$1))`,
        [req.user.id, address.full_name, address.phone, address.line1, address.line2 || null, address.city, address.state, address.pincode]
      );
    }

    if (d.paymentMethod === 'cod') {
      const full: any = await loadOrderWithItems(created.id);
      void sendOrderConfirmation(full);
      return res.status(201).json({ order: publicOrder(await withEvents(created)) });
    }

    // Online payment: create the Razorpay order server-side. Only the public key id is sent to the browser.
    try {
      const rp = await createRazorpayOrder(created.total, created.order_number, { order_number: created.order_number });
      await query('UPDATE orders SET razorpay_order_id = $2 WHERE id = $1', [created.id, rp.id]);
      return res.status(201).json({
        order: publicOrder(await withEvents(created)),
        payment: { keyId: config.razorpay.keyId, razorpayOrderId: rp.id, amount: rp.amount, currency: rp.currency }
      });
    } catch (e) {
      await cancelOrder(created.id, 'Could not start online payment', false);
      throw e;
    }
  })
);

/** Called by the browser after Razorpay checkout succeeds. The signature is verified server-side. */
router.post(
  '/verify-payment',
  orderLimiter,
  asyncHandler(async (req, res) => {
    const d = parse(z.object({ razorpay_order_id: z.string().min(5), razorpay_payment_id: z.string().min(5), razorpay_signature: z.string().min(10) }), req.body);
    if (!verifyPaymentSignature(d.razorpay_order_id, d.razorpay_payment_id, d.razorpay_signature)) {
      await markPaymentFailed(d.razorpay_order_id, 'Payment signature verification failed');
      throw new HttpError(400, 'We could not verify this payment. If money was deducted, it will be refunded or the order confirmed shortly.');
    }
    await markOrderPaid(d.razorpay_order_id, d.razorpay_payment_id);
    const o = await one('SELECT id FROM orders WHERE razorpay_order_id = $1', [d.razorpay_order_id]);
    if (!o) throw new HttpError(404, 'Order not found');
    res.json({ order: publicOrder(await withEvents(o)) });
  })
);

router.post(
  '/payment-failed',
  orderLimiter,
  asyncHandler(async (req, res) => {
    const d = parse(z.object({ razorpay_order_id: z.string().min(5), reason: z.string().max(200).optional() }), req.body);
    await markPaymentFailed(d.razorpay_order_id, d.reason);
    res.json({ ok: true });
  })
);

/** Re-open payment for an unpaid order (e.g. after a failed attempt). */
router.post(
  '/pay-again',
  lookupLimiter,
  asyncHandler(async (req, res) => {
    const d = parse(z.object({ order: z.string().min(3), token: z.string().min(10) }), req.body);
    const o = await one('SELECT * FROM orders WHERE order_number = $1 AND tracking_token = $2', [d.order, d.token]);
    if (!o) throw new HttpError(404, 'Order not found');
    if (o.payment_method !== 'razorpay' || !['pending', 'failed'].includes(o.payment_status) || o.order_status !== 'pending') {
      throw new HttpError(400, 'This order is no longer awaiting payment');
    }
    if (!o.razorpay_order_id) throw new HttpError(400, 'Payment session unavailable');
    res.json({ payment: { keyId: config.razorpay.keyId, razorpayOrderId: o.razorpay_order_id, amount: o.total, currency: 'INR' } });
  })
);

// ---------- Customer order history ----------
router.get(
  '/mine',
  requireAuth,
  asyncHandler(async (req, res) => {
    const orders = await query('SELECT * FROM orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100', [req.user!.id]);
    const out = [];
    for (const o of orders) out.push(publicOrder(await withEvents(o)));
    res.json({ orders: out });
  })
);

/** Guest + signed-in tracking: order number plus either the tracking token (from email) or the order email. */
router.get(
  '/track',
  lookupLimiter,
  asyncHandler(async (req, res) => {
    const d = parse(z.object({ order: z.string().trim().min(3).max(20), token: z.string().optional(), email: z.string().trim().toLowerCase().optional() }), req.query);
    if (!d.token && !d.email) throw new HttpError(400, 'Enter your order number and the email used at checkout');
    const o = await one('SELECT * FROM orders WHERE upper(order_number) = upper($1)', [d.order]);
    const ok = o && ((d.token && d.token === o.tracking_token) || (d.email && d.email === o.email.toLowerCase()));
    if (!ok) throw new HttpError(404, 'We could not find an order matching those details');
    res.json({ order: publicOrder(await withEvents(o)) });
  })
);

router.post(
  '/:orderNumber/cancel',
  optionalAuth,
  lookupLimiter,
  asyncHandler(async (req, res) => {
    const d = parse(z.object({ token: z.string().optional(), reason: z.string().trim().max(300).optional() }), req.body);
    const o = await one('SELECT * FROM orders WHERE order_number = $1', [req.params.orderNumber]);
    const allowed = o && ((req.user && o.user_id === req.user.id) || (d.token && d.token === o.tracking_token));
    if (!allowed) throw new HttpError(404, 'Order not found');
    if (!['pending', 'confirmed'].includes(o.order_status)) {
      throw new HttpError(400, 'This order can no longer be cancelled online. Please contact us.');
    }
    await cancelOrder(o.id, d.reason ? `Cancelled by customer: ${d.reason}` : 'Cancelled by customer');
    res.json({ order: publicOrder(await withEvents(o)) });
  })
);

export default router;
