import { Link, useLocation, useNavigate } from 'react-router-dom';
import type { Product } from '../lib/types';
import { discountPct, hasDiscount, inr, isAvailable, unitPrice } from '../lib/format';
import { useCart, useToast, useWishlist } from '../lib/store';
import { HeartIcon } from './Icons';

export function Price({ p }: { p: Pick<Product, 'price' | 'discount_price'> }) {
  return (
    <div className="price">
      <span className="now">{inr(unitPrice(p))}</span>
      {hasDiscount(p) && (<><span className="was">{inr(p.price)}</span><span className="off">{discountPct(p)}% off</span></>)}
    </div>
  );
}

export default function ProductCard({ p }: { p: Product }) {
  const { ids, toggle } = useWishlist();
  const { add, setDrawerOpen } = useCart();
  const { toast } = useToast();
  const nav = useNavigate();
  const loc = useLocation();
  const available = isAvailable(p);
  const on = ids.has(p.id);
  const href = `/product/${p.slug}`;
  // Quick add is only offered when there is nothing to choose
  const simple = p.sizes.length <= 1 && p.colours.length <= 1 && !p.made_to_order;

  const onHeart = async () => {
    const r = await toggle(p.id);
    if (r === 'login') { toast('Please sign in to save items to your wishlist'); nav('/login', { state: { from: loc.pathname + loc.search } }); }
    else toast(r === 'added' ? 'Saved to your wishlist' : 'Removed from wishlist');
  };

  return (
    <article className="pcard">
      <div className="tags">
        {p.is_sample && <span className="tag sample" title="Placeholder listing – not real inventory">Sample</span>}
        {!available && <span className="tag dark">Sold out</span>}
        {available && hasDiscount(p) && <span className="tag">{discountPct(p)}% off</span>}
        {p.made_to_order && <span className="tag dark">Made to order</span>}
      </div>
      <button className={`heart ${on ? 'on' : ''}`} onClick={onHeart} aria-pressed={on} aria-label={on ? `Remove ${p.name} from wishlist` : `Add ${p.name} to wishlist`}><HeartIcon filled={on} /></button>
      <Link to={href} className="media" aria-label={p.name}>
        {p.images[0] ? <img src={p.images[0].url} alt={p.images[0].alt || p.name} loading="lazy" /> : <div className="skeleton" style={{ position: 'absolute', inset: 0 }} />}
        {p.images[1] && <img className="alt" src={p.images[1].url} alt="" loading="lazy" />}
      </Link>
      <div className="info">
        {p.category_name && <div className="cat">{p.category_name}</div>}
        <h3><Link to={href}>{p.name}</Link></h3>
        <Price p={p} />
      </div>
      <div className="actions">
        {available && simple ? (
          <button className="btn ghost sm block" onClick={() => { add(p, { size: p.sizes[0] ?? null, colour: p.colours[0] ?? null, quantity: 1 }); setDrawerOpen(true); }}>Add to Bag</button>
        ) : (
          <Link className="btn ghost sm block" to={href}>{available ? 'Choose Options' : 'View Details'}</Link>
        )}
      </div>
    </article>
  );
}
