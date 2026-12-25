import type { Product } from './types';

/** Format paise as Indian Rupees, e.g. 590000 -> ₹5,900 */
export const inr = (paise: number) =>
  '₹' + (paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: paise % 100 ? 2 : 0 });

export const unitPrice = (p: Pick<Product, 'price' | 'discount_price'>) =>
  p.discount_price != null && p.discount_price < p.price ? p.discount_price : p.price;

export const hasDiscount = (p: Pick<Product, 'price' | 'discount_price'>) => p.discount_price != null && p.discount_price < p.price;

export const discountPct = (p: Pick<Product, 'price' | 'discount_price'>) =>
  hasDiscount(p) ? Math.round(((p.price - p.discount_price!) / p.price) * 100) : 0;

export const isAvailable = (p: Pick<Product, 'stock' | 'made_to_order'>) => p.made_to_order || p.stock > 0;

export const fmtDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export const label = (s: string) => s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

export const INDIAN_STATES = [
  'Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chhattisgarh','Goa','Gujarat','Haryana','Himachal Pradesh','Jharkhand','Karnataka','Kerala',
  'Madhya Pradesh','Maharashtra','Manipur','Meghalaya','Mizoram','Nagaland','Odisha','Punjab','Rajasthan','Sikkim','Tamil Nadu','Telangana','Tripura',
  'Uttar Pradesh','Uttarakhand','West Bengal','Andaman and Nicobar Islands','Chandigarh','Dadra and Nagar Haveli and Daman and Diu','Delhi',
  'Jammu and Kashmir','Ladakh','Lakshadweep','Puducherry'
];
