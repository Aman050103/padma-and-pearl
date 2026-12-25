import crypto from 'node:crypto';
import Razorpay from 'razorpay';
import { config, razorpayConfigured } from '../config.js';
import { HttpError } from '../middleware/common.js';

let client: Razorpay | null = null;

function getClient(): Razorpay {
  if (!razorpayConfigured()) throw new HttpError(503, 'Online payments are not available yet. Please choose another payment method.');
  if (!client) client = new Razorpay({ key_id: config.razorpay.keyId, key_secret: config.razorpay.keySecret });
  return client;
}

/** Creates a Razorpay order. Amount in paise. The browser only ever receives the public key id. */
export async function createRazorpayOrder(amountPaise: number, receipt: string, notes: Record<string, string> = {}) {
  const rp = getClient();
  const order = await rp.orders.create({ amount: amountPaise, currency: 'INR', receipt, notes });
  return order as { id: string; amount: number; currency: string };
}

const safeEqual = (a: string, b: string) => {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
};

/** Verifies the checkout signature: HMAC_SHA256(order_id + '|' + payment_id, key_secret) */
export function verifyPaymentSignature(orderId: string, paymentId: string, signature: string): boolean {
  if (!config.razorpay.keySecret) return false;
  const expected = crypto.createHmac('sha256', config.razorpay.keySecret).update(`${orderId}|${paymentId}`).digest('hex');
  return safeEqual(expected, signature);
}

/** Verifies webhook payloads using the raw request body. */
export function verifyWebhookSignature(rawBody: Buffer | string, signature: string): boolean {
  if (!config.razorpay.webhookSecret || !signature) return false;
  const expected = crypto.createHmac('sha256', config.razorpay.webhookSecret).update(rawBody).digest('hex');
  return safeEqual(expected, signature);
}

export async function createRefund(paymentId: string, amountPaise: number, notes: Record<string, string> = {}) {
  const rp = getClient();
  const refund = await rp.payments.refund(paymentId, { amount: amountPaise, notes });
  return refund as { id: string; status: string };
}
