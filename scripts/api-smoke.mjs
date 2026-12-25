// End-to-end API smoke test. Usage: node scripts/api-smoke.mjs  (server must be running; ADMIN_* from env)
// Needs RAZORPAY_KEY_SECRET in the environment to exercise payment-signature verification (any test value works, server must share it).
import crypto from 'node:crypto';
import pg from 'pg';

const BASE = process.env.API || 'http://localhost:4000/api';
const ADMIN = { email: process.env.ADMIN_EMAIL || 'owner@example.com', password: process.env.ADMIN_PASSWORD || 'TestOwner#2026' };
let passed = 0, failed = 0;

const jar = () => { let c = ''; return { get: () => c, set: (r) => { const s = r.headers.getSetCookie?.() || []; if (s.length) c = s.map((x) => x.split(';')[0]).join('; '); } }; };
async function call(method, path, { body, j, raw } = {}) {
  const res = await fetch(BASE + path, { method, headers: { 'Content-Type': 'application/json', ...(j?.get() ? { Cookie: j.get() } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (j) j.set(res);
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data };
}
function check(name, cond, extra = '') {
  if (cond) { passed++; console.log('  ✔', name); } else { failed++; console.log('  ✘', name, extra); }
}

const admin = jar(), cust = jar(), anon = jar();

console.log('Auth & roles');
let r = await call('POST', '/auth/login', { body: ADMIN, j: admin });
check('admin can sign in', r.status === 200 && r.data.user.role === 'admin', JSON.stringify(r.data));
r = await call('POST', '/auth/login', { body: { email: ADMIN.email, password: 'wrong-password' } });
check('wrong password rejected', r.status === 401);
r = await call('GET', '/admin/stats');
check('admin API blocked when signed out', r.status === 401);
const email = `test${Date.now()}@example.com`;
r = await call('POST', '/auth/register', { body: { name: 'Test Customer', email, password: 'Passw0rd!123' }, j: cust });
check('customer can register', r.status === 201, JSON.stringify(r.data));
r = await call('GET', '/admin/stats', { j: cust });
check('admin API blocked for customers (403)', r.status === 403);
r = await call('POST', '/auth/register', { body: { name: 'X', email: 'bad', password: '123' } });
check('registration validation works', r.status === 400);

console.log('Catalogue');
r = await call('GET', '/products?limit=48');
check('lists products', r.status === 200 && r.data.total >= 10);
const prods = r.data.products;
check('all seeded products flagged as sample', prods.filter((p) => p.is_sample).length === prods.length);
r = await call('GET', '/products?q=saree');
check('search finds sarees', r.data.products.length >= 2 && r.data.products.every((p) => /saree/i.test(p.name + p.category_name)));
r = await call('GET', '/products?category=dresses&sort=price_desc');
check('category + sort', r.data.products.length >= 2 && r.data.products[0].price >= r.data.products[1].price);
r = await call('GET', "/products?q=%25'; DROP TABLE users;--");
check('search is injection-safe', r.status === 200);

const inStock = prods.find((p) => p.stock > 5 && !p.made_to_order && p.sizes.length);
const soldOut = prods.find((p) => p.stock === 0 && !p.made_to_order);
const line = (p, q = 1) => ({ productId: p.id, quantity: q, size: p.sizes[0], colour: p.colours[0] });

console.log('Quote & validation');
r = await call('POST', '/orders/quote', { body: { items: [line(inStock, 2)] } });
const unit = inStock.discount_price ?? inStock.price;
check('server prices the cart', r.status === 200 && r.data.subtotal === unit * 2, JSON.stringify(r.data));
r = await call('POST', '/orders/quote', { body: { items: [line(soldOut)] } });
check('out-of-stock item rejected', r.status === 409);
r = await call('POST', '/orders/quote', { body: { items: [{ ...line(inStock), size: 'NOPE' }] } });
check('invalid size rejected', r.status === 400);
r = await call('POST', '/orders/quote', { body: { items: [line(inStock, 2)], offerCode: 'WELCOME10' } });
check('offer code applies (min order met)', r.status === 200 && r.data.discount > 0, JSON.stringify(r.data));
r = await call('POST', '/orders/quote', { body: { items: [line(inStock)], offerCode: 'BOGUS' } });
check('bad offer rejected', r.status === 400);

console.log('Admin: enable COD, then guest checkout');
r = await call('GET', '/admin/settings', { j: admin });
const origPay = r.data.settings.payment;
const pay = { ...origPay, cod_enabled: true, cod_max_order: 5000000 };
r = await call('PUT', '/admin/settings/payment', { body: pay, j: admin });
check('admin enables COD', r.status === 200);
const address = { full_name: 'Guest Buyer', phone: '9876543210', line1: '12 Test Street', city: 'Lucknow', state: 'Uttar Pradesh', pincode: '226001' };
const stockBefore = (await call('GET', `/products/${inStock.slug}`)).data.product.stock;
r = await call('POST', '/orders', { body: { items: [line(inStock, 2)], email: 'guest@example.com', phone: '9876543210', address, paymentMethod: 'cod' }, j: anon });
check('guest can place COD order', r.status === 201 && r.data.order.order_status === 'confirmed' && r.data.order.payment_status === 'cod_pending', JSON.stringify(r.data));
const guestOrder = r.data.order;
check('shipping + COD fee included in total', guestOrder.total === guestOrder.subtotal - guestOrder.discount + guestOrder.shipping_fee + guestOrder.cod_fee);
const stockAfter = (await call('GET', `/products/${inStock.slug}`)).data.product.stock;
check('stock decremented by quantity', stockAfter === stockBefore - 2, `${stockBefore} -> ${stockAfter}`);
r = await call('POST', '/orders', { body: { items: [line(inStock, 1)], email: 'guest@example.com', phone: '9876543210', address: { ...address, pincode: '12' }, paymentMethod: 'cod' } });
check('bad PIN code rejected', r.status === 400);
r = await call('POST', '/orders', { body: { items: [line(inStock, 1)], email: 'guest@example.com', phone: '9876543210', address, paymentMethod: 'razorpay' } });
check('online payment cleanly unavailable without keys', r.status === 400 || r.status === 503, JSON.stringify(r.data));

console.log('Tracking & cancellation');
r = await call('GET', `/orders/track?order=${guestOrder.order_number}&email=guest@example.com`);
check('guest tracks by order number + email', r.status === 200 && r.data.order.order_number === guestOrder.order_number);
r = await call('GET', `/orders/track?order=${guestOrder.order_number}&email=other@example.com`);
check('wrong email cannot see order', r.status === 404);
r = await call('POST', `/orders/${guestOrder.order_number}/cancel`, { body: { token: 'wrong-token-wrong-token' } });
check('cancel needs valid token', r.status === 404);
r = await call('POST', `/orders/${guestOrder.order_number}/cancel`, { body: { token: guestOrder.tracking_token } });
check('guest cancels with token', r.status === 200);
const stockRestored = (await call('GET', `/products/${inStock.slug}`)).data.product.stock;
check('stock restored after cancellation', stockRestored === stockBefore, `${stockBefore} vs ${stockRestored}`);

console.log('Signed-in order + admin fulfilment');
r = await call('POST', '/addresses', { body: { ...address, label: 'Home', is_default: true }, j: cust });
check('customer saves an address', r.status === 201);
const addrId = r.data.address.id;
r = await call('POST', '/orders', { body: { items: [line(inStock, 1)], email, phone: '9876543210', addressId: addrId, paymentMethod: 'cod' }, j: cust });
check('signed-in order with saved address', r.status === 201, JSON.stringify(r.data));
const myOrder = r.data.order;
r = await call('GET', '/orders/mine', { j: cust });
check('order appears in history', r.data.orders.some((o) => o.order_number === myOrder.order_number));
r = await call('PUT', `/wishlist/${inStock.id}`, { j: cust });
r = await call('GET', '/wishlist', { j: cust });
check('wishlist add + list', r.data.products.some((p) => p.id === inStock.id));
r = await call('PATCH', `/admin/orders/${myOrder.id}/shipping`, { body: { courier_name: 'Test Courier', tracking_number: 'TC123', tracking_url: 'https://example.com/t/TC123', markShipped: true }, j: admin });
check('admin adds shipping info + marks shipped', r.status === 200);
r = await call('GET', `/orders/track?order=${myOrder.order_number}&token=${myOrder.tracking_token}`);
check('customer sees shipped + tracking number', r.data.order.order_status === 'shipped' && r.data.order.tracking_number === 'TC123');
r = await call('PATCH', `/admin/orders/${myOrder.id}/status`, { body: { status: 'delivered' }, j: admin });
r = await call('GET', `/admin/orders/${myOrder.id}`, { j: admin });
check('COD marked paid on delivery', r.data.order.payment_status === 'paid' && r.data.order.order_status === 'delivered');
r = await call('POST', `/admin/orders/${myOrder.id}/refunds`, { body: { amount: 100, method: 'razorpay' }, j: admin });
check('Razorpay refund refused for COD order', r.status === 400);
r = await call('POST', `/admin/orders/${myOrder.id}/refunds`, { body: { amount: myOrder.total + 100, method: 'manual' }, j: admin });
check('refund cannot exceed order total', r.status === 400);
r = await call('POST', `/admin/orders/${myOrder.id}/refunds`, { body: { amount: myOrder.total, method: 'manual', reason: 'test' }, j: admin });
check('manual full refund recorded', r.status === 201);
r = await call('GET', `/admin/orders/${myOrder.id}`, { j: admin });
check('order marked refunded', r.data.order.payment_status === 'refunded');

console.log('Payment signature verification (Razorpay)');
const secret = process.env.RAZORPAY_KEY_SECRET;
if (secret) {
  const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  r = await call('POST', '/orders', { body: { items: [line(inStock, 1)], email: 'rp@example.com', phone: '9876543210', address, paymentMethod: 'cod' } });
  const o = r.data.order;
  const rpOrder = 'order_TEST' + Date.now();
  await db.query(`UPDATE orders SET payment_method='razorpay', payment_status='pending', order_status='pending', razorpay_order_id=$2 WHERE id=$1`, [o.id, rpOrder]);
  const payId = 'pay_TEST' + Date.now();
  r = await call('POST', '/orders/verify-payment', { body: { razorpay_order_id: rpOrder, razorpay_payment_id: payId, razorpay_signature: 'a'.repeat(64) } });
  check('forged signature rejected', r.status === 400);
  const sig = crypto.createHmac('sha256', secret).update(`${rpOrder}|${payId}`).digest('hex');
  r = await call('POST', '/orders/verify-payment', { body: { razorpay_order_id: rpOrder, razorpay_payment_id: payId, razorpay_signature: sig } });
  check('valid signature marks order paid', r.status === 200 && r.data.order.payment_status === 'paid' && r.data.order.order_status === 'confirmed', JSON.stringify(r.data));
  r = await call('POST', '/orders/verify-payment', { body: { razorpay_order_id: rpOrder, razorpay_payment_id: payId, razorpay_signature: sig } });
  check('verification is idempotent', r.status === 200);
  await db.end();
} else console.log('  (skipped – set RAZORPAY_KEY_SECRET for the server and this script)');

console.log('Admin product management');
r = await call('POST', '/admin/products', { body: { name: 'Smoke Test Kurta', price: 250000, discount_price: 300000, stock: 3, sizes: ['M'], colours: ['Indigo'] }, j: admin });
check('discount above price rejected', r.status === 400);
r = await call('POST', '/admin/products', { body: { name: 'Smoke Test Kurta', price: 250000, discount_price: 199900, stock: 3, sizes: ['M'], colours: ['Indigo'], description: 'Test' }, j: admin });
check('admin creates product', r.status === 201);
const pid = r.data.id;
r = await call('PATCH', `/admin/products/${pid}`, { body: { stock: 9, is_active: false }, j: admin });
r = await call('GET', `/admin/products/${pid}`, { j: admin });
check('admin updates stock + deactivates', r.data.product.stock === 9 && r.data.product.is_active === false);
r = await call('GET', '/products/smoke-test-kurta');
check('inactive product hidden from storefront', r.status === 404);
r = await call('DELETE', `/admin/products/${pid}`, { j: admin });
check('admin deletes product', r.status === 200);
r = await call('GET', '/admin/stats', { j: admin });
check('dashboard stats load', r.status === 200 && r.data.daily.length === 30);
r = await call('GET', '/admin/reports/sales', { j: admin });
check('sales report loads', r.status === 200);
r = await call('PUT', '/admin/settings/payment', { body: origPay, j: admin });

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
