import nodemailer from 'nodemailer';
import { config } from '../config.js';

const transporter = config.smtp.host
  ? nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined
    })
  : null;

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export const inr = (paise: number) => '₹' + (paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });

function layout(title: string, body: string) {
  return `<div style="background:#F8F1E7;padding:32px;font-family:Georgia,serif;color:#263B5A">
  <div style="max-width:560px;margin:auto;background:#fff;border:1px solid #E8DCCB;padding:32px">
    <div style="text-align:center;letter-spacing:4px;font-size:20px;color:#702D32">PADMA &amp; PEARL</div>
    <div style="text-align:center;font-size:12px;color:#B18A55;margin-bottom:24px">Tradition Woven Into Timeless Elegance.</div>
    <h2 style="font-weight:normal">${esc(title)}</h2>${body}
    <hr style="border:none;border-top:1px solid #E8DCCB;margin:24px 0"/>
    <div style="font-size:12px;color:#777">You are receiving this because of an order or enquiry at Padma &amp; Pearl.</div>
  </div></div>`;
}

export async function sendMail(to: string, subject: string, html: string): Promise<void> {
  if (!to) return;
  if (!transporter) {
    console.log(`[email:not-configured] To: ${to} | Subject: ${subject}`);
    return;
  }
  try {
    await transporter.sendMail({ from: config.smtp.from, to, subject, html });
  } catch (e) {
    // Never fail an order because an email failed.
    console.error('[email] failed to send', subject, e);
  }
}

interface OrderMail {
  order_number: string;
  email: string;
  tracking_token: string;
  total: number;
  subtotal: number;
  shipping_fee: number;
  discount: number;
  cod_fee: number;
  payment_method: string;
  shipping_address: any;
  items: { name: string; size?: string | null; colour?: string | null; quantity: number; unit_price: number }[];
}

function orderTable(o: OrderMail) {
  const rows = o.items
    .map(
      (i) =>
        `<tr><td style="padding:6px 0">${esc(i.name)}${i.size ? ` · ${esc(i.size)}` : ''}${i.colour ? ` · ${esc(i.colour)}` : ''} × ${i.quantity}</td><td style="text-align:right">${inr(i.unit_price * i.quantity)}</td></tr>`
    )
    .join('');
  const a = o.shipping_address || {};
  return `<table style="width:100%;border-collapse:collapse;font-size:14px">${rows}
    <tr><td style="padding-top:12px;border-top:1px solid #E8DCCB">Subtotal</td><td style="text-align:right;border-top:1px solid #E8DCCB;padding-top:12px">${inr(o.subtotal)}</td></tr>
    ${o.discount ? `<tr><td>Discount</td><td style="text-align:right">-${inr(o.discount)}</td></tr>` : ''}
    <tr><td>Shipping</td><td style="text-align:right">${o.shipping_fee ? inr(o.shipping_fee) : 'Free'}</td></tr>
    ${o.cod_fee ? `<tr><td>COD fee</td><td style="text-align:right">${inr(o.cod_fee)}</td></tr>` : ''}
    <tr><td style="padding-top:8px"><strong>Total</strong></td><td style="text-align:right;padding-top:8px"><strong>${inr(o.total)}</strong></td></tr></table>
    <p style="font-size:14px"><strong>Delivering to</strong><br/>${esc(a.full_name)}<br/>${esc(a.line1)}${a.line2 ? ', ' + esc(a.line2) : ''}<br/>${esc(a.city)}, ${esc(a.state)} ${esc(a.pincode)}<br/>${esc(a.phone)}</p>`;
}

export const trackUrl = (o: { order_number: string; tracking_token: string }) =>
  `${config.clientUrl}/track-order?order=${encodeURIComponent(o.order_number)}&token=${encodeURIComponent(o.tracking_token)}`;

export async function sendOrderConfirmation(o: OrderMail) {
  const html = layout(
    `Thank you – order ${o.order_number} confirmed`,
    `<p>We have received your order${o.payment_method === 'cod' ? ' (Cash on Delivery)' : ''}.</p>${orderTable(o)}
     <p><a href="${trackUrl(o)}" style="color:#702D32">Track your order</a></p>`
  );
  await sendMail(o.email, `Order ${o.order_number} confirmed – Padma & Pearl`, html);
  if (config.smtp.ownerEmail) {
    await sendMail(config.smtp.ownerEmail, `New order ${o.order_number} – ${inr(o.total)}`, layout(`New order ${o.order_number}`, orderTable(o)));
  }
}

export async function sendStatusUpdate(o: { order_number: string; email: string; tracking_token: string }, status: string, extra?: string) {
  const html = layout(
    `Order ${o.order_number}: ${status}`,
    `<p>Your order status is now <strong>${esc(status)}</strong>.</p>${extra ? `<p>${extra}</p>` : ''}<p><a href="${trackUrl(o)}" style="color:#702D32">View order details</a></p>`
  );
  await sendMail(o.email, `Order ${o.order_number} update – ${status}`, html);
}

export async function sendRefundUpdate(o: { order_number: string; email: string }, amount: number, status: string) {
  await sendMail(
    o.email,
    `Refund update for order ${o.order_number}`,
    layout('Refund update', `<p>Your refund of <strong>${inr(amount)}</strong> is now <strong>${esc(status)}</strong>. It can take several working days to appear with your bank.</p>`)
  );
}

export async function sendWelcome(email: string, name: string) {
  await sendMail(email, 'Welcome to Padma & Pearl', layout(`Welcome, ${name}`, `<p>Your account has been created. We are delighted to have you.</p><p><a href="${config.clientUrl}/shop" style="color:#702D32">Explore the collection</a></p>`));
}

export async function notifyOwner(subject: string, bodyHtml: string) {
  if (config.smtp.ownerEmail) await sendMail(config.smtp.ownerEmail, subject, layout(subject, bodyHtml));
  else console.log(`[owner-notification] ${subject}`);
}

export { esc };
