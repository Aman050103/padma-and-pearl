// Shiprocket integration – "readiness" layer.
// Works only when SHIPROCKET_EMAIL / SHIPROCKET_PASSWORD are set and shipping.shiprocket_enabled is on in admin settings.
// Until then, the admin enters courier / tracking details manually on each order.
import { config, shiprocketConfigured } from '../config.js';
import { HttpError } from '../middleware/common.js';

const BASE = 'https://apiv2.shiprocket.in/v1/external';
let token: { value: string; expires: number } | null = null;

async function auth(): Promise<string> {
  if (!shiprocketConfigured()) throw new HttpError(503, 'Shiprocket credentials are not configured on the server');
  if (token && token.expires > Date.now()) return token.value;
  const res = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: config.shiprocket.email, password: config.shiprocket.password })
  });
  if (!res.ok) throw new HttpError(502, 'Shiprocket authentication failed');
  const data: any = await res.json();
  token = { value: data.token, expires: Date.now() + 8 * 24 * 60 * 60 * 1000 };
  return token.value;
}

async function sr(path: string, init: RequestInit = {}) {
  const t = await auth();
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}`, ...(init.headers || {}) }
  });
  const text = await res.text();
  let data: any;
  try { data = JSON.parse(text); } catch { data = { raw: text }; }
  if (!res.ok) throw new HttpError(502, `Shiprocket error: ${data?.message || res.status}`);
  return data;
}

export interface ShiprocketOrderInput {
  order_number: string;
  created_at: Date;
  email: string;
  phone: string;
  payment_method: 'razorpay' | 'cod';
  subtotal: number;
  shipping_address: any;
  items: { name: string; quantity: number; unit_price: number; sku?: string }[];
}

/** Creates an order in Shiprocket (amounts converted from paise to rupees). Package dimensions are placeholders – set real values. */
export async function createShiprocketOrder(o: ShiprocketOrderInput) {
  const a = o.shipping_address;
  const body = {
    order_id: o.order_number,
    order_date: o.created_at.toISOString().slice(0, 16).replace('T', ' '),
    pickup_location: config.shiprocket.pickupLocation,
    billing_customer_name: a.full_name,
    billing_last_name: '',
    billing_address: a.line1,
    billing_address_2: a.line2 || '',
    billing_city: a.city,
    billing_pincode: a.pincode,
    billing_state: a.state,
    billing_country: a.country || 'India',
    billing_email: o.email,
    billing_phone: a.phone || o.phone,
    shipping_is_billing: true,
    order_items: o.items.map((i, idx) => ({
      name: i.name,
      sku: i.sku || `PP-${o.order_number}-${idx + 1}`,
      units: i.quantity,
      selling_price: i.unit_price / 100
    })),
    payment_method: o.payment_method === 'cod' ? 'COD' : 'Prepaid',
    sub_total: o.subtotal / 100,
    length: 30,
    breadth: 25,
    height: 6,
    weight: 0.8
  };
  return sr('/orders/create/adhoc', { method: 'POST', body: JSON.stringify(body) });
}

export async function trackAwb(awb: string) {
  return sr(`/courier/track/awb/${encodeURIComponent(awb)}`);
}
