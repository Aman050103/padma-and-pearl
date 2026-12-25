import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Seo from '../components/Seo';
import { api } from '../lib/api';
import { inr, isAvailable } from '../lib/format';
import { useCart, useSite } from '../lib/store';
import type { Product } from '../lib/types';

export default function CartPage() {
  const { lines, subtotal, setQty, remove, refresh } = useCart();
  const { site } = useSite();
  const [live, setLive] = useState<Record<string, Product>>({});

  // Refresh prices / stock from the server so the bag never shows stale data
  useEffect(() => {
    const ids = [...new Set(lines.map((l) => l.productId))];
    if (!ids.length) return;
    api.post<{ products: Product[] }>('/products/lookup', { ids }).then((r) => {
      setLive(Object.fromEntries(r.products.map((p) => [p.id, p])));
      refresh(r.products);
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines.length]);

  const blocked = lines.some((l) => { const p = live[l.productId]; return p && !isAvailable(p); });
  const freeAbove = site?.shipping.free_above ?? 0;

  return (
    <>
      <Seo title="Shopping Bag" noindex />
      <div className="page-head"><div className="container"><h1>Shopping Bag</h1></div></div>
      <div className="container">
        {lines.length === 0 ? (
          <div className="empty"><div className="ornament" /><h3>Your bag is empty</h3><p className="muted">Discover pieces woven with heritage.</p><Link className="btn" to="/shop">Start Shopping</Link></div>
        ) : (
          <div className="cart-layout">
            <section aria-label="Items in your bag">
              {lines.map((l) => {
                const p = live[l.productId];
                const out = p && !isAvailable(p);
                const maxed = p && !p.made_to_order && l.quantity >= p.stock;
                return (
                  <div className="cart-line" key={l.key}>
                    {l.image ? <img src={l.image} alt="" /> : <div className="skeleton" style={{ width: 110, aspectRatio: '3/4' }} />}
                    <div>
                      <h3><Link to={`/product/${l.slug}`}>{l.name}</Link></h3>
                      <div className="meta">{[l.size && `Size ${l.size}`, l.colour].filter(Boolean).join(' · ')}</div>
                      {out && <p style={{ color: 'var(--danger)', fontSize: '.88rem' }}>This item is now sold out. Please remove it to continue.</p>}
                      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap' }}>
                        <div className="qty">
                          <button onClick={() => setQty(l.key, l.quantity - 1)} disabled={l.quantity <= 1} aria-label={`Decrease quantity of ${l.name}`}>−</button>
                          <span>{l.quantity}</span>
                          <button onClick={() => setQty(l.key, l.quantity + 1)} disabled={!!maxed || l.quantity >= 10} aria-label={`Increase quantity of ${l.name}`}>+</button>
                        </div>
                        <button className="remove" onClick={() => remove(l.key)}>Remove</button>
                      </div>
                      {maxed && <p className="muted" style={{ fontSize: '.82rem', marginTop: 8 }}>Maximum available quantity reached.</p>}
                    </div>
                    <div className="line-total">{inr(l.unitPrice * l.quantity)}</div>
                  </div>
                );
              })}
              <p style={{ marginTop: 24 }}><Link className="link" to="/shop">← Continue shopping</Link></p>
            </section>
            <aside className="summary">
              <h3>Order Summary</h3>
              <div className="sum-row"><span>Subtotal</span><span>{inr(subtotal)}</span></div>
              <div className="sum-row"><span>Shipping</span><span className="muted">Calculated at checkout</span></div>
              {freeAbove > 0 && subtotal < freeAbove && <p className="muted" style={{ fontSize: '.85rem' }}>Add {inr(freeAbove - subtotal)} more for free shipping.</p>}
              <div className="sum-row total"><span>Estimated total</span><span>{inr(subtotal)}</span></div>
              {blocked ? <button className="btn block" disabled>Remove sold-out items</button> : <Link className="btn block" to="/checkout">Proceed to Checkout</Link>}
              <p className="muted" style={{ fontSize: '.8rem', marginTop: 14, textAlign: 'center' }}>Guest checkout available – no account needed.</p>
            </aside>
          </div>
        )}
      </div>
    </>
  );
}
