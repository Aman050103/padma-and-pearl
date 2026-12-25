import { Router } from 'express';
import express from 'express';
import { query, one } from '../db.js';
import { verifyWebhookSignature } from '../services/razorpay.js';
import { markOrderPaid, markPaymentFailed, addEvent } from '../services/orders.js';
import { pool } from '../db.js';

const router = Router();

/**
 * Razorpay webhook. Configure in Razorpay Dashboard → Webhooks:
 *   URL: https://<your-domain>/api/webhooks/razorpay
 *   Events: payment.captured, order.paid, payment.failed, refund.processed, refund.failed
 * The raw body is required to verify the signature, so this route uses express.raw().
 */
router.post('/razorpay', express.raw({ type: 'application/json', limit: '1mb' }), async (req, res) => {
  try {
    const signature = String(req.headers['x-razorpay-signature'] || '');
    const raw: Buffer = req.body;
    if (!Buffer.isBuffer(raw) || !verifyWebhookSignature(raw, signature)) return res.status(400).json({ error: 'Invalid signature' });

    const event = JSON.parse(raw.toString('utf8'));
    const payment = event?.payload?.payment?.entity;
    const refund = event?.payload?.refund?.entity;

    switch (event.event) {
      case 'payment.captured':
      case 'order.paid': {
        const orderId = payment?.order_id || event?.payload?.order?.entity?.id;
        const paymentId = payment?.id;
        if (orderId && paymentId) await markOrderPaid(orderId, paymentId);
        break;
      }
      case 'payment.failed':
        if (payment?.order_id) await markPaymentFailed(payment.order_id, payment.error_description);
        break;
      case 'refund.processed':
      case 'refund.failed': {
        if (!refund?.id) break;
        const status = event.event === 'refund.processed' ? 'processed' : 'failed';
        const r = await one<{ order_id: string; amount: number }>(
          'UPDATE refunds SET status = $2 WHERE razorpay_refund_id = $1 RETURNING order_id, amount',
          [refund.id, status]
        );
        if (r) {
          const sums = await one<{ total: number }>(`SELECT COALESCE(sum(amount),0)::int AS total FROM refunds WHERE order_id = $1 AND status = 'processed'`, [r.order_id]);
          const o = await one<{ total: number }>('SELECT total FROM orders WHERE id = $1', [r.order_id]);
          if (o && status === 'processed') {
            const full = (sums?.total || 0) >= o.total;
            await query(`UPDATE orders SET payment_status = $2, updated_at = now() WHERE id = $1`, [r.order_id, full ? 'refunded' : 'partially_refunded']);
          }
          await addEvent(pool, r.order_id, `refund_${status}`, `Refund ${status}`);
        }
        break;
      }
    }
    res.json({ ok: true });
  } catch (e) {
    console.error('[webhook] error', e);
    // 500 makes Razorpay retry, which is what we want for transient failures
    res.status(500).json({ error: 'Webhook processing failed' });
  }
});

export default router;
