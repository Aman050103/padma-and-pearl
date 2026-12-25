import type { PoolClient } from 'pg';
import { HttpError } from '../middleware/common.js';
import { getSetting } from './settings.js';

export interface CartLineInput {
  productId: string;
  quantity: number;
  size?: string | null;
  colour?: string | null;
}

export interface PricedLine {
  productId: string;
  name: string;
  imageUrl: string | null;
  size: string | null;
  colour: string | null;
  unitPrice: number;
  quantity: number;
  stock: number;
  madeToOrder: boolean;
}

type Q = Pick<PoolClient, 'query'>;

/** Loads products from the database and prices each line server-side. Client-supplied prices are never trusted. */
export async function priceLines(db: Q, lines: CartLineInput[], opts: { lock?: boolean } = {}): Promise<PricedLine[]> {
  if (!lines.length) throw new HttpError(400, 'Your bag is empty');
  const ids = [...new Set(lines.map((l) => l.productId))];
  const { rows } = await db.query(
    `SELECT p.id, p.name, p.price, p.discount_price, p.sizes, p.colours, p.stock, p.is_active, p.made_to_order,
            (SELECT url FROM product_images WHERE product_id = p.id ORDER BY sort_order, id LIMIT 1) AS image_url
     FROM products p WHERE p.id = ANY($1::uuid[]) ${opts.lock ? 'FOR UPDATE OF p' : ''}`,
    [ids]
  );
  const byId = new Map(rows.map((r: any) => [r.id, r]));

  // Total requested per product (same product in different sizes shares stock)
  const requested = new Map<string, number>();
  for (const l of lines) requested.set(l.productId, (requested.get(l.productId) || 0) + l.quantity);

  return lines.map((l) => {
    const p: any = byId.get(l.productId);
    if (!p || !p.is_active) throw new HttpError(400, 'One of the items in your bag is no longer available');
    if (p.sizes.length && (!l.size || !p.sizes.includes(l.size))) throw new HttpError(400, `Please select a valid size for ${p.name}`);
    if (p.colours.length && (!l.colour || !p.colours.includes(l.colour))) throw new HttpError(400, `Please select a valid colour for ${p.name}`);
    if (!p.made_to_order && (requested.get(l.productId) || 0) > p.stock) {
      throw new HttpError(409, p.stock > 0 ? `Only ${p.stock} of ${p.name} left in stock` : `${p.name} is out of stock`);
    }
    return {
      productId: p.id,
      name: p.name,
      imageUrl: p.image_url,
      size: l.size || null,
      colour: l.colour || null,
      unitPrice: p.discount_price != null && p.discount_price < p.price ? p.discount_price : p.price,
      quantity: l.quantity,
      stock: p.stock,
      madeToOrder: p.made_to_order
    };
  });
}

export async function shippingFor(subtotalAfterDiscount: number): Promise<number> {
  const s: any = await getSetting('shipping');
  if (s.free_above > 0 && subtotalAfterDiscount >= s.free_above) return 0;
  return s.flat_rate;
}

export interface OfferResult {
  code: string;
  discount: number;
  description: string;
}

export async function applyOffer(db: Q, code: string | undefined | null, subtotal: number, opts: { consume?: boolean } = {}): Promise<OfferResult | null> {
  if (!code) return null;
  const { rows } = await db.query(
    `SELECT * FROM offers WHERE upper(code) = upper($1) AND is_active ${opts.consume ? 'FOR UPDATE' : ''}`,
    [code.trim()]
  );
  const o: any = rows[0];
  if (!o) throw new HttpError(400, 'That offer code is not valid');
  const now = new Date();
  if (o.starts_at && new Date(o.starts_at) > now) throw new HttpError(400, 'That offer is not active yet');
  if (o.ends_at && new Date(o.ends_at) < now) throw new HttpError(400, 'That offer has expired');
  if (o.usage_limit != null && o.used_count >= o.usage_limit) throw new HttpError(400, 'That offer has reached its usage limit');
  if (subtotal < o.min_order) throw new HttpError(400, `This offer needs a minimum order of ₹${(o.min_order / 100).toLocaleString('en-IN')}`);

  let discount = o.type === 'percent' ? Math.floor((subtotal * o.value) / 100) : o.value;
  if (o.type === 'percent' && o.max_discount) discount = Math.min(discount, o.max_discount);
  discount = Math.min(discount, subtotal);
  if (opts.consume) await db.query('UPDATE offers SET used_count = used_count + 1 WHERE id = $1', [o.id]);
  return { code: o.code, discount, description: o.description };
}

export async function deliveryEstimate(): Promise<{ min: number; max: number; from: string; to: string }> {
  const s: any = await getSetting('shipping');
  const day = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return d.toISOString().slice(0, 10);
  };
  return { min: s.estimated_days_min, max: s.estimated_days_max, from: day(s.estimated_days_min), to: day(s.estimated_days_max) };
}
