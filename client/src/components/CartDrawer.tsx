import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '../lib/store';
import { inr } from '../lib/format';
import { CloseIcon } from './Icons';

export default function CartDrawer() {
  const { drawerOpen, setDrawerOpen, lines, subtotal, setQty, remove } = useCart();

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawerOpen(false);
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [drawerOpen, setDrawerOpen]);

  if (!drawerOpen) return null;
  const close = () => setDrawerOpen(false);
  return (
    <>
      <div className="drawer-scrim" onClick={close} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Shopping bag">
        <header>
          <h3>Your Bag</h3>
          <button className="icon-btn" onClick={close} aria-label="Close bag"><CloseIcon /></button>
        </header>
        <div className="body">
          {lines.length === 0 ? (
            <div className="empty"><p className="muted">Your bag is empty.</p><Link className="btn" to="/shop" onClick={close}>Continue Shopping</Link></div>
          ) : lines.map((l) => (
            <div className="cart-line" key={l.key}>
              {l.image ? <img src={l.image} alt="" /> : <div className="skeleton" style={{ width: 80, aspectRatio: '3/4' }} />}
              <div>
                <h3 style={{ fontSize: '1.1rem' }}><Link to={`/product/${l.slug}`} onClick={close}>{l.name}</Link></h3>
                <div className="meta">{[l.size, l.colour].filter(Boolean).join(' · ')}</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <div className="qty">
                    <button onClick={() => setQty(l.key, l.quantity - 1)} disabled={l.quantity <= 1} aria-label="Decrease quantity">−</button>
                    <span>{l.quantity}</span>
                    <button onClick={() => setQty(l.key, l.quantity + 1)} aria-label="Increase quantity">+</button>
                  </div>
                  <strong style={{ fontWeight: 500 }}>{inr(l.unitPrice * l.quantity)}</strong>
                  <button className="remove" onClick={() => remove(l.key)}>Remove</button>
                </div>
              </div>
            </div>
          ))}
        </div>
        {lines.length > 0 && (
          <footer>
            <div className="sum-row total" style={{ borderTop: 0, marginTop: 0, paddingTop: 0 }}><span>Subtotal</span><span>{inr(subtotal)}</span></div>
            <p className="muted" style={{ fontSize: '.82rem' }}>Shipping and offers are calculated at checkout.</p>
            <Link className="btn block" to="/checkout" onClick={close}>Checkout</Link>
            <Link className="btn ghost block" to="/cart" onClick={close} style={{ marginTop: 10 }}>View Bag</Link>
          </footer>
        )}
      </aside>
    </>
  );
}
