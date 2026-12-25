import type { PoolClient } from 'pg';
import { pool, tx, query, one } from '../db.js';
import { sendOrderConfirmation, sendStatusUpdate } from './email.js';

export const ORDER_STATUSES = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'return_requested', 'returned'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export async function addEvent(db: Pick<PoolClient, 'query'>, orderId: string, status: string, note?: string) {
  await db.query('INSERT INTO order_events(order_id,status,note) VALUES($1,$2,$3)', [orderId, status, note ?? null]);
}

export async function loadOrderWithItems(orderId: string) {
  const order = await one('SELECT * FROM orders WHERE id = $1', [orderId]);
  if (!order) return null;
  const items = await query('SELECT * FROM order_items WHERE order_id = $1 ORDER BY id', [orderId]);
  return { ...order, items };
}

/** Marks an order as paid (idempotent – safe to call from both the browser callback and the webhook). */
export async function markOrderPaid(razorpayOrderId: string, paymentId: string): Promise<{ changed: boolean; orderId?: string }> {
  const result = await tx(async (db) => {
    const { rows } = await db.query('SELECT * FROM orders WHERE razorpay_order_id = $1 FOR UPDATE', [razorpayOrderId]);
    const o = rows[0];
    if (!o) return { changed: false };
    if (o.payment_status === 'paid' || o.payment_status === 'refunded' || o.payment_status === 'partially_refunded' || o.payment_status === 'refund_pending') {
      return { changed: false, orderId: o.id };
    }
    // If the order was auto-cancelled (abandoned) but money arrived, re-reserve stock when possible; otherwise flag for manual review.
    let note = 'Payment received via Razorpay';
    let newStatus = 'confirmed';
    if (o.order_status === 'cancelled') {
      const ok = await reserveStock(db, o.id);
      if (ok) {
        await db.query('UPDATE orders SET stock_restored = FALSE WHERE id = $1', [o.id]);
        note = 'Payment received after the order had lapsed; stock re-reserved';
      } else {
        newStatus = 'cancelled';
        note = 'Payment received after the order lapsed and stock is no longer available – refund required';
      }
    }
    await db.query(
      `UPDATE orders SET payment_status = $2, order_status = $3, razorpay_payment_id = $4, updated_at = now() WHERE id = $1`,
      [o.id, newStatus === 'cancelled' ? 'refund_pending' : 'paid', newStatus, paymentId]
    );
    await addEvent(db, o.id, newStatus, note);
    return { changed: true, orderId: o.id as string };
  });

  if (result.changed && result.orderId) {
    const full: any = await loadOrderWithItems(result.orderId);
    if (full && full.order_status !== 'cancelled') await sendOrderConfirmation(full);
  }
  return result;
}

export async function markPaymentFailed(razorpayOrderId: string, reason?: string) {
  await tx(async (db) => {
    const { rows } = await db.query('SELECT id, payment_status FROM orders WHERE razorpay_order_id = $1 FOR UPDATE', [razorpayOrderId]);
    const o = rows[0];
    if (!o || o.payment_status !== 'pending') return;
    await db.query(`UPDATE orders SET payment_status = 'failed', updated_at = now() WHERE id = $1`, [o.id]);
    await addEvent(db, o.id, 'payment_failed', reason || 'Payment attempt failed');
  });
}

/** Decrements stock for every non-made-to-order item. Returns false if any item cannot be fulfilled. */
export async function reserveStock(db: Pick<PoolClient, 'query'>, orderId: string): Promise<boolean> {
  const { rows: items } = await db.query(
    `SELECT oi.product_id, sum(oi.quantity)::int AS qty
     FROM order_items oi WHERE oi.order_id = $1 AND oi.product_id IS NOT NULL GROUP BY oi.product_id ORDER BY oi.product_id`,
    [orderId]
  );
  // Lock rows in a stable order (avoids deadlocks between concurrent orders), check everything first, then decrement.
  const locked: { id: string; qty: number; made: boolean }[] = [];
  for (const it of items) {
    const { rows } = await db.query('SELECT stock, made_to_order FROM products WHERE id = $1 FOR UPDATE', [it.product_id]);
    const p = rows[0];
    if (!p) return false;
    if (!p.made_to_order && p.stock < it.qty) return false;
    locked.push({ id: it.product_id, qty: it.qty, made: p.made_to_order });
  }
  for (const l of locked) {
    if (!l.made) await db.query('UPDATE products SET stock = stock - $2, popularity = popularity + $2 WHERE id = $1', [l.id, l.qty]);
  }
  return true;
}

export async function restoreStock(db: Pick<PoolClient, 'query'>, orderId: string) {
  const { rows } = await db.query('SELECT stock_restored FROM orders WHERE id = $1 FOR UPDATE', [orderId]);
  if (!rows[0] || rows[0].stock_restored) return;
  await db.query(
    `UPDATE products p SET stock = p.stock + s.qty
     FROM (SELECT oi.product_id, sum(oi.quantity)::int AS qty FROM order_items oi WHERE oi.order_id = $1 AND oi.product_id IS NOT NULL GROUP BY oi.product_id) s
     WHERE p.id = s.product_id AND p.made_to_order = FALSE`,
    [orderId]
  );
  await db.query('UPDATE orders SET stock_restored = TRUE WHERE id = $1', [orderId]);
}

/** Cancels an order and returns its stock. Paid orders move to refund_pending so the owner can issue the refund. */
export async function cancelOrder(orderId: string, reason: string, notify = true): Promise<void> {
  await tx(async (db) => {
    const { rows } = await db.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [orderId]);
    const o = rows[0];
    if (!o || o.order_status === 'cancelled') return;
    const paid = o.payment_status === 'paid';
    await db.query(
      `UPDATE orders SET order_status = 'cancelled', payment_status = $2, updated_at = now() WHERE id = $1`,
      [orderId, paid ? 'refund_pending' : o.payment_status === 'cod_pending' ? 'failed' : o.payment_status]
    );
    await restoreStock(db, orderId);
    await addEvent(db, orderId, 'cancelled', reason);
  });
  if (notify) {
    const o: any = await one('SELECT order_number, email, tracking_token FROM orders WHERE id = $1', [orderId]);
    if (o) await sendStatusUpdate(o, 'cancelled', reason);
  }
}

/** Cancels unpaid online orders left open for more than 30 minutes and returns their stock. */
export async function expireAbandonedOrders() {
  const rows = await query<{ id: string }>(
    `SELECT id FROM orders WHERE payment_method = 'razorpay' AND payment_status IN ('pending','failed')
       AND order_status = 'pending' AND created_at < now() - interval '30 minutes'`
  );
  for (const r of rows) await cancelOrder(r.id, 'Payment was not completed – order lapsed', false);
  if (rows.length) console.log(`[cleanup] expired ${rows.length} unpaid order(s)`);
}

export { pool };
